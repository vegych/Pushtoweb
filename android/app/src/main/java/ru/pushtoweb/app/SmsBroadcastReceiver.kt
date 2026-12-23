package ru.pushtoweb.app

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.provider.Telephony
import android.telephony.SubscriptionManager
import android.telephony.TelephonyManager
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch

class SmsBroadcastReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context?, intent: Intent?) {
        if (context == null || intent?.action != Telephony.Sms.Intents.SMS_RECEIVED_ACTION) return
        val pendingResult = goAsync()

        CoroutineScope(Dispatchers.IO).launch {
            try {
                val config = SettingsStore.load(context)
                if (!config.serviceRunning || !config.forwardSmsEnabled) {
                    pendingResult.finish()
                    return@launch
                }

                val messages = Telephony.Sms.Intents.getMessagesFromIntent(intent)
                val subscriptionId = intent.getIntExtra("subscription", -1)
                val simSlot = if (subscriptionId >= 0) {
                    try {
                        val info = SubscriptionManager.from(context).getActiveSubscriptionInfo(subscriptionId)
                        info?.simSlotIndex?.takeIf { it >= 0 }?.plus(1)
                    } catch (e: Exception) {
                        null
                    }
                } else {
                    null
                }

                val operatorName = try {
                    val tm = context.getSystemService(Context.TELEPHONY_SERVICE) as? TelephonyManager
                    if (subscriptionId >= 0 && tm != null) {
                        tm.createForSubscriptionId(subscriptionId).networkOperatorName
                    } else {
                        tm?.networkOperatorName ?: ""
                    }
                } catch (e: Exception) {
                    ""
                }

                if (!messages.isNullOrEmpty()) {
                    // Group parts by sender (address) and assemble all segments
                    val grouped = messages.groupBy { it.originatingAddress ?: "SMS" }
                    for ((sender, smsList) in grouped) {
                        val fullText = smsList.joinToString("") { it.messageBody ?: "" }
                        val smsTimestamp = smsList.maxOfOrNull { it.timestampMillis }?.takeIf { it > 0L }
                            ?: System.currentTimeMillis()
                        if (fullText.isNotBlank()) {
                            // Record immediately so the SMS app's own push notification,
                            // which often arrives before the debounce flush, is skipped.
                            RecentMessageCache.recordSentSms(sender, fullText)
                            SmsAssembler.onSmsReceived(
                                context = context.applicationContext,
                                sender = sender,
                                text = fullText,
                                operator = operatorName,
                                simSlot = simSlot,
                                timestamp = smsTimestamp
                            )
                        }
                    }
                }
            } catch (e: Exception) {
                e.printStackTrace()
            } finally {
                pendingResult.finish()
            }
        }
    }
}
