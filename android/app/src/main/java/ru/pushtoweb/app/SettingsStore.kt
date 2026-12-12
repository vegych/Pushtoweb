package ru.pushtoweb.app

import android.content.Context
import org.json.JSONObject

data class ForwardingConfig(
    val serviceRunning: Boolean = false,
    val forwardSmsEnabled: Boolean = true,
    val forwardPushEnabled: Boolean = true,
    val telegramDeliveryEnabled: Boolean = true,
    val telegramBotToken: String = "",
    val telegramChatId: String = "",
    val telegramApiEndpoint: String = "https://api.telegram.org",
    val telegramProxyEnabled: Boolean = false,
    val telegramProxyType: String = "http",
    val telegramProxyHost: String = "",
    val telegramProxyPort: Int = 1080,
    val telegramProxyUsername: String = "",
    val telegramProxyPassword: String = "",
    val customWebhookUrl: String = "",
    val gatewayApiKey: String = "",
    val smtpEnabled: Boolean = false,
    val smtpHost: String = "",
    val smtpPort: Int = 465,
    val smtpSecurity: String = "ssl",
    val smtpUsername: String = "",
    val smtpPassword: String = "",
    val smtpFrom: String = "",
    val smtpTo: String = "",
    val smtpSubjectPrefix: String = "PushToWeb",
    val globalFilterMode: String = "whitelist",
    val otpOnlyGlobal: Boolean = false,
    val blockDuplicatesSec: Int = 10,
    val ignoreOngoing: Boolean = true,
    val simFilter: String = "all",
    val sim1OperatorName: String = "",
    val sim2OperatorName: String = "",
    val showOperator: Boolean = true,
    val showTimestamp: Boolean = true,
    val maskSensitiveDigits: Boolean = true,
    val smsTemplate: String = "💬 <b>[SMS]</b> {sender}\n{text}\n\n{otp_block}{meta_footer}",
    val pushTemplate: String = "📲 <b>[{app_name}]</b>\n{sender_info}\n{text}\n\n{otp_block}",
    val otpHighlightTemplate: String = "🔑 Код: <code>{otp_code}</code>",
    val showStatusBarNotification: Boolean = true,
    val showNotificationWhenStopped: Boolean = false,
    val attachPushPhotos: Boolean = true
)

object SettingsStore {
    private const val SETTINGS_PREFS = "pushtoweb_settings"
    private const val SETTINGS_KEY = "key_settings_json"
    private const val CONFIG_PREFS = "pushtoweb_config"

    fun load(context: Context): ForwardingConfig {
        val defaults = ForwardingConfig()
        val raw = context.getSharedPreferences(SETTINGS_PREFS, Context.MODE_PRIVATE)
            .getString(SETTINGS_KEY, null)
        val legacy = context.getSharedPreferences(CONFIG_PREFS, Context.MODE_PRIVATE)
        val servicePrefs = context.getSharedPreferences("forwarder_service_prefs", Context.MODE_PRIVATE)

        val json = try {
            if (raw.isNullOrBlank()) JSONObject() else JSONObject(raw)
        } catch (e: Exception) {
            JSONObject()
        }

        val token = json.optString("telegramBotToken", "").ifBlank {
            legacy.getString("bot_token", "") ?: ""
        }
        val chatId = json.optString("telegramChatId", "").ifBlank {
            legacy.getString("chat_id", "") ?: ""
        }
        val endpoint = json.optString("telegramApiEndpoint", defaults.telegramApiEndpoint).ifBlank {
            legacy.getString("api_endpoint", defaults.telegramApiEndpoint) ?: defaults.telegramApiEndpoint
        }
        val webhook = json.optString("customWebhookUrl", "").ifBlank {
            legacy.getString("webhook_url", "") ?: ""
        }

        return defaults.copy(
            serviceRunning = if (json.has("serviceRunning")) json.optBoolean("serviceRunning", defaults.serviceRunning)
            else servicePrefs.getBoolean("key_service_running", defaults.serviceRunning),
            forwardSmsEnabled = if (json.has("forwardSmsEnabled")) json.optBoolean("forwardSmsEnabled", defaults.forwardSmsEnabled)
            else servicePrefs.getBoolean("key_sms_enabled", defaults.forwardSmsEnabled),
            forwardPushEnabled = if (json.has("forwardPushEnabled")) json.optBoolean("forwardPushEnabled", defaults.forwardPushEnabled)
            else servicePrefs.getBoolean("key_push_enabled", defaults.forwardPushEnabled),
            telegramDeliveryEnabled = json.optBoolean("telegramDeliveryEnabled", defaults.telegramDeliveryEnabled),
            telegramBotToken = token,
            telegramChatId = chatId,
            telegramApiEndpoint = endpoint,
            telegramProxyEnabled = json.optBoolean("telegramProxyEnabled", defaults.telegramProxyEnabled),
            telegramProxyType = json.optString("telegramProxyType", defaults.telegramProxyType),
            telegramProxyHost = json.optString("telegramProxyHost", defaults.telegramProxyHost),
            telegramProxyPort = json.optInt("telegramProxyPort", defaults.telegramProxyPort),
            telegramProxyUsername = json.optString("telegramProxyUsername", defaults.telegramProxyUsername),
            telegramProxyPassword = json.optString("telegramProxyPassword", defaults.telegramProxyPassword),
            customWebhookUrl = webhook,
            gatewayApiKey = json.optString("gatewayApiKey", defaults.gatewayApiKey),
            smtpEnabled = json.optBoolean("smtpEnabled", defaults.smtpEnabled),
            smtpHost = json.optString("smtpHost", defaults.smtpHost),
            smtpPort = json.optInt("smtpPort", defaults.smtpPort),
            smtpSecurity = json.optString("smtpSecurity", defaults.smtpSecurity),
            smtpUsername = json.optString("smtpUsername", defaults.smtpUsername),
            smtpPassword = json.optString("smtpPassword", defaults.smtpPassword),
            smtpFrom = json.optString("smtpFrom", defaults.smtpFrom),
            smtpTo = json.optString("smtpTo", defaults.smtpTo),
            smtpSubjectPrefix = json.optString("smtpSubjectPrefix", defaults.smtpSubjectPrefix),
            globalFilterMode = json.optString("globalFilterMode", defaults.globalFilterMode),
            otpOnlyGlobal = json.optBoolean("otpOnlyGlobal", defaults.otpOnlyGlobal),
            blockDuplicatesSec = json.optInt("blockDuplicatesSec", defaults.blockDuplicatesSec),
            ignoreOngoing = json.optBoolean("ignoreOngoing", defaults.ignoreOngoing),
            simFilter = json.optString("simFilter", defaults.simFilter),
            sim1OperatorName = json.optString("sim1OperatorName", defaults.sim1OperatorName),
            sim2OperatorName = json.optString("sim2OperatorName", defaults.sim2OperatorName),
            showOperator = json.optBoolean("showOperator", defaults.showOperator),
            showTimestamp = json.optBoolean("showTimestamp", defaults.showTimestamp),
            maskSensitiveDigits = json.optBoolean("maskSensitiveDigits", defaults.maskSensitiveDigits),
            smsTemplate = json.optString("smsTemplate", defaults.smsTemplate),
            pushTemplate = json.optString("pushTemplate", defaults.pushTemplate),
            otpHighlightTemplate = json.optString("otpHighlightTemplate", defaults.otpHighlightTemplate),
            showStatusBarNotification = json.optBoolean("showStatusBarNotification", defaults.showStatusBarNotification),
            showNotificationWhenStopped = json.optBoolean("showNotificationWhenStopped", defaults.showNotificationWhenStopped),
            attachPushPhotos = json.optBoolean("attachPushPhotos", defaults.attachPushPhotos)
        )
    }

    fun save(context: Context, json: String) {
        context.getSharedPreferences(SETTINGS_PREFS, Context.MODE_PRIVATE)
            .edit()
            .putString(SETTINGS_KEY, json)
            .apply()
    }
}
