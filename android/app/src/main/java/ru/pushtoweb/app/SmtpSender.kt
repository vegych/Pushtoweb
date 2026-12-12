package ru.pushtoweb.app

import android.util.Base64
import java.io.BufferedReader
import java.io.BufferedWriter
import java.io.InputStreamReader
import java.io.OutputStreamWriter
import java.net.InetSocketAddress
import java.net.Socket
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import javax.net.ssl.SSLSocket
import javax.net.ssl.SSLSocketFactory

data class SmtpResult(
    val success: Boolean,
    val error: String? = null
)

object SmtpSender {
    private const val TIMEOUT_MS = 20_000

    fun send(config: ForwardingConfig, subject: String, htmlBody: String): SmtpResult {
        if (!config.smtpEnabled) return SmtpResult(false, "SMTP выключен")
        val host = config.smtpHost.trim()
        val to = config.smtpTo.trim()
        val from = config.smtpFrom.trim().ifBlank { config.smtpUsername.trim() }
        if (host.isBlank()) return SmtpResult(false, "Не указан SMTP-сервер")
        if (to.isBlank()) return SmtpResult(false, "Не указан получатель SMTP")
        if (from.isBlank()) return SmtpResult(false, "Не указан адрес отправителя SMTP")

        var socket: Socket? = null
        var reader: BufferedReader? = null
        var writer: BufferedWriter? = null

        try {
            socket = when (config.smtpSecurity) {
                "ssl" -> {
                    val ssl = SSLSocketFactory.getDefault().createSocket() as SSLSocket
                    ssl.connect(InetSocketAddress(host, config.smtpPort), TIMEOUT_MS)
                    ssl.startHandshake()
                    ssl
                }
                else -> Socket().apply {
                    connect(InetSocketAddress(host, config.smtpPort), TIMEOUT_MS)
                }
            }
            socket.soTimeout = TIMEOUT_MS
            reader = BufferedReader(InputStreamReader(socket.getInputStream(), Charsets.UTF_8))
            writer = BufferedWriter(OutputStreamWriter(socket.getOutputStream(), Charsets.UTF_8))

            fun readResponse(): String {
                val first = reader!!.readLine() ?: throw IllegalStateException("SMTP: соединение закрыто")
                val result = StringBuilder(first)
                if (first.length >= 4 && first[3] == '-') {
                    val code = first.substring(0, 3)
                    while (true) {
                        val line = reader!!.readLine() ?: break
                        result.append("\n").append(line)
                        if (line.startsWith("$code ")) break
                    }
                }
                return result.toString()
            }

            fun expect(code: String, context: String): String {
                val response = readResponse()
                if (!response.startsWith(code)) {
                    throw IllegalStateException("SMTP $context: $response")
                }
                return response
            }

            fun command(value: String) {
                writer!!.write(value + "\r\n")
                writer!!.flush()
            }

            expect("220", "приветствие")
            command("EHLO PushToWeb")
            var ehlo = expect("250", "EHLO")

            if (config.smtpSecurity == "starttls") {
                if (!ehlo.contains("STARTTLS", ignoreCase = true)) {
                    throw IllegalStateException("SMTP-сервер не поддерживает STARTTLS")
                }
                command("STARTTLS")
                expect("220", "STARTTLS")
                val ssl = (SSLSocketFactory.getDefault() as SSLSocketFactory)
                    .createSocket(socket, host, config.smtpPort, true) as SSLSocket
                ssl.startHandshake()
                socket = ssl
                reader = BufferedReader(InputStreamReader(ssl.getInputStream(), Charsets.UTF_8))
                writer = BufferedWriter(OutputStreamWriter(ssl.getOutputStream(), Charsets.UTF_8))
                command("EHLO PushToWeb")
                ehlo = expect("250", "EHLO после STARTTLS")
            }

            if (config.smtpUsername.isNotBlank()) {
                command("AUTH LOGIN")
                expect("334", "AUTH LOGIN")
                command(Base64.encodeToString(config.smtpUsername.toByteArray(Charsets.UTF_8), Base64.NO_WRAP))
                expect("334", "AUTH username")
                command(Base64.encodeToString(config.smtpPassword.toByteArray(Charsets.UTF_8), Base64.NO_WRAP))
                expect("235", "AUTH password")
            }

            command("MAIL FROM:<$from>")
            expect("250", "MAIL FROM")
            command("RCPT TO:<$to>")
            expect("250", "RCPT TO")
            command("DATA")
            expect("354", "DATA")

            val date = SimpleDateFormat("EEE, d MMM yyyy HH:mm:ss Z", Locale.US).format(Date())
            val encodedSubject = "=?UTF-8?B?" +
                Base64.encodeToString(subject.toByteArray(Charsets.UTF_8), Base64.NO_WRAP) +
                "?="
            val bodyBase64 = Base64.encodeToString(htmlBody.toByteArray(Charsets.UTF_8), Base64.NO_WRAP)
                .chunked(76)
                .joinToString("\r\n")

            val message = buildString {
                append("From: ").append(from).append("\r\n")
                append("To: ").append(to).append("\r\n")
                append("Subject: ").append(encodedSubject).append("\r\n")
                append("Date: ").append(date).append("\r\n")
                append("MIME-Version: 1.0\r\n")
                append("Content-Type: text/html; charset=UTF-8\r\n")
                append("Content-Transfer-Encoding: base64\r\n")
                append("\r\n")
                append(bodyBase64)
                append("\r\n")
            }

            writer!!.write(message)
            writer!!.flush()
            command(".")
            expect("250", "отправка письма")
            command("QUIT")
            return SmtpResult(true)
        } catch (e: Exception) {
            return SmtpResult(false, e.message ?: "Ошибка SMTP")
        } finally {
            try { writer?.close() } catch (ignored: Exception) {}
            try { reader?.close() } catch (ignored: Exception) {}
            try { socket?.close() } catch (ignored: Exception) {}
        }
    }
}
