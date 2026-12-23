package ru.pushtoweb.app

import android.app.Notification
import android.content.Context
import android.service.notification.StatusBarNotification
import org.json.JSONObject
import java.security.MessageDigest
import java.util.Collections
import java.util.concurrent.ConcurrentHashMap

object NotificationDeduplicator {
    // Notification key -> hashes of items already forwarded for this notification
    private val keyToSentItems = ConcurrentHashMap<String, MutableSet<String>>()

    // Notification key -> last full raw text sent (for delta extraction)
    private val keyToLastText = ConcurrentHashMap<String, String>()

    // Content hash -> expiry timestamp. Persisted so reposts and process restarts
    // do not forward the same notification again.
    private val globalSentCache = ConcurrentHashMap<String, Long>()

    private const val PREFS_NAME = "pushtoweb_dedup"
    private const val PREFS_KEY = "sent_hashes_v2"
    private const val MAX_ENTRIES = 500
    private const val TEXT_CACHE_TTL_MS = 10 * 60 * 1000L // 10 minutes for text without a message time
    private const val MESSAGE_CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000L // 7 days for time-stamped messages

    @Volatile
    private var loaded = false

    fun processNotification(context: Context, sbn: StatusBarNotification): List<String> {
        val extras = sbn.notification.extras ?: return emptyList()
        val appPackage = sbn.packageName ?: ""
        val sbnKey = sbn.key ?: "${appPackage}_${sbn.id}"

        ensureLoaded(context)

        val title = (extras.getCharSequence(Notification.EXTRA_TITLE)
            ?: extras.getCharSequence(Notification.EXTRA_TITLE_BIG)
            ?: "").toString().trim()

        val sentSet = keyToSentItems.getOrPut(sbnKey) {
            Collections.newSetFromMap(ConcurrentHashMap())
        }

        val now = System.currentTimeMillis()
        cleanOldCache(now)

        val newItems = mutableListOf<String>()

        // 1. Try Notification.EXTRA_MESSAGES (MessagingStyle)
        val rawMessages = extras.getParcelableArray(Notification.EXTRA_MESSAGES)
        if (!rawMessages.isNullOrEmpty()) {
            for (item in rawMessages) {
                val msgText: String
                val msgTime: Long
                when (item) {
                    is android.os.Bundle -> {
                        msgText = item.getCharSequence("text")?.toString()?.trim() ?: ""
                        msgTime = item.getLong("time", 0L)
                    }
                    else -> {
                        msgText = ""
                        msgTime = 0L
                    }
                }
                if (msgText.isNotEmpty() && shouldSend(context, sbnKey, appPackage, title, msgText, msgTime, sentSet, now)) {
                    newItems.add(msgText)
                }
            }
            if (newItems.isNotEmpty()) return newItems
        }

        // 2. Try Notification.EXTRA_TEXT_LINES (InboxStyle)
        val lines = extras.getCharSequenceArray(Notification.EXTRA_TEXT_LINES)
        if (!lines.isNullOrEmpty()) {
            for (line in lines) {
                val lineStr = line?.toString()?.trim() ?: ""
                if (lineStr.isNotEmpty() && shouldSend(context, sbnKey, appPackage, title, lineStr, 0L, sentSet, now)) {
                    newItems.add(lineStr)
                }
            }
            if (newItems.isNotEmpty()) return newItems
        }

        // 3. Fallback to EXTRA_BIG_TEXT / EXTRA_TEXT / tickerText
        val bigText = extras.getCharSequence(Notification.EXTRA_BIG_TEXT)?.toString()?.trim() ?: ""
        val text = extras.getCharSequence(Notification.EXTRA_TEXT)?.toString()?.trim() ?: ""
        val summaryText = extras.getCharSequence(Notification.EXTRA_SUMMARY_TEXT)?.toString()?.trim() ?: ""
        val tickerText = sbn.notification.tickerText?.toString()?.trim() ?: ""

        val rawText = when {
            bigText.isNotEmpty() -> bigText
            text.isNotEmpty() -> text
            summaryText.isNotEmpty() -> summaryText
            tickerText.isNotEmpty() -> tickerText
            else -> ""
        }

        if (rawText.isEmpty()) {
            // Title-only notification if title is present and hasn't been sent
            if (title.isNotEmpty() && shouldSend(context, sbnKey, appPackage, title, title, 0L, sentSet, now)) {
                newItems.add(title)
            }
            return newItems
        }

        val lastText = keyToLastText[sbnKey] ?: ""

        // Delta check: if rawText starts with lastText, extract only the new suffix
        val deltaText = if (lastText.isNotEmpty() && rawText.startsWith(lastText)) {
            rawText.substring(lastText.length).trim()
        } else {
            rawText
        }

        keyToLastText[sbnKey] = rawText

        if (deltaText.isNotEmpty()) {
            if (shouldSend(context, sbnKey, appPackage, title, deltaText, 0L, sentSet, now)) {
                newItems.add(deltaText)
            }
        }

        return newItems
    }

    private fun shouldSend(
        context: Context,
        sbnKey: String,
        packageName: String,
        title: String,
        itemText: String,
        messageTime: Long,
        sentSet: MutableSet<String>,
        now: Long
    ): Boolean {
        if (itemText.isEmpty()) return false
        val identity = buildString {
            append(packageName).append('|').append(title).append('|').append(itemText)
            if (messageTime > 0L) append("|t=").append(messageTime)
        }
        val hash = sha256(identity)

        val alreadyInKeySet = sentSet.contains(hash)
        val expiresAt = globalSentCache[hash]
        val alreadyGlobal = expiresAt != null && now < expiresAt

        if (!alreadyInKeySet && !alreadyGlobal) {
            sentSet.add(hash)
            val ttl = if (messageTime > 0L) MESSAGE_CACHE_TTL_MS else TEXT_CACHE_TTL_MS
            globalSentCache[hash] = now + ttl
            persist(context)
            return true
        }
        return false
    }

    fun onNotificationRemoved(sbnKey: String) {
        keyToSentItems.remove(sbnKey)
        keyToLastText.remove(sbnKey)
    }

    private fun ensureLoaded(context: Context) {
        if (loaded) return
        synchronized(this) {
            if (loaded) return
            val prefs = context.applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            val raw = prefs.getString(PREFS_KEY, null)
            if (!raw.isNullOrBlank()) {
                try {
                    val json = JSONObject(raw)
                    val now = System.currentTimeMillis()
                    val keys = json.keys()
                    while (keys.hasNext()) {
                        val key = keys.next()
                        val expiresAt = json.optLong(key, 0L)
                        if (expiresAt > now) globalSentCache[key] = expiresAt
                    }
                } catch (_: Exception) {
                }
            }
            loaded = true
        }
    }

    private fun persist(context: Context) {
        try {
            val json = JSONObject()
            for ((key, expiresAt) in globalSentCache) {
                json.put(key, expiresAt)
            }
            context.applicationContext
                .getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
                .edit()
                .putString(PREFS_KEY, json.toString())
                .apply()
        } catch (_: Exception) {
        }
    }

    private fun cleanOldCache(now: Long) {
        var changed = false
        val iterator = globalSentCache.entries.iterator()
        while (iterator.hasNext()) {
            val entry = iterator.next()
            if (now >= entry.value) {
                iterator.remove()
                changed = true
            }
        }
        if (globalSentCache.size > MAX_ENTRIES) {
            val kept = globalSentCache.entries.sortedByDescending { it.value }.take(MAX_ENTRIES)
            globalSentCache.clear()
            for ((key, expiresAt) in kept) globalSentCache[key] = expiresAt
            changed = true
        }
        if (changed) {
            // Persisted lazily on the next new message; clearing memory is enough to stop duplicates.
        }
    }

    private fun sha256(value: String): String {
        val digest = MessageDigest.getInstance("SHA-256").digest(value.toByteArray(Charsets.UTF_8))
        return digest.joinToString("") { "%02x".format(it.toInt() and 0xFF) }
    }
}
