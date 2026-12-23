package ru.pushtoweb.app

import android.app.Notification
import android.content.ComponentName
import android.content.Context
import android.os.Build
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import android.util.Log

class NotificationForwarderService : NotificationListenerService() {

    override fun onListenerConnected() {
        super.onListenerConnected()
        Log.d("NotificationForwarder", "Notification Listener Service Connected")
    }

    override fun onListenerDisconnected() {
        super.onListenerDisconnected()
        Log.d("NotificationForwarder", "Notification Listener Service Disconnected")
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
            requestRebind(ComponentName(this, NotificationForwarderService::class.java))
        }
    }

    override fun onNotificationPosted(sbn: StatusBarNotification?) {
        if (sbn == null) return
        val config = SettingsStore.load(applicationContext)

        // Skip internal app notifications
        if (sbn.packageName == packageName) return
        if (!config.serviceRunning || !config.forwardPushEnabled) return

        // Skip ongoing notifications only when the user has not disabled the filter.
        if (sbn.isOngoing && config.ignoreOngoing) {
            Log.d("NotificationForwarder", "Skipping ongoing notification from ${sbn.packageName}")
            return
        }

        val flags = sbn.notification.flags
        if (config.ignoreOngoing && (
                (flags and Notification.FLAG_ONGOING_EVENT) != 0 ||
                    (flags and Notification.FLAG_FOREGROUND_SERVICE) != 0 ||
                    (flags and Notification.FLAG_NO_CLEAR) != 0
                )
        ) {
            Log.d("NotificationForwarder", "Skipping flag-ongoing/foreground notification from ${sbn.packageName}")
            return
        }

        val category = sbn.notification.category
        if (category == Notification.CATEGORY_SERVICE ||
            category == Notification.CATEGORY_PROGRESS ||
            category == Notification.CATEGORY_SYSTEM
        ) {
            Log.d("NotificationForwarder", "Skipping service/system category: $category")
            return
        }

        val extras = sbn.notification.extras ?: return
        val title = (extras.getCharSequence(Notification.EXTRA_TITLE)
            ?: extras.getCharSequence(Notification.EXTRA_TITLE_BIG)
            ?: "").toString().trim()

        val textTmp = (extras.getCharSequence(Notification.EXTRA_TEXT) ?: "").toString().trim()
        val bigTextTmp = (extras.getCharSequence(Notification.EXTRA_BIG_TEXT) ?: "").toString().trim()
        val combinedText = "$title $textTmp $bigTextTmp".lowercase()

        // Skip background running messages from system/apps
        if (combinedText.contains("работает в фоновом режиме") ||
            combinedText.contains("выполняется в фоновом режиме") ||
            combinedText.contains("running in the background") ||
            combinedText.contains("background activity")
        ) {
            Log.d("NotificationForwarder", "Skipping background service notice from ${sbn.packageName}")
            return
        }

        val notifContent = textTmp.ifEmpty { bigTextTmp }

        // Cross-deduplication with recently forwarded SMS
        if (RecentMessageCache.isDuplicateOfRecentSms(sender = title, title = title, text = notifContent)) {
            Log.d("NotificationForwarder", "Notification is duplicate of recently forwarded SMS. Skipping.")
            return
        }

        val appPackage = sbn.packageName ?: ""

        // Skip notifications from SMS apps if SMS forwarding is active and this sender sent a recent SMS
        if (config.forwardSmsEnabled) {
            val defaultSmsPkg = try {
                android.provider.Telephony.Sms.getDefaultSmsPackage(applicationContext)
            } catch (e: Exception) {
                null
            }
            val isSmsApp = (defaultSmsPkg != null && appPackage.equals(defaultSmsPkg, ignoreCase = true)) ||
                appPackage.equals("com.google.android.apps.messaging", ignoreCase = true) ||
                appPackage.equals("com.samsung.android.messaging", ignoreCase = true) ||
                appPackage.contains("mms", ignoreCase = true)

            if (isSmsApp && RecentMessageCache.hasRecentSmsFrom(title)) {
                Log.d("NotificationForwarder", "Skipping duplicate notification from SMS app for recent sender: $title")
                return
            }
        }

        val pm = applicationContext.packageManager
        val appName = try {
            val appInfo = pm.getApplicationInfo(appPackage, 0)
            pm.getApplicationLabel(appInfo).toString()
        } catch (e: Exception) {
            appPackage
        }

        val attachPhotosEnabled = config.attachPushPhotos

        // Check if notification contains attached image/picture (e.g. BigPictureStyle)
        val imageBitmap: android.graphics.Bitmap? = if (attachPhotosEnabled) {
            try {
                val pic = extras.get(Notification.EXTRA_PICTURE) as? android.graphics.Bitmap
                if (pic != null) {
                    pic
                } else {
                    val icon = extras.get(Notification.EXTRA_LARGE_ICON) as? android.graphics.Bitmap
                    icon
                }
            } catch (e: Exception) {
                null
            }
        } else null

        val tm = applicationContext.getSystemService(Context.TELEPHONY_SERVICE) as? android.telephony.TelephonyManager
        val simOperatorName = tm?.networkOperatorName ?: ""

        // Process notification and extract only new delta messages
        val newMessages = NotificationDeduplicator.processNotification(applicationContext, sbn)
        val receiptTime = sbn.postTime.takeIf { it > 0L } ?: System.currentTimeMillis()

        for (msgText in newMessages) {
            if (RecentMessageCache.isDuplicateOfRecentSms(sender = title, title = title, text = msgText)) {
                Log.d("NotificationForwarder", "Skipping new delta message matching recent SMS")
                continue
            }

            val payload = IncomingPayload(
                type = "notification",
                packageName = appPackage,
                appName = appName,
                sender = title.ifEmpty { appName },
                title = title,
                text = msgText,
                timestamp = receiptTime,
                operator = simOperatorName,
                isOngoing = sbn.isOngoing
            )
            val decision = FilterEngine.evaluate(applicationContext, payload)
            if (!decision.allowed) {
                val log = LogStore.createEntry(
                    id = "log_${System.currentTimeMillis()}_${(1000..9999).random()}",
                    payload = payload,
                    appName = appName,
                    status = "blocked",
                    reason = decision.reason,
                    matchedRuleId = decision.matchedRule?.optString("id")
                )
                LogStore.add(applicationContext, log)
                continue
            }

            TelegramSender.enqueuePayload(
                context = applicationContext,
                type = "notification",
                sender = title.ifEmpty { appName },
                text = msgText,
                appName = appName,
                packageName = appPackage,
                title = title,
                operator = simOperatorName,
                imageBitmap = imageBitmap,
                otpCode = decision.otpCode,
                matchedRuleId = decision.matchedRule?.optString("id"),
                silent = decision.silent,
                timestamp = receiptTime
            )
        }
    }

    override fun onNotificationRemoved(sbn: StatusBarNotification?) {
        if (sbn == null) return
        val appPackage = sbn.packageName ?: ""
        val sbnKey = sbn.key ?: "${appPackage}_${sbn.id}"
        NotificationDeduplicator.onNotificationRemoved(sbnKey)
    }
}
