package ru.pushtoweb.app

import android.content.Context
import androidx.work.CoroutineWorker
import androidx.work.WorkerParameters
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONObject

class DeliveryWorker(appContext: Context, params: WorkerParameters) : CoroutineWorker(appContext, params) {
    override suspend fun doWork(): Result = withContext(Dispatchers.IO) {
        val items = DeliveryQueue.pending(applicationContext, 20)
        if (items.isEmpty()) return@withContext Result.success()

        var shouldRetry = false
        for (item in items) {
            val payload = try {
                JSONObject(item.payloadJson)
            } catch (e: Exception) {
                DeliveryQueue.markDone(applicationContext, item.id, item.imagePath)
                continue
            }
            val logId = payload.optString("logId", "")

            if (item.attempts >= 8) {
                LogStore.updateStatus(
                    applicationContext,
                    logId,
                    "error",
                    errorDetails = "Превышено число попыток отправки"
                )
                DeliveryQueue.markDone(applicationContext, item.id, item.imagePath)
                continue
            }

            val config = SettingsStore.load(applicationContext)
            val deliveryMode = payload.optString("deliveryMode", "auto")
            val wantTelegram = when (deliveryMode) {
                "smtp" -> false
                "telegram", "both" -> true
                else -> config.telegramDeliveryEnabled
            }
            val wantSmtp = when (deliveryMode) {
                "telegram" -> false
                "smtp", "both" -> true
                else -> config.smtpEnabled
            }
            val telegramConfigured = wantTelegram && (
                config.customWebhookUrl.isNotBlank() ||
                    (config.telegramBotToken.isNotBlank() && config.telegramChatId.isNotBlank())
                )
            val smtpConfigured = wantSmtp &&
                config.smtpHost.isNotBlank() &&
                config.smtpTo.isNotBlank()

            if (!telegramConfigured && !smtpConfigured) {
                val reason = when {
                    !wantTelegram && !wantSmtp -> "Не выбран ни один канал доставки"
                    wantTelegram && wantSmtp -> "Telegram и SMTP не настроены"
                    wantTelegram -> "Telegram не настроен"
                    else -> "SMTP не настроен"
                }
                LogStore.updateStatus(
                    applicationContext,
                    logId,
                    "error",
                    errorDetails = reason,
                    telegramStatus = if (wantTelegram) "error" else "disabled",
                    smtpStatus = if (wantSmtp) "error" else "disabled"
                )
                DeliveryQueue.markDone(applicationContext, item.id, item.imagePath)
                continue
            }

            var telegramResult: SendResult? = null
            if (telegramConfigured) {
                telegramResult = TelegramSender.sendQueued(applicationContext, item)
            }

            if (telegramResult?.blocked == true) {
                LogStore.updateStatus(
                    applicationContext,
                    logId,
                    "blocked",
                    blockedReason = telegramResult.blockedReason ?: telegramResult.error,
                    errorDetails = telegramResult.error,
                    telegramStatus = "blocked",
                    smtpStatus = "disabled"
                )
                DeliveryQueue.markDone(applicationContext, item.id, item.imagePath)
                continue
            }

            if (telegramResult?.retryable == true) {
                DeliveryQueue.markAttempt(applicationContext, item.id, item.attempts)
                shouldRetry = true
                continue
            }

            val smtpResult = if (smtpConfigured) sendSmtpCopy(config, payload) else SmtpResult(true)
            val telegramSuccess = telegramResult?.success == true
            val smtpSuccess = smtpConfigured && smtpResult.success
            val delivered = telegramSuccess || smtpSuccess
            val deliveredVia = when {
                telegramSuccess && smtpSuccess -> "both"
                telegramSuccess -> "telegram"
                smtpSuccess -> "smtp"
                else -> null
            }

            val telegramError = when {
                !wantTelegram -> null
                !telegramConfigured -> "Не настроен"
                !telegramSuccess -> telegramResult?.error ?: "ошибка"
                else -> null
            }
            val smtpError = when {
                !wantSmtp -> null
                !smtpConfigured -> "Не настроен"
                !smtpSuccess -> smtpResult.error ?: "ошибка"
                else -> null
            }
            val errors = buildList {
                if (telegramError != null) add("Telegram: $telegramError")
                if (smtpError != null) add("SMTP: $smtpError")
            }.joinToString("; ")

            LogStore.updateStatus(
                applicationContext,
                logId,
                if (delivered) "forwarded" else "error",
                errorDetails = errors.ifBlank { null },
                telegramMessageId = telegramResult?.messageId,
                deliveredVia = deliveredVia,
                telegramStatus = when {
                    !wantTelegram -> "disabled"
                    telegramSuccess -> "sent"
                    else -> "error"
                },
                smtpStatus = when {
                    !wantSmtp -> "disabled"
                    smtpSuccess -> "sent"
                    else -> "error"
                },
                telegramError = telegramError,
                smtpError = smtpError
            )
            DeliveryQueue.markDone(applicationContext, item.id, item.imagePath)
        }

        if (shouldRetry) Result.retry() else Result.success()
    }

    private fun sendSmtpCopy(config: ForwardingConfig, payload: JSONObject): SmtpResult {
        return try {
            val type = payload.optString("type", "notification")
            val appName = payload.optString("appName", "")
            val sender = payload.optString("sender", "")
            val title = payload.optString("title", "")
            val text = payload.optString("text", "")
            val operator = payload.optString("operator", "")
            val simSlot = if (payload.has("simSlot")) payload.optInt("simSlot") else null
            val timestamp = payload.optLong("timestamp", System.currentTimeMillis())
            val formatted = MessageFormatter.format(
                config = config,
                type = type,
                appName = appName,
                sender = sender,
                title = title,
                text = text,
                operator = operator,
                simSlot = simSlot,
                timestamp = timestamp
            )
            val displayName = appName.ifBlank { if (type == "sms") "SMS" else "Уведомление" }
            val subject = "${config.smtpSubjectPrefix.ifBlank { "PushToWeb" }} · $displayName"
            val html = "<div style=\"font-family:Arial,sans-serif;font-size:14px;line-height:1.5\">" +
                formatted.text +
                "</div>"
            SmtpSender.send(config, subject, html)
        } catch (e: Exception) {
            SmtpResult(false, e.message ?: "Ошибка SMTP")
        }
    }
}
