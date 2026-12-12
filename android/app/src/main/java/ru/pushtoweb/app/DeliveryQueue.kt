package ru.pushtoweb.app

import android.content.ContentValues
import android.content.Context
import android.database.sqlite.SQLiteDatabase
import android.database.sqlite.SQLiteOpenHelper

data class QueueItem(
    val id: Long,
    val payloadJson: String,
    val imagePath: String?,
    val attempts: Int
)

object DeliveryQueue {
    private const val DB_NAME = "pushtoweb_queue.db"
    private const val DB_VERSION = 1
    private const val TABLE = "delivery_queue"

    private class Helper(context: Context) : SQLiteOpenHelper(context.applicationContext, DB_NAME, null, DB_VERSION) {
        override fun onCreate(db: SQLiteDatabase) {
            db.execSQL(
                """
                CREATE TABLE $TABLE (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    payload TEXT NOT NULL,
                    image_path TEXT,
                    attempts INTEGER NOT NULL DEFAULT 0,
                    next_attempt_at INTEGER NOT NULL DEFAULT 0,
                    created_at INTEGER NOT NULL
                )
                """.trimIndent()
            )
            db.execSQL("CREATE INDEX idx_queue_next ON $TABLE(next_attempt_at)")
        }

        override fun onUpgrade(db: SQLiteDatabase, oldVersion: Int, newVersion: Int) {
            db.execSQL("DROP TABLE IF EXISTS $TABLE")
            onCreate(db)
        }
    }

    private fun helper(context: Context) = Helper(context.applicationContext)

    fun enqueue(context: Context, payloadJson: String, imagePath: String? = null): Long {
        val db = helper(context).writableDatabase
        val values = ContentValues().apply {
            put("payload", payloadJson)
            put("image_path", imagePath)
            put("attempts", 0)
            put("next_attempt_at", 0)
            put("created_at", System.currentTimeMillis())
        }
        return db.insert(TABLE, null, values)
    }

    fun pending(context: Context, limit: Int = 20): List<QueueItem> {
        val db = helper(context).readableDatabase
        val now = System.currentTimeMillis()
        val result = mutableListOf<QueueItem>()
        db.query(
            TABLE,
            arrayOf("id", "payload", "image_path", "attempts"),
            "next_attempt_at <= ?",
            arrayOf(now.toString()),
            null,
            null,
            "id ASC",
            limit.toString()
        ).use { cursor ->
            while (cursor.moveToNext()) {
                result.add(
                    QueueItem(
                        id = cursor.getLong(0),
                        payloadJson = cursor.getString(1),
                        imagePath = if (cursor.isNull(2)) null else cursor.getString(2),
                        attempts = cursor.getInt(3)
                    )
                )
            }
        }
        return result
    }

    fun markDone(context: Context, id: Long, imagePath: String? = null) {
        val db = helper(context).writableDatabase
        db.delete(TABLE, "id = ?", arrayOf(id.toString()))
        if (!imagePath.isNullOrBlank()) {
            try {
                java.io.File(imagePath).delete()
            } catch (ignored: Exception) {
            }
        }
    }

    fun markAttempt(context: Context, id: Long, attempts: Int, retryAfterMs: Long? = null) {
        val delay = retryAfterMs ?: minOf(15 * 60 * 1000L, 15_000L * (1L shl minOf(attempts, 6)))
        val values = ContentValues().apply {
            put("attempts", attempts + 1)
            put("next_attempt_at", System.currentTimeMillis() + delay)
        }
        helper(context).writableDatabase.update(TABLE, values, "id = ?", arrayOf(id.toString()))
    }

    fun pendingCount(context: Context): Int {
        val db = helper(context).readableDatabase
        db.rawQuery("SELECT COUNT(*) FROM $TABLE", null).use { cursor ->
            return if (cursor.moveToFirst()) cursor.getInt(0) else 0
        }
    }

    fun clear(context: Context) {
        helper(context).writableDatabase.delete(TABLE, null, null)
    }
}
