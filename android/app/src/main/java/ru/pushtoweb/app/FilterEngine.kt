package ru.pushtoweb.app

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject
import java.util.concurrent.ConcurrentHashMap

data class IncomingPayload(
    val type: String,
    val packageName: String = "",
    val appName: String = "",
    val sender: String = "",
    val title: String = "",
    val text: String,
    val timestamp: Long = System.currentTimeMillis(),
    val simSlot: Int? = null,
    val operator: String = "",
    val isOngoing: Boolean = false
)

data class FilterDecision(
    val allowed: Boolean,
    val reason: String,
    val otpCode: String?,
    val formattedText: String,
    val silent: Boolean,
    val matchedRule: JSONObject?
)

object DuplicateCache {
    private val seen = ConcurrentHashMap<String, Long>()

    fun isDuplicate(key: String, windowSec: Int): Boolean {
        if (windowSec <= 0 || key.isBlank()) return false
        val now = System.currentTimeMillis()
        seen.entries.removeIf { now - it.value > 10 * 60 * 1000L }
        val last = seen[key]
        if (last != null && now - last < windowSec * 1000L) return true
        seen[key] = now
        return false
    }

    fun clear() = seen.clear()
}

object FilterEngine {
    private const val RULES_PREFS = "pushtoweb_rules"
    private const val RULES_KEY = "key_app_rules_json"

    fun loadRules(context: Context): JSONArray {
        val raw = context.getSharedPreferences(RULES_PREFS, Context.MODE_PRIVATE)
            .getString(RULES_KEY, "[]") ?: "[]"
        return try {
            JSONArray(raw)
        } catch (e: Exception) {
            JSONArray()
        }
    }

    fun evaluate(context: Context, payload: IncomingPayload): FilterDecision {
        val config = SettingsStore.load(context)
        val isSms = payload.type == "sms"

        if (!config.serviceRunning) {
            return blocked("Заблокировано: сервис пересылки выключен")
        }
        if (isSms && !config.forwardSmsEnabled) {
            return blocked("Заблокировано: пересылка SMS выключена")
        }
        if (!isSms && !config.forwardPushEnabled) {
            return blocked("Заблокировано: пересылка push-уведомлений выключена")
        }
        if (!isSms && payload.isOngoing && config.ignoreOngoing) {
            return blocked("Заблокировано: постоянное / фоновое уведомление")
        }

        val duplicateKey = "${payload.packageName}_${payload.sender}_${payload.title}_${payload.text}"
        if (config.blockDuplicatesSec > 0 && DuplicateCache.isDuplicate(duplicateKey, config.blockDuplicatesSec)) {
            return blocked("Заблокировано: дубликат уведомления")
        }

        if (config.simFilter != "all" && payload.simSlot != null) {
            val expected = if (config.simFilter == "sim1") 1 else 2
            if (payload.simSlot != expected) {
                return blocked("Заблокировано: фильтр SIM ${config.simFilter.uppercase()}, получено SIM ${payload.simSlot}")
            }
        }

        val rules = loadRules(context)
        val matched = findRule(rules, payload, isSms)
        val enabled = matched?.optBoolean("enabled", true) ?: true

        if (config.globalFilterMode == "whitelist") {
            if (matched == null && !isSms) {
                return blocked("Заблокировано: приложение не добавлено в белый список")
            }
            if (matched != null && !enabled) {
                return blocked("Заблокировано: приложение отключено в списке правил", matched)
            }
        } else if (matched != null && !enabled) {
            return blocked("Заблокировано: приложение отключено в списке правил", matched)
        }

        val combined = "${payload.title} ${payload.text}".trim()

        if (matched != null) {
            val exclude = matched.optJSONArray("excludeKeywords")
            if (exclude != null) {
                for (index in 0 until exclude.length()) {
                    val keyword = exclude.optString(index, "").trim()
                    if (keyword.isNotEmpty() && combined.contains(keyword, ignoreCase = true)) {
                        return blocked("Заблокировано: слово-исключение \"$keyword\"", matched)
                    }
                }
            }

            val senderFilter = matched.optString("senderFilter", "").trim()
            if (senderFilter.isNotEmpty()) {
                val allowedSenders = senderFilter.split(",").map { it.trim().lowercase() }.filter { it.isNotEmpty() }
                val senderMatches = allowedSenders.any { payload.sender.lowercase().contains(it) }
                if (!senderMatches) {
                    return blocked("Заблокировано: отправитель \"${payload.sender}\" не совпадает с фильтром", matched)
                }
            }

            val filterMode = matched.optString("filterMode", "all")
            if (filterMode == "regex") {
                val pattern = matched.optString("regexPattern", "").trim()
                if (pattern.isNotEmpty()) {
                    val regexResult = try {
                        Regex(pattern, RegexOption.IGNORE_CASE).containsMatchIn(combined)
                    } catch (e: Exception) {
                        return blocked("Заблокировано: некорректное регулярное выражение /$pattern/", matched)
                    }
                    if (!regexResult) {
                        return blocked("Заблокировано: текст не соответствует регулярному выражению /$pattern/", matched)
                    }
                }
            }

            if (filterMode == "keywords") {
                val keywords = matched.optJSONArray("keywords")
                var hasKeyword = false
                if (keywords != null) {
                    for (index in 0 until keywords.length()) {
                        val keyword = keywords.optString(index, "").trim()
                        if (keyword.isNotEmpty() && combined.contains(keyword, ignoreCase = true)) {
                            hasKeyword = true
                            break
                        }
                    }
                }
                if (!hasKeyword) {
                    return blocked("Заблокировано: не найдено ни одного ключевого слова", matched)
                }
            }
        }

        val shouldExtract = matched?.optBoolean("extractOtp", true) ?: true
        val otp = if (shouldExtract) MessageFormatter.extractOtp(combined) else null
        val isOtpOnly = (matched?.optString("filterMode", "all") == "otp_only") || config.otpOnlyGlobal
        if (isOtpOnly && otp == null) {
            return blocked("Заблокировано: включён режим «только 2FA/OTP», код не найден", matched)
        }

        val ruleName = matched?.optString("name", "")?.takeIf { it.isNotBlank() }
        val appDisplayName = ruleName
            ?: payload.appName.ifBlank { if (isSms) "SMS" else "Уведомление" }
        val formatted = MessageFormatter.format(
            config = config,
            type = payload.type,
            appName = appDisplayName,
            sender = payload.sender,
            title = payload.title,
            text = payload.text,
            operator = payload.operator,
            simSlot = payload.simSlot,
            timestamp = payload.timestamp
        )

        return FilterDecision(
            allowed = true,
            reason = "Разрешено: сообщение от [$appDisplayName] прошло фильтры",
            otpCode = formatted.otpCode,
            formattedText = formatted.text,
            silent = matched?.optBoolean("silent", false) ?: false,
            matchedRule = matched
        )
    }

    private fun findRule(rules: JSONArray, payload: IncomingPayload, isSms: Boolean): JSONObject? {
        val packageName = payload.packageName.trim()
        val appName = payload.appName.trim()

        for (index in 0 until rules.length()) {
            val item = rules.optJSONObject(index) ?: continue
            if (packageName.isNotEmpty() && item.optString("packageName", "").equals(packageName, ignoreCase = true)) {
                return item
            }
        }
        for (index in 0 until rules.length()) {
            val item = rules.optJSONObject(index) ?: continue
            if (appName.isNotEmpty() && item.optString("name", "").equals(appName, ignoreCase = true)) {
                return item
            }
        }
        if (isSms) {
            for (index in 0 until rules.length()) {
                val item = rules.optJSONObject(index) ?: continue
                if (item.optString("category", "") == "sms") return item
            }
        }
        return null
    }

    private fun blocked(reason: String, rule: JSONObject? = null): FilterDecision {
        return FilterDecision(
            allowed = false,
            reason = reason,
            otpCode = null,
            formattedText = "",
            silent = false,
            matchedRule = rule
        )
    }
}
