package ru.pushtoweb.app

import android.content.Context
import android.graphics.Bitmap
import androidx.work.BackoffPolicy
import androidx.work.Constraints
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.WorkManager
import okhttp3.ConnectionPool
import okhttp3.Credentials
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.MultipartBody
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.asRequestBody
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONObject
import java.io.File
import java.net.Authenticator
import java.net.InetSocketAddress
import java.net.PasswordAuthentication
import java.net.Proxy
import java.util.concurrent.TimeUnit

data class SendResult(
    val success: Boolean,
    val messageId: Int? = null,
    val error: String? = null,
    val retryable: Boolean = false,
    val blocked: Boolean = false,
    val blockedReason: String? = null
)

object TelegramSender {
    private val client = OkHttpClient.Builder()
        .connectTimeout(15, TimeUnit.SECONDS)
        .readTimeout(20, TimeUnit.SECONDS)
        .writeTimeout(20, TimeUnit.SECONDS)
        .connectionPool(ConnectionPool(5, 5, TimeUnit.MINUTES))
        .retryOnConnectionFailure(true)
        .build()

    private val jsonMediaType = "application/json; charset=utf-8".toMediaType()
    private val jpegMediaType = "image/jpeg".toMediaType()

    private fun clientFor(config: ForwardingConfig): OkHttpClient {
        if (!config.telegramProxyEnabled || config.telegramProxyHost.isBlank() || config.telegramProxyPort <= 0) {
            return client
        }

        val proxyType = if (config.telegramProxyType.equals("socks", ignoreCase = true)) {
            Proxy.Type.SOCKS
        } else {
            Proxy.Type.HTTP
        }
        val proxy = Proxy(proxyType, InetSocketAddress(config.telegramProxyHost.trim(), config.telegramProxyPort))
        val builder = client.newBuilder().proxy(proxy)

        if (config.telegramProxyUsername.isNotBlank()) {
            if (proxyType == Proxy.Type.HTTP) {
                builder.proxyAuthenticator { _, response ->
                    val credential = Credentials.basic(
                        config.telegramProxyUsername,
                        config.telegramProxyPassword
                    )
                    response.request.newBuilder()
                        .header("Proxy-Authorization", credential)
                        .build()
                }
            } else {
                // Java's SOCKS implementation uses the global authenticator.
                Authenticator.setDefault(object : Authenticator() {
                    override fun getPasswordAuthentication(): PasswordAuthentication {
                        return PasswordAuthentication(
                            config.telegramProxyUsername,
                            config.telegramProxyPassword.toCharArray()
                        )
                    }
                })
            }
        }

        return builder.build()
    }

    fun ensureConfigLoaded(context: Context) {
        // Settings are loaded lazily from SettingsStore; kept for source compatibility.
        SettingsStore.load(context)
    }

    fun enqueuePayload(
        context: Context,
        type: String,
        sender: String,
        text: String,
        appName: String = "",
        packageName: String = "",
        title: String = "",
        operator: String = "",
        simSlot: Int? = null,
        imageBitmap: Bitmap? = null,
        otpCode: String? = null,
        matchedRuleId: String? = null,
        silent: Boolean = false,
        deliveryMode: String = "auto",
        existingLogId: String? = null,
        timestamp: Long = System.currentTimeMillis()
    ): String {
        val payload = IncomingPayload(
            type = type,
            packageName = packageName,
            appName = appName,
            sender = sender,
            title = title,
            text = text,
            timestamp = timestamp,
            simSlot = simSlot,
            operator = operator
        )
        val logId = existingLogId ?: "log_${timestamp}_${(1000..9999).random()}"
        val displayName = appName.ifBlank { if (type == "sms") "SMS" else "Уведомление" }
        if (existingLogId != null) {
            LogStore.resetForResend(context, existingLogId, deliveryMode)
        } else {
            val entry = LogStore.createEntry(
                id = logId,
                payload = payload,
                appName = displayName,
                status = "queued",
                otpCode = otpCode,
                matchedRuleId = matchedRuleId
            )
            LogStore.add(context, entry)
        }

        val imagePath = imageBitmap?.let { saveImage(context, logId, it) }
        val json = JSONObject().apply {
            put("logId", logId)
            put("type", type)
            put("sender", sender)
            put("text", text)
            put("appName", appName)
            put("packageName", packageName)
            put("title", title)
            put("operator", operator)
            if (simSlot != null) put("simSlot", simSlot)
            put("timestamp", timestamp)
            put("silent", silent)
            put("deliveryMode", deliveryMode)
        }

        DeliveryQueue.enqueue(context, json.toString(), imagePath)
        schedule(context)
        return logId
    }

    fun schedule(context: Context) {
        val request = OneTimeWorkRequestBuilder<DeliveryWorker>()
            .setConstraints(
                Constraints.Builder()
                    .setRequiredNetworkType(NetworkType.CONNECTED)
                    .build()
            )
            .setBackoffCriteria(BackoffPolicy.EXPONENTIAL, 15, TimeUnit.SECONDS)
            .build()
        WorkManager.getInstance(context.applicationContext)
            .enqueueUniqueWork("pushtoweb-delivery", ExistingWorkPolicy.APPEND_OR_REPLACE, request)
    }

    fun sendQueued(context: Context, item: QueueItem): SendResult {
        val payload = try {
            JSONObject(item.payloadJson)
        } catch (e: Exception) {
            return SendResult(success = false, error = "Повреждённая запись очереди", retryable = false)
        }
        val config = SettingsStore.load(context)

        return if (config.customWebhookUrl.isNotBlank()) {
            sendWebhook(config, payload)
        } else {
            sendTelegram(config, payload, item.imagePath)
        }
    }

    fun sendImmediate(context: Context, text: String): SendResult {
        val config = SettingsStore.load(context)
        val payload = JSONObject().apply {
            put("type", "notification")
            put("sender", "PushToWeb")
            put("text", text)
            put("appName", "PushToWeb")
            put("title", "")
            put("operator", "")
            put("timestamp", System.currentTimeMillis())
        }
        return sendTelegram(config, payload, null)
    }

    fun testToken(config: ForwardingConfig): SendResult {
        if (config.telegramBotToken.isBlank()) {
            return SendResult(success = false, error = "Токен бота не указан", retryable = false)
        }
        return try {
            val endpoint = config.telegramApiEndpoint.trimEnd('/')
            val request = Request.Builder()
                .url("$endpoint/bot${config.telegramBotToken}/getMe")
                .build()
            parseTelegramResponse(clientFor(config).newCall(request).execute())
        } catch (e: Exception) {
            SendResult(success = false, error = e.message ?: "Ошибка сети", retryable = true)
        }
    }

    private fun sendWebhook(config: ForwardingConfig, payload: JSONObject): SendResult {
        return try {
            val requestBuilder = Request.Builder()
                .url(config.customWebhookUrl)
                .post(payload.toString().toRequestBody(jsonMediaType))
            if (config.gatewayApiKey.isNotBlank()) {
                requestBuilder.header("X-API-Key", config.gatewayApiKey)
            }
            val response = clientFor(config).newCall(requestBuilder.build()).execute()
            val body = response.body?.string().orEmpty()
            response.close()

            if (!response.isSuccessful) {
                val retryable = response.code == 429 || response.code >= 500
                return SendResult(
                    success = false,
                    error = "Webhook HTTP ${response.code}",
                    retryable = retryable
                )
            }

            val json = try {
                JSONObject(body)
            } catch (e: Exception) {
                JSONObject()
            }
            if (json.has("forwarded") && !json.optBoolean("forwarded", true)) {
                return SendResult(
                    success = false,
                    blocked = true,
                    blockedReason = json.optString("reason", "Заблокировано фильтром шлюза"),
                    error = json.optString("reason", "Заблокировано фильтром шлюза")
                )
            }
            SendResult(
                success = json.optBoolean("success", true),
                messageId = if (json.has("telegramMessageId")) json.optInt("telegramMessageId") else null,
                error = json.optString("error", "").ifBlank { null },
                retryable = false
            )
        } catch (e: Exception) {
            SendResult(success = false, error = e.message ?: "Ошибка webhook", retryable = true)
        }
    }

    private fun sendTelegram(config: ForwardingConfig, payload: JSONObject, imagePath: String?): SendResult {
        if (config.telegramBotToken.isBlank() || config.telegramChatId.isBlank()) {
            return SendResult(success = false, error = "Не настроены Bot Token и Chat ID", retryable = false)
        }

        val type = payload.optString("type", "notification")
        val appName = payload.optString("appName", "")
        val sender = payload.optString("sender", "")
        val title = payload.optString("title", "")
        val text = payload.optString("text", "")
        val operator = payload.optString("operator", "")
        val simSlot = if (payload.has("simSlot")) payload.optInt("simSlot") else null
        val timestamp = payload.optLong("timestamp", System.currentTimeMillis())
        val silent = payload.optBoolean("silent", false)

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

        val image = imagePath?.let { File(it) }?.takeIf { it.exists() }
        if (image != null) {
            val photoResult = sendPhoto(config, formatted.text, image, silent)
            if (photoResult.success || photoResult.blocked || !photoResult.retryable) {
                if (photoResult.success) image.delete()
                if (photoResult.success || photoResult.blocked) return photoResult
            }
            // Photo failed with a retryable/parse error: fall through to a text message.
        }

        return sendMessage(config, formatted.text, silent)
    }

    private fun sendMessage(config: ForwardingConfig, text: String, silent: Boolean): SendResult {
        return try {
            val body = JSONObject().apply {
                put("chat_id", config.telegramChatId)
                put("text", text.take(4096))
                put("parse_mode", "HTML")
                put("disable_notification", silent)
                put("disable_web_page_preview", true)
            }
            val endpoint = config.telegramApiEndpoint.trimEnd('/')
            val request = Request.Builder()
                .url("$endpoint/bot${config.telegramBotToken}/sendMessage")
                .post(body.toString().toRequestBody(jsonMediaType))
                .build()
            parseTelegramResponse(clientFor(config).newCall(request).execute())
        } catch (e: Exception) {
            SendResult(success = false, error = e.message ?: "Ошибка сети", retryable = true)
        }
    }

    private fun sendPhoto(config: ForwardingConfig, caption: String, file: File, silent: Boolean): SendResult {
        return try {
            val safeCaption = if (caption.length > 1024) caption.take(1020) + "…" else caption
            val body = MultipartBody.Builder()
                .setType(MultipartBody.FORM)
                .addFormDataPart("chat_id", config.telegramChatId)
                .addFormDataPart("caption", safeCaption)
                .addFormDataPart("parse_mode", "HTML")
                .addFormDataPart("disable_notification", silent.toString())
                .addFormDataPart("photo", file.name, file.asRequestBody(jpegMediaType))
                .build()
            val endpoint = config.telegramApiEndpoint.trimEnd('/')
            val request = Request.Builder()
                .url("$endpoint/bot${config.telegramBotToken}/sendPhoto")
                .post(body)
                .build()
            parseTelegramResponse(clientFor(config).newCall(request).execute())
        } catch (e: Exception) {
            SendResult(success = false, error = e.message ?: "Ошибка отправки фото", retryable = true)
        }
    }

    private fun parseTelegramResponse(response: okhttp3.Response): SendResult {
        val body = response.body?.string().orEmpty()
        val code = response.code
        response.close()
        val json = try {
            JSONObject(body)
        } catch (e: Exception) {
            JSONObject()
        }
        if (json.optBoolean("ok", false)) {
            val messageId = json.optJSONObject("result")?.optInt("message_id")
            return SendResult(success = true, messageId = messageId)
        }
        val description = json.optString("description", "HTTP $code")
        val retryable = code == 429 || code >= 500 || description.contains("Too Many Requests", ignoreCase = true)
        return SendResult(success = false, error = description, retryable = retryable)
    }

    private fun saveImage(context: Context, logId: String, bitmap: Bitmap): String? {
        return try {
            val dir = File(context.cacheDir, "pushtoweb_queue")
            if (!dir.exists()) dir.mkdirs()
            val file = File(dir, "$logId.jpg")
            file.outputStream().use { output ->
                bitmap.compress(Bitmap.CompressFormat.JPEG, 88, output)
            }
            if (file.length() > 8L * 1024 * 1024) {
                file.delete()
                null
            } else {
                file.absolutePath
            }
        } catch (e: Exception) {
            null
        }
    }
}
