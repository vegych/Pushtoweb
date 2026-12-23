package ru.pushtoweb.app

import android.content.Context
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import java.util.concurrent.ConcurrentHashMap

object SmsAssembler {
    private val scope = CoroutineScope(Dispatchers.IO)
    private val bufferMap = ConcurrentHashMap<String, SmsPendingMessage>()

    private class SmsPendingMessage(
        val context: Context,
        val sender: String,
        val textBuilder: StringBuilder,
        val operator: String,
        val simSlot: Int?,
        val timestamp: Long,
        var debounceJob: Job? = null
    )

    fun onSmsReceived(
        context: Context,
        sender: String,
        text: String,
        operator: String,
        simSlot: Int? = null,
        timestamp: Long = System.currentTimeMillis()
    ) {
        val cleanSender = sender.trim().ifEmpty { "SMS" }
        synchronized(bufferMap) {
            val existing = bufferMap[cleanSender]
            if (existing != null) {
                existing.debounceJob?.cancel()
                existing.textBuilder.append(text)
                existing.debounceJob = scope.launch {
                    delay(1200) // 1.2s wait for any extra multipart segments
                    flush(cleanSender)
                }
            } else {
                val pending = SmsPendingMessage(
                    context = context.applicationContext,
                    sender = cleanSender,
                    textBuilder = StringBuilder(text),
                    operator = operator,
                    simSlot = simSlot,
                    timestamp = timestamp
                )
                bufferMap[cleanSender] = pending
                pending.debounceJob = scope.launch {
                    delay(1200) // 1.2s debounce
                    flush(cleanSender)
                }
            }
        }
    }

    private fun flush(sender: String) {
        val pending = synchronized(bufferMap) {
            bufferMap.remove(sender)
        } ?: return

        val fullText = pending.textBuilder.toString().trim()
        if (fullText.isEmpty()) return

        // Record in RecentMessageCache to prevent duplicate push from SMS apps
        RecentMessageCache.recordSentSms(pending.sender, fullText)

        val payload = IncomingPayload(
            type = "sms",
            packageName = "com.android.sms",
            appName = "SMS",
            sender = pending.sender,
            title = "",
            text = fullText,
            timestamp = pending.timestamp,
            operator = pending.operator,
            simSlot = pending.simSlot
        )
        val decision = FilterEngine.evaluate(pending.context, payload)
        if (!decision.allowed) {
            val log = LogStore.createEntry(
                id = "log_${System.currentTimeMillis()}_${(1000..9999).random()}",
                payload = payload,
                appName = "SMS",
                status = "blocked",
                reason = decision.reason,
                matchedRuleId = decision.matchedRule?.optString("id")
            )
            LogStore.add(pending.context, log)
            return
        }

        TelegramSender.enqueuePayload(
            context = pending.context,
            type = "sms",
            sender = pending.sender,
            text = fullText,
            appName = "SMS",
            packageName = "com.android.sms",
            operator = pending.operator,
            simSlot = pending.simSlot,
            otpCode = decision.otpCode,
            matchedRuleId = decision.matchedRule?.optString("id"),
            silent = decision.silent,
            timestamp = pending.timestamp
        )
    }
}
