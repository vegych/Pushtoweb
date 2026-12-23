package ru.pushtoweb.app

import android.app.Activity
import android.app.AppOpsManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.ApplicationInfo
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.PowerManager
import android.provider.Settings
import android.util.Log
import android.webkit.JavascriptInterface
import android.widget.Toast
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch

class AndroidBridge(private val activity: Activity) {

    @JavascriptInterface
    fun isNativeApp(): Boolean = true

    @JavascriptInterface
    fun isNotificationAccessGranted(): Boolean {
        val cn = ComponentName(activity, NotificationForwarderService::class.java)
        val flat = Settings.Secure.getString(activity.contentResolver, "enabled_notification_listeners")
        return flat != null && flat.contains(cn.flattenToString())
    }

    @JavascriptInterface
    fun isSmsPermissionGranted(): Boolean {
        return ContextCompat.checkSelfPermission(activity, android.Manifest.permission.RECEIVE_SMS) == PackageManager.PERMISSION_GRANTED
    }

    @JavascriptInterface
    fun isBatteryOptimizationIgnored(): Boolean {
        val pm = activity.getSystemService(Context.POWER_SERVICE) as? PowerManager
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && pm != null) {
            pm.isIgnoringBatteryOptimizations(activity.packageName)
        } else {
            true
        }
    }

    @JavascriptInterface
    fun requestSmsPermissions() {
        val perms = mutableListOf(
            android.Manifest.permission.RECEIVE_SMS,
            android.Manifest.permission.READ_SMS
        )
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            if (ContextCompat.checkSelfPermission(activity, android.Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
                perms.add(android.Manifest.permission.POST_NOTIFICATIONS)
            }
        }
        ActivityCompat.requestPermissions(
            activity,
            perms.toTypedArray(),
            101
        )
    }

    @JavascriptInterface
    fun requestNotificationAccess() {
        activity.startActivity(Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS))
    }

    @JavascriptInterface
    fun requestBatteryOptimizationExemption() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            try {
                val intent = Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS).apply {
                    data = Uri.parse("package:${activity.packageName}")
                }
                activity.startActivity(intent)
            } catch (e: Exception) {
                try {
                    activity.startActivity(Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS))
                } catch (e2: Exception) {
                    openAppSettings()
                }
            }
        }
    }

    @JavascriptInterface
    fun openAppSettings() {
        try {
            val intent = Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
                data = Uri.parse("package:${activity.packageName}")
            }
            activity.startActivity(intent)
        } catch (e: Exception) {
            // ignore
        }
    }

    private fun checkAndRequestPermissionsOnEnable(serviceRunning: Boolean, smsEnabled: Boolean, pushEnabled: Boolean) {
        if (!serviceRunning) return
        activity.runOnUiThread {
            if (smsEnabled && !isSmsPermissionGranted()) {
                requestSmsPermissions()
            } else if (pushEnabled && !isNotificationAccessGranted()) {
                requestNotificationAccess()
            } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
                ContextCompat.checkSelfPermission(activity, android.Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
                ActivityCompat.requestPermissions(
                    activity,
                    arrayOf(android.Manifest.permission.POST_NOTIFICATIONS),
                    101
                )
            }
        }
    }

    @JavascriptInterface
    fun toggleService(enabled: Boolean) {
        val prefs = activity.getSharedPreferences("forwarder_service_prefs", Context.MODE_PRIVATE)
        val sms = prefs.getBoolean("key_sms_enabled", true)
        val push = prefs.getBoolean("key_push_enabled", true)
        val showStatusBar = prefs.getBoolean("key_show_status_bar_notification", true)
        ForwarderForegroundService.updateStatus(activity, enabled, sms, push, false, showStatusBar)
        checkAndRequestPermissionsOnEnable(enabled, sms, push)
    }

    @JavascriptInterface
    fun toggleSms(enabled: Boolean) {
        val prefs = activity.getSharedPreferences("forwarder_service_prefs", Context.MODE_PRIVATE)
        val running = prefs.getBoolean("key_service_running", false)
        val push = prefs.getBoolean("key_push_enabled", true)
        val showStatusBar = prefs.getBoolean("key_show_status_bar_notification", true)
        ForwarderForegroundService.updateStatus(activity, running, enabled, push, false, showStatusBar)
        checkAndRequestPermissionsOnEnable(running, enabled, push)
    }

    @JavascriptInterface
    fun togglePush(enabled: Boolean) {
        val prefs = activity.getSharedPreferences("forwarder_service_prefs", Context.MODE_PRIVATE)
        val running = prefs.getBoolean("key_service_running", false)
        val sms = prefs.getBoolean("key_sms_enabled", true)
        val showStatusBar = prefs.getBoolean("key_show_status_bar_notification", true)
        ForwarderForegroundService.updateStatus(activity, running, sms, enabled, false, showStatusBar)
        checkAndRequestPermissionsOnEnable(running, sms, enabled)
    }

    @JavascriptInterface
    fun savePushConfig(attachPushPhotos: Boolean) {
        val prefs = activity.getSharedPreferences("forwarder_service_prefs", Context.MODE_PRIVATE)
        prefs.edit()
            .putBoolean("key_attach_push_photos", attachPushPhotos)
            .apply()
    }

    @JavascriptInterface
    fun updateServiceStatus(serviceRunning: Boolean, smsEnabled: Boolean, pushEnabled: Boolean, showNotification: Boolean = true) {
        val prefs = activity.getSharedPreferences("forwarder_service_prefs", Context.MODE_PRIVATE)
        prefs.edit()
            .putBoolean("key_service_running", serviceRunning)
            .putBoolean("key_sms_enabled", smsEnabled)
            .putBoolean("key_push_enabled", pushEnabled)
            .putBoolean("key_show_notif_when_stopped", showNotification)
            .apply()
        val showStatusBar = prefs.getBoolean("key_show_status_bar_notification", true)
        ForwarderForegroundService.updateStatus(activity, serviceRunning, smsEnabled, pushEnabled, showNotification, showStatusBar)
        checkAndRequestPermissionsOnEnable(serviceRunning, smsEnabled, pushEnabled)
    }

    @JavascriptInterface
    fun syncForwardingSettings(settingsJson: String) {
        val prefs = activity.getSharedPreferences("pushtoweb_settings", Context.MODE_PRIVATE)
        prefs.edit().putString("key_settings_json", settingsJson).apply()
        // Keep the legacy keys in sync so older service code still works.
        try {
            val json = org.json.JSONObject(settingsJson)
            val servicePrefs = activity.getSharedPreferences("forwarder_service_prefs", Context.MODE_PRIVATE)
            servicePrefs.edit()
                .putBoolean("key_show_notif_when_stopped", json.optBoolean("showNotificationWhenStopped", false))
                .putBoolean("key_show_status_bar_notification", json.optBoolean("showStatusBarNotification", true))
                .putBoolean("key_attach_push_photos", json.optBoolean("attachPushPhotos", true))
                .apply()
        } catch (e: Exception) {
            Log.e("PushToWeb", "Failed to sync forwarding settings", e)
        }
    }

    @JavascriptInterface
    fun getQueueSize(): Int = DeliveryQueue.pendingCount(activity)

    @JavascriptInterface
    fun saveTelegramConfig(token: String, chatId: String, endpoint: String, webhook: String) {
        Config.TELEGRAM_BOT_TOKEN = token
        Config.TELEGRAM_CHAT_ID = chatId
        if (endpoint.isNotEmpty()) Config.TELEGRAM_API_ENDPOINT = endpoint
        Config.WEBHOOK_URL = webhook

        val prefs = activity.getSharedPreferences("pushtoweb_config", Context.MODE_PRIVATE)
        prefs.edit()
            .putString("bot_token", token)
            .putString("chat_id", chatId)
            .putString("api_endpoint", endpoint)
            .putString("webhook_url", webhook)
            .apply()
    }

    @JavascriptInterface
    fun getTelegramConfig(): String {
        val prefs = activity.getSharedPreferences("pushtoweb_config", Context.MODE_PRIVATE)
        val token = prefs.getString("bot_token", Config.TELEGRAM_BOT_TOKEN) ?: Config.TELEGRAM_BOT_TOKEN
        val chatId = prefs.getString("chat_id", Config.TELEGRAM_CHAT_ID) ?: Config.TELEGRAM_CHAT_ID
        val endpoint = prefs.getString("api_endpoint", Config.TELEGRAM_API_ENDPOINT) ?: Config.TELEGRAM_API_ENDPOINT
        val webhook = prefs.getString("webhook_url", Config.WEBHOOK_URL) ?: Config.WEBHOOK_URL

        val json = org.json.JSONObject()
        json.put("botToken", token)
        json.put("chatId", chatId)
        json.put("apiEndpoint", endpoint)
        json.put("webhookUrl", webhook)
        return json.toString()
    }

    @JavascriptInterface
    fun sendTestTelegram() {
        CoroutineScope(Dispatchers.IO).launch {
            val result = TelegramSender.sendImmediate(
                activity,
                "Связь с нативным приложением PushToWeb работает отлично!"
            )
            val message = if (result.success) "Тестовое сообщение отправлено в Telegram" else "Ошибка: ${result.error}"
            activity.runOnUiThread {
                Toast.makeText(activity, message, Toast.LENGTH_SHORT).show()
                (activity as? MainActivity)?.notifyTelegramMessageResult(result.success, message)
            }
        }
    }

    @JavascriptInterface
    fun testTelegramToken() {
        CoroutineScope(Dispatchers.IO).launch {
            val result = TelegramSender.testToken(SettingsStore.load(activity))
            val message = if (result.success) "Токен бота верный" else "Ошибка токена: ${result.error}"
            activity.runOnUiThread {
                Toast.makeText(activity, message, Toast.LENGTH_LONG).show()
                (activity as? MainActivity)?.notifyTelegramTokenResult(result.success, message)
            }
        }
    }

    @JavascriptInterface
    fun sendTestSmtp() {
        CoroutineScope(Dispatchers.IO).launch {
            val config = SettingsStore.load(activity)
            val result = SmtpSender.send(
                config,
                "${config.smtpSubjectPrefix.ifBlank { "PushToWeb" }} · SMTP test",
                "<b>PushToWeb SMTP test</b><br>Соединение с SMTP-сервером работает."
            )
            val message = if (result.success) "Тестовое письмо отправлено" else "Ошибка SMTP: ${result.error}"
            activity.runOnUiThread {
                Toast.makeText(activity, message, Toast.LENGTH_LONG).show()
                (activity as? MainActivity)?.notifySmtpTestResult(result.success, message)
            }
        }
    }

    @JavascriptInterface
    fun resendLog(logJson: String, channel: String) {
        try {
            val log = org.json.JSONObject(logJson)
            val id = log.optString("id", "")
            TelegramSender.enqueuePayload(
                context = activity,
                type = log.optString("type", "notification"),
                sender = log.optString("sender", ""),
                text = log.optString("text", ""),
                appName = log.optString("appName", ""),
                packageName = log.optString("packageName", ""),
                title = log.optString("title", ""),
                operator = log.optString("operator", ""),
                simSlot = if (log.has("simSlot")) log.optInt("simSlot") else null,
                otpCode = log.optString("otpCode", "").ifBlank { null },
                matchedRuleId = log.optString("matchedRuleId", "").ifBlank { null },
                deliveryMode = if (channel == "smtp") "smtp" else "telegram",
                existingLogId = id.ifBlank { null },
                timestamp = log.optLong("timestamp", System.currentTimeMillis())
            )
            Toast.makeText(activity, "Повторная отправка поставлена в очередь", Toast.LENGTH_SHORT).show()
        } catch (e: Exception) {
            Toast.makeText(activity, "Ошибка повторной отправки: ${e.message}", Toast.LENGTH_LONG).show()
        }
    }

    private fun isNotificationAllowedForPackage(app: ApplicationInfo): Boolean {
        val pkgName = app.packageName
        try {
            val appOps = activity.getSystemService(Context.APP_OPS_SERVICE) as? AppOpsManager
            if (appOps != null) {
                val mode = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    appOps.unsafeCheckOpNoThrow("android:post_notification", app.uid, pkgName)
                } else {
                    @Suppress("DEPRECATION")
                    appOps.checkOpNoThrow("android:post_notification", app.uid, pkgName)
                }
                if (mode != AppOpsManager.MODE_ALLOWED) {
                    return false
                }
            }

            // On Android 13+ (API 33+), check runtime permission POST_NOTIFICATIONS if requested
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                val pm = activity.packageManager
                val permStatus = pm.checkPermission(android.Manifest.permission.POST_NOTIFICATIONS, pkgName)
                val pkgInfo = try {
                    pm.getPackageInfo(pkgName, PackageManager.GET_PERMISSIONS)
                } catch (e: Exception) {
                    null
                }
                val requested = pkgInfo?.requestedPermissions
                if (requested != null && requested.contains(android.Manifest.permission.POST_NOTIFICATIONS)) {
                    if (permStatus != PackageManager.PERMISSION_GRANTED) {
                        return false
                    }
                }
            }
            return true
        } catch (e: Exception) {
            return false
        }
    }

    @JavascriptInterface
    fun getInstalledApps(): String {
        return try {
            val pm = activity.packageManager
            val apps = pm.getInstalledApplications(PackageManager.GET_META_DATA)
            val jsonArray = org.json.JSONArray()

            for (app in apps) {
                val pkgName = app.packageName
                if (pkgName == activity.packageName) continue

                // ONLY apps that have notification permission / notifications enabled
                if (!isNotificationAllowedForPackage(app)) continue

                val isSystem = (app.flags and ApplicationInfo.FLAG_SYSTEM) != 0
                val launchIntent = pm.getLaunchIntentForPackage(pkgName)
                val isSmsApp = pkgName.contains("mms") || pkgName.contains("telephony") || pkgName.contains("messaging")

                // Only include apps that have a launch intent (UI) or are SMS apps
                if (launchIntent != null || isSmsApp) {
                    val label = try {
                        pm.getApplicationLabel(app).toString()
                    } catch (e: Exception) {
                        pkgName
                    }

                    val json = org.json.JSONObject()
                    json.put("packageName", pkgName)
                    json.put("appName", label)
                    json.put("isSystem", isSystem)
                    jsonArray.put(json)
                }
            }
            jsonArray.toString()
        } catch (e: Exception) {
            "[]"
        }
    }

    @JavascriptInterface
    fun saveBackupJson(jsonContent: String, fileName: String) {
        val mainActivity = activity as? MainActivity
        if (mainActivity != null) {
            mainActivity.saveBackupWithStoragePicker(jsonContent, fileName)
        } else {
            activity.runOnUiThread {
                try {
                    val downloadsDir = android.os.Environment.getExternalStoragePublicDirectory(android.os.Environment.DIRECTORY_DOWNLOADS)
                    val file = java.io.File(downloadsDir, if (fileName.isEmpty()) "pushtoweb_backup.json" else fileName)
                    file.writeText(jsonContent)
                    Toast.makeText(activity, "Сохранено в Загрузки: ${file.name}", Toast.LENGTH_LONG).show()
                } catch (e: Exception) {
                    Toast.makeText(activity, "Ошибка сохранения бэкапа: ${e.message}", Toast.LENGTH_SHORT).show()
                }
            }
        }
    }

    @JavascriptInterface
    fun syncAppRules(rulesJson: String) {
        val prefs = activity.getSharedPreferences("pushtoweb_rules", Context.MODE_PRIVATE)
        prefs.edit().putString("key_app_rules_json", rulesJson).apply()
    }

    @JavascriptInterface
    fun getForwardedLogs(): String {
        val prefs = activity.getSharedPreferences("pushtoweb_logs", Context.MODE_PRIVATE)
        return prefs.getString("key_logs_json", "[]") ?: "[]"
    }

    @JavascriptInterface
    fun recordForwardedLog(logJson: String) {
        try {
            val prefs = activity.getSharedPreferences("pushtoweb_logs", Context.MODE_PRIVATE)
            val currentRaw = prefs.getString("key_logs_json", "[]") ?: "[]"
            val currentArray = org.json.JSONArray(currentRaw)
            val newEntry = org.json.JSONObject(logJson)
            
            val updatedArray = org.json.JSONArray()
            updatedArray.put(newEntry)
            for (i in 0 until Math.min(currentArray.length(), 199)) {
                updatedArray.put(currentArray.get(i))
            }
            prefs.edit().putString("key_logs_json", updatedArray.toString()).apply()
        } catch (e: Exception) {
            e.printStackTrace()
        }
    }

    @JavascriptInterface
    fun clearForwardedLogs() {
        val prefs = activity.getSharedPreferences("pushtoweb_logs", Context.MODE_PRIVATE)
        prefs.edit().putString("key_logs_json", "[]").apply()
    }

    @JavascriptInterface
    fun getAppVersionName(): String {
        return try {
            val pInfo = activity.packageManager.getPackageInfo(activity.packageName, 0)
            pInfo.versionName ?: Config.APP_VERSION_NAME
        } catch (e: Exception) {
            Config.APP_VERSION_NAME
        }
    }

    @JavascriptInterface
    fun openExternalUrl(url: String) {
        try {
            val intent = Intent(Intent.ACTION_VIEW, Uri.parse(url)).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            activity.startActivity(intent)
        } catch (e: Exception) {
            activity.runOnUiThread {
                Toast.makeText(activity, "Не удалось открыть ссылку: ${e.message}", Toast.LENGTH_SHORT).show()
            }
        }
    }

    @JavascriptInterface
    fun downloadAndInstallApk(apkUrl: String, fileName: String? = null, sha256: String? = null) {
        val mainActivity = activity as? MainActivity
        if (mainActivity != null) {
            mainActivity.downloadAndInstallApk(apkUrl, fileName, sha256)
        } else {
            openExternalUrl(apkUrl)
        }
    }

    @JavascriptInterface
    fun cancelApkDownload() {
        val mainActivity = activity as? MainActivity
        mainActivity?.cancelApkDownload()
    }

    @JavascriptInterface
    fun deleteDownloadedApk() {
        val mainActivity = activity as? MainActivity
        mainActivity?.cleanDownloadedApkFiles()
    }
}
