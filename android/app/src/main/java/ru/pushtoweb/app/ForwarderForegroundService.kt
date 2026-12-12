package ru.pushtoweb.app

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.IBinder
import androidx.core.app.NotificationCompat

class ForwarderForegroundService : Service() {
    companion object {
        const val CHANNEL_ID = "pushtoweb_fg_channel"
        const val NOTIFICATION_ID = 1001

        private const val PREFS_NAME = "forwarder_service_prefs"
        private const val KEY_SERVICE_RUNNING = "key_service_running"
        private const val KEY_SMS_ENABLED = "key_sms_enabled"
        private const val KEY_PUSH_ENABLED = "key_push_enabled"
        private const val KEY_SHOW_NOTIF_WHEN_STOPPED = "key_show_notif_when_stopped"
        private const val KEY_SHOW_STATUS_BAR = "key_show_status_bar_notification"
        private const val CHANNEL_ID_MIN = "pushtoweb_fg_channel_min"

        fun start(context: Context) {
            val intent = Intent(context, ForwarderForegroundService::class.java)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                context.startForegroundService(intent)
            } else {
                context.startService(intent)
            }
        }

        fun updateStatus(
            context: Context,
            serviceRunning: Boolean,
            smsEnabled: Boolean,
            pushEnabled: Boolean,
            showNotifWhenStopped: Boolean = false,
            showStatusBarNotification: Boolean = true
        ) {
            val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            prefs.edit()
                .putBoolean(KEY_SERVICE_RUNNING, serviceRunning)
                .putBoolean(KEY_SMS_ENABLED, smsEnabled)
                .putBoolean(KEY_PUSH_ENABLED, pushEnabled)
                .putBoolean(KEY_SHOW_NOTIF_WHEN_STOPPED, showNotifWhenStopped)
                .putBoolean(KEY_SHOW_STATUS_BAR, showStatusBarNotification)
                .apply()

            val intent = Intent(context, ForwarderForegroundService::class.java).apply {
                action = "ACTION_UPDATE_NOTIFICATION"
                putExtra("serviceRunning", serviceRunning)
                putExtra("smsEnabled", smsEnabled)
                putExtra("pushEnabled", pushEnabled)
                putExtra("showNotifWhenStopped", showNotifWhenStopped)
                putExtra("showStatusBarNotification", showStatusBarNotification)
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                context.startForegroundService(intent)
            } else {
                context.startService(intent)
            }
        }
    }

    override fun onCreate() {
        super.onCreate()
        createNotificationChannel()
        startWithCurrentStatus()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        val prefs = getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val serviceRunning = intent?.getBooleanExtra("serviceRunning", prefs.getBoolean(KEY_SERVICE_RUNNING, false))
            ?: prefs.getBoolean(KEY_SERVICE_RUNNING, false)
        val smsEnabled = intent?.getBooleanExtra("smsEnabled", prefs.getBoolean(KEY_SMS_ENABLED, true))
            ?: prefs.getBoolean(KEY_SMS_ENABLED, true)
        val pushEnabled = intent?.getBooleanExtra("pushEnabled", prefs.getBoolean(KEY_PUSH_ENABLED, true))
            ?: prefs.getBoolean(KEY_PUSH_ENABLED, true)
        val showNotifWhenStopped = intent?.getBooleanExtra("showNotifWhenStopped", prefs.getBoolean(KEY_SHOW_NOTIF_WHEN_STOPPED, false))
            ?: prefs.getBoolean(KEY_SHOW_NOTIF_WHEN_STOPPED, false)
        val showStatusBarNotification = intent?.getBooleanExtra("showStatusBarNotification", prefs.getBoolean(KEY_SHOW_STATUS_BAR, true))
            ?: prefs.getBoolean(KEY_SHOW_STATUS_BAR, true)

        if (!serviceRunning && !showNotifWhenStopped) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                stopForeground(STOP_FOREGROUND_REMOVE)
            } else {
                @Suppress("DEPRECATION")
                stopForeground(true)
            }
            stopSelf()
            return START_NOT_STICKY
        }

        buildAndPostNotification(serviceRunning, smsEnabled, pushEnabled, showStatusBarNotification)
        return START_STICKY
    }

    private fun startWithCurrentStatus() {
        val prefs = getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val serviceRunning = prefs.getBoolean(KEY_SERVICE_RUNNING, false)
        val smsEnabled = prefs.getBoolean(KEY_SMS_ENABLED, true)
        val pushEnabled = prefs.getBoolean(KEY_PUSH_ENABLED, true)
        val showNotifWhenStopped = prefs.getBoolean(KEY_SHOW_NOTIF_WHEN_STOPPED, false)
        val showStatusBarNotification = prefs.getBoolean(KEY_SHOW_STATUS_BAR, true)

        if (!serviceRunning && !showNotifWhenStopped) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                stopForeground(STOP_FOREGROUND_REMOVE)
            } else {
                @Suppress("DEPRECATION")
                stopForeground(true)
            }
            stopSelf()
            return
        }

        buildAndPostNotification(serviceRunning, smsEnabled, pushEnabled, showStatusBarNotification)
    }

    private fun buildAndPostNotification(
        serviceRunning: Boolean,
        smsEnabled: Boolean,
        pushEnabled: Boolean,
        showStatusBarNotification: Boolean
    ) {
        val pendingIntent = PendingIntent.getActivity(
            this,
            0,
            Intent(this, MainActivity::class.java),
            PendingIntent.FLAG_IMMUTABLE
        )

        val statusText = when {
            !serviceRunning -> "PushToWeb на паузе (SMS: выкл · Push: выкл)"
            smsEnabled && pushEnabled -> "SMS включены · Push включены"
            smsEnabled && !pushEnabled -> "SMS включены · Push выключены"
            !smsEnabled && pushEnabled -> "Push включены · SMS выключены"
            else -> "Сервис включён (SMS и Push выключены)"
        }

        val subInfo = if (serviceRunning) "Пересылка в Telegram активна" else "Нажмите, чтобы включить"
        val channelId = if (showStatusBarNotification) CHANNEL_ID else CHANNEL_ID_MIN

        val notification = NotificationCompat.Builder(this, channelId)
            .setContentTitle("PushToWeb")
            .setContentText(statusText)
            .setSubText(subInfo)
            .setSmallIcon(if (serviceRunning) android.R.drawable.ic_dialog_email else android.R.drawable.ic_lock_idle_lock)
            .setContentIntent(pendingIntent)
            .setOngoing(true)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .setOnlyAlertOnce(true)
            .build()

        startForeground(NOTIFICATION_ID, notification)
    }

    override fun onBind(intent: Intent?): IBinder? = null

    private fun createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val manager = getSystemService(NotificationManager::class.java)
            val channel = NotificationChannel(
                CHANNEL_ID,
                "Статус PushToWeb",
                NotificationManager.IMPORTANCE_LOW
            ).apply {
                description = "Показывает в строке состояния работу пересылки SMS и Push"
                setShowBadge(false)
            }
            val minChannel = NotificationChannel(
                CHANNEL_ID_MIN,
                "Статус PushToWeb (свёрнутый)",
                NotificationManager.IMPORTANCE_MIN
            ).apply {
                description = "Минимальное статус-уведомление foreground-сервиса"
                setShowBadge(false)
            }
            manager.createNotificationChannel(channel)
            manager.createNotificationChannel(minChannel)
        }
    }
}
