package ru.pushtoweb.app

import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

data class FormattedMessage(
    val text: String,
    val otpCode: String?
)

object MessageFormatter {
    private val otpSignal = Regex(
        "(код|code|пароль|pass|подтвержд|auth|verif|смс-код|sms-code|security|pin|пин|вход|одноразовый|secure|confirmation)",
        RegexOption.IGNORE_CASE
    )

    private val signaledPatterns = listOf(
        Regex("(?:код(?: подтверждения| для входа| авторизации)?|code|пароль|pin|пин)[\\s:—–-]+([0-9]{4,8})", RegexOption.IGNORE_CASE),
        Regex("([0-9]{4,8})[\\s:—–-]+(?:ваш |is your )?(?:код|code|пароль)", RegexOption.IGNORE_CASE),
        Regex("(?:код|code)[\\s:—–-]+([0-9]{3}[-\\s][0-9]{3})", RegexOption.IGNORE_CASE)
    )

    private val standaloneDigits = Regex("\\b([0-9]{4,8})\\b")

    fun extractOtp(text: String): String? {
        if (text.isBlank()) return null
        for (pattern in signaledPatterns) {
            val match = pattern.find(text) ?: continue
            val value = match.groupValues.getOrNull(1)?.replace(" ", "")?.replace("-", "")
            if (!value.isNullOrBlank()) return value
        }

        if (otpSignal.containsMatchIn(text)) {
            for (match in standaloneDigits.findAll(text)) {
                val raw = match.groupValues[1]
                val number = raw.toIntOrNull() ?: continue
                if (raw.length == 4 && number in 2020..2035) continue
                if (number > 1000 && number % 500 == 0) continue
                return raw
            }
        }
        return null
    }

    fun maskSensitiveNumbers(text: String): String {
        if (text.isBlank()) return text
        return Regex("\\b(\\d{4})[\\s-]?\\d{4}[\\s-]?\\d{4}[\\s-]?(\\d{4})\\b")
            .replace(text) { match -> "${match.groupValues[1]} **** **** ${match.groupValues[2]}" }
    }

    fun escapeHtml(value: String): String {
        return value
            .replace("&", "&amp;")
            .replace("<", "&lt;")
            .replace(">", "&gt;")
    }

    fun format(
        config: ForwardingConfig,
        type: String,
        appName: String,
        sender: String,
        title: String,
        text: String,
        operator: String,
        simSlot: Int?,
        timestamp: Long
    ): FormattedMessage {
        val isSms = type == "sms"
        val safeText = if (config.maskSensitiveDigits) maskSensitiveNumbers(text) else text
        val safeTitle = if (config.maskSensitiveDigits) maskSensitiveNumbers(title) else title
        val combined = listOf(safeTitle, safeText).filter { it.isNotBlank() }.joinToString(" ")
        val otp = extractOtp(combined)

        val escapedApp = escapeHtml(appName.ifBlank { if (isSms) "SMS" else "Уведомление" })
        val escapedSender = escapeHtml(sender)
        val escapedTitle = escapeHtml(safeTitle)
        val escapedText = escapeHtml(safeText)
        val resolvedOperator = operator.ifBlank {
            if (simSlot == 2) config.sim2OperatorName else config.sim1OperatorName
        }
        val escapedOperator = escapeHtml(resolvedOperator)

        val timeFormat = SimpleDateFormat("HH:mm:ss", Locale.getDefault())
        val dateFormat = SimpleDateFormat("dd.MM.yyyy", Locale.getDefault())
        val time = timeFormat.format(Date(timestamp))
        val date = dateFormat.format(Date(timestamp))

        val otpBlock = if (otp != null) {
            config.otpHighlightTemplate
                .replace("{otp_code}", otp)
                .replace("{otpCode}", otp)
        } else {
            ""
        }

        val metaParts = mutableListOf<String>()
        if (config.showOperator && escapedOperator.isNotBlank()) metaParts.add("📶 $escapedOperator")
        if (config.showTimestamp) metaParts.add("⏰ $date $time")
        val metaFooter = metaParts.joinToString("  ·  ")
        val senderInfo = escapedSender

        fun applyVariables(template: String): String {
            var result = template
            result = Regex("\\{(?:app_name|appName)\\}", RegexOption.IGNORE_CASE).replace(result) { escapedApp }
            result = Regex("\\{(?:sender)\\}", RegexOption.IGNORE_CASE).replace(result) { escapedSender }
            result = Regex("\\{(?:sender_info|senderInfo)\\}", RegexOption.IGNORE_CASE).replace(result) { senderInfo }
            result = Regex("\\{(?:title)\\}", RegexOption.IGNORE_CASE).replace(result) { escapedTitle }
            result = Regex("\\{(?:text|message|body)\\}", RegexOption.IGNORE_CASE).replace(result) { escapedText }
            result = Regex("\\{(?:otp_code|otpCode)\\}", RegexOption.IGNORE_CASE).replace(result) { otp ?: "" }
            result = Regex("\\{(?:otp_block|otpBlock)\\}", RegexOption.IGNORE_CASE).replace(result) { if (otpBlock.isNotBlank()) "$otpBlock\n" else "" }
            result = Regex("\\{(?:operator|simOperator|carrier)\\}", RegexOption.IGNORE_CASE).replace(result) { escapedOperator }
            result = Regex("\\{(?:time|timestamp)\\}", RegexOption.IGNORE_CASE).replace(result) { time }
            result = Regex("\\{(?:date)\\}", RegexOption.IGNORE_CASE).replace(result) { date }
            result = Regex("\\{(?:meta_footer|metaFooter|footer)\\}", RegexOption.IGNORE_CASE).replace(result) { metaFooter }
            return result
        }

        val template = if (isSms) config.smsTemplate else config.pushTemplate
        val output = applyVariables(template)
            .replace(Regex("\\n{3,}"), "\n\n")
            .trim()

        return FormattedMessage(output, otp)
    }
}
