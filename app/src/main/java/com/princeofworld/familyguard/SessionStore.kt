package com.princeofworld.familyguard

import android.content.Context
import android.util.Base64
import org.json.JSONObject
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties

/**
 * Stores the access/refresh session as one AES-GCM encrypted payload.
 * The AES key is generated and retained by Android Keystore; raw tokens are
 * never written to ordinary SharedPreferences.
 */
data class StoredSession(
    val idToken: String,
    val refreshToken: String,
    val uid: String,
    val expiresAtMillis: Long
)

object SessionStore {
    private const val PREFS = "princecircle_secure_session"
    private const val PAYLOAD = "encrypted_payload"
    private const val KEY_ALIAS = "princecircle.session.aes.v1"
    private const val LEGACY_PREFS = "familyguard_family"
    private val lock = Any()

    fun read(context: Context): StoredSession? = synchronized(lock) {
        val app = context.applicationContext
        val encrypted = app.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(PAYLOAD, null)
        if (!encrypted.isNullOrBlank()) {
            return@synchronized try {
                decode(decrypt(encrypted))
            } catch (_: Exception) {
                clearLocked(app)
                null
            }
        }

        // One-time migration from the previous plaintext session keys.
        val legacy = app.getSharedPreferences(LEGACY_PREFS, Context.MODE_PRIVATE)
        val id = legacy.getString("idToken", null)
        val refresh = legacy.getString("refreshToken", null)
        val uid = legacy.getString("uid", null)
        val expiry = legacy.getLong("tokenExpiry", 0L)
        if (id.isNullOrBlank() || refresh.isNullOrBlank() || uid.isNullOrBlank()) {
            removeLegacy(legacy)
            return@synchronized null
        }
        val session = StoredSession(id, refresh, uid, expiry)
        persist(app, session)
        check(removeLegacy(legacy)) { "Could not complete secure session migration." }
        session
    }

    fun save(context: Context, session: StoredSession) = synchronized(lock) {
        require(session.idToken.isNotBlank()) { "Missing access token." }
        require(session.refreshToken.isNotBlank()) { "Missing refresh token." }
        require(session.uid.isNotBlank()) { "Missing account ID." }
        persist(context.applicationContext, session)
        check(removeLegacy(context.applicationContext.getSharedPreferences(LEGACY_PREFS, Context.MODE_PRIVATE))) {
            "Could not remove the legacy plaintext session."
        }
    }

    fun clear(context: Context) = synchronized(lock) {
        clearLocked(context.applicationContext)
    }

    private fun persist(context: Context, session: StoredSession) {
        val json = JSONObject()
            .put("idToken", session.idToken)
            .put("refreshToken", session.refreshToken)
            .put("uid", session.uid)
            .put("expiresAtMillis", session.expiresAtMillis)
        val encrypted = encrypt(json.toString())
        check(context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            .edit().putString(PAYLOAD, encrypted).commit()) {
            "Could not persist the secure sign-in session."
        }
    }

    private fun decode(plain: String): StoredSession {
        val json = JSONObject(plain)
        return StoredSession(
            idToken = json.getString("idToken"),
            refreshToken = json.getString("refreshToken"),
            uid = json.getString("uid"),
            expiresAtMillis = json.optLong("expiresAtMillis", 0L)
        )
    }

    private fun encrypt(plain: String): String {
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.ENCRYPT_MODE, secretKey())
        val encrypted = cipher.doFinal(plain.toByteArray(Charsets.UTF_8))
        val iv = cipher.iv
        return Base64.encodeToString(iv + encrypted, Base64.NO_WRAP)
    }

    private fun decrypt(encoded: String): String {
        val bytes = Base64.decode(encoded, Base64.NO_WRAP)
        require(bytes.size > 12) { "Invalid encrypted session." }
        val iv = bytes.copyOfRange(0, 12)
        val encrypted = bytes.copyOfRange(12, bytes.size)
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.DECRYPT_MODE, secretKey(), GCMParameterSpec(128, iv))
        return String(cipher.doFinal(encrypted), Charsets.UTF_8)
    }

    private fun secretKey(): SecretKey {
        val keyStore = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        (keyStore.getKey(KEY_ALIAS, null) as? SecretKey)?.let { return it }
        val generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore")
        generator.init(
            KeyGenParameterSpec.Builder(
                KEY_ALIAS,
                KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT
            )
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setKeySize(256)
                .setRandomizedEncryptionRequired(true)
                .build()
        )
        return generator.generateKey()
    }

    private fun removeLegacy(prefs: android.content.SharedPreferences): Boolean =
        prefs.edit()
            .remove("idToken")
            .remove("refreshToken")
            .remove("uid")
            .remove("tokenExpiry")
            .commit()

    private fun clearLocked(context: Context) {
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().remove(PAYLOAD).commit()
        removeLegacy(context.getSharedPreferences(LEGACY_PREFS, Context.MODE_PRIVATE))
    }
}
