package ru.pushtoweb.app

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject

object LogStore {
    private const val PREFS = "pushtoweb_logs"
    private const val KEY = "key_logs_json"
    private const val LIMIT = 200

    @Synchronized
    fun add(context: Context, entry: JSONObject) {
        val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        val current = readArray(prefs.getString(KEY, "[]"))
        val updated = JSONArray()
        updated.put(entry)
        for (index in 0 until minOf(current.length(), LIMIT - 1)) {
            updated.put(current.optJSONObject(index) ?: continue)
        }
        prefs.edit().putString(KEY, updated.toString()).apply()
    }

    @Synchronized
    fun updateStatus(
        context: Context,
        id: String,
        status: String,
        errorDetails: String? = null,
        telegramMessageId: Int? = null,
        blockedReason: String? = null,
        deliveredVia: String? = null,
        telegramStatus: String? = null,
        smtpStatus: String? = null,
        telegramError: String? = null,
        smtpError: String? = null
    ) {
        val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        val current = readArray(prefs.getString(KEY, "[]"))
        for (index in 0 until current.length()) {
            val item = current.optJSONObject(index) ?: continue
            if (item.optString("id") == id) {
                item.put("status", status)
                if (errorDetails != null) item.put("errorDetails", errorDetails)
                if (blockedReason != null) item.put("blockedReason", blockedReason)
                if (telegramMessageId != null) item.put("telegramMessageId", telegramMessageId)
                if (deliveredVia != null) item.put("deliveredVia", deliveredVia)
                if (telegramStatus != null) item.put("telegramStatus", telegramStatus)
                if (smtpStatus != null) item.put("smtpStatus", smtpStatus)
                if (telegramError != null) item.put("telegramError", telegramError)
                if (smtpError != null) item.put("smtpError", smtpError)
                break
            }
        }
        prefs.edit().putString(KEY, current.toString()).apply()
    }

    @Synchronized
    fun resetForResend(context: Context, id: String, mode: String) {
        val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        val current = readArray(prefs.getString(KEY, "[]"))
        for (index in 0 until current.length()) {
            val item = current.optJSONObject(index) ?: continue
            if (item.optString("id") == id) {
                item.put("status", "queued")
                item.remove("deliveredVia")
                item.remove("telegramError")
                item.remove("smtpError")
                item.remove("telegramMessageId")
                item.remove("blockedReason")
                item.remove("errorDetails")
                item.put("telegramStatus", when (mode) {
                    "smtp" -> "disabled"
                    else -> "pending"
                })
                item.put("smtpStatus", when (mode) {
                    "telegram" -> "disabled"
                    else -> "pending"
                })
                break
            }
        }
        prefs.edit().putString(KEY, current.toString()).apply()
    }

    fun getAll(context: Context): String {
        return context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(KEY, "[]") ?: "[]"
    }

    fun clear(context: Context) {
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString(KEY, "[]").apply()
    }

    fun createEntry(
        id: String,
        payload: IncomingPayload,
        appName: String,
        status: String,
        reason: String? = null,
        otpCode: String? = null,
        matchedRuleId: String? = null
    ): JSONObject {
        return JSONObject().apply {
            put("id", id)
            put("timestamp", payload.timestamp)
            put("type", payload.type)
            put("packageName", payload.packageName)
            put("appName", appName.ifBlank { if (payload.type == "sms") "SMS" else "Уведомление" })
            put("sender", payload.sender)
            put("title", payload.title)
            put("text", payload.text)
            if (payload.simSlot != null) put("simSlot", payload.simSlot)
            if (payload.operator.isNotBlank()) put("operator", payload.operator)
            put("status", status)
            if (reason != null) put("blockedReason", reason)
            if (otpCode != null) put("otpCode", otpCode)
            if (matchedRuleId != null) put("matchedRuleId", matchedRuleId)
        }
    }

    private fun readArray(raw: String?): JSONArray {
        return try {
            JSONArray(raw ?: "[]")
        } catch (e: Exception) {
            JSONArray()
        }
    }
}
