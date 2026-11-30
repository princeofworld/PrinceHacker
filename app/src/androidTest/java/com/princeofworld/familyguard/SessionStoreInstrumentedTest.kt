package com.princeofworld.familyguard

import android.content.Context
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Test
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class SessionStoreInstrumentedTest {
    private val context: Context
        get() = ApplicationProvider.getApplicationContext()

    @Test fun encryptedSessionSurvivesFreshStoreReadAndClearsOnLogout() {
        SessionStore.clear(context)
        val session = StoredSession(
            idToken = "access-token-test-value",
            refreshToken = "refresh-token-test-value",
            uid = "test-user-123",
            expiresAtMillis = System.currentTimeMillis() + 60_000L
        )

        SessionStore.save(context, session)

        // A fresh read (as after Activity recreation/app relaunch) restores the session.
        assertEquals(session, SessionStore.read(context))
        val raw = context.getSharedPreferences("princecircle_secure_session", Context.MODE_PRIVATE)
            .getString("encrypted_payload", "").orEmpty()
        assertFalse(raw.contains(session.idToken))
        assertFalse(raw.contains(session.refreshToken))

        SessionStore.clear(context)
        assertNull(SessionStore.read(context))
    }

    @Test fun migratesLegacyPlaintextTokensAndRemovesThem() {
        SessionStore.clear(context)
        context.getSharedPreferences("familyguard_family", Context.MODE_PRIVATE).edit()
            .putString("idToken", "legacy-access")
            .putString("refreshToken", "legacy-refresh")
            .putString("uid", "legacy-user")
            .putLong("tokenExpiry", 123456789L)
            .commit()

        val restored = SessionStore.read(context)
        assertEquals("legacy-user", restored?.uid)
        val legacy = context.getSharedPreferences("familyguard_family", Context.MODE_PRIVATE)
        assertNull(legacy.getString("idToken", null))
        assertNull(legacy.getString("refreshToken", null))
        assertNull(legacy.getString("uid", null))
        assertEquals("legacy-access", SessionStore.read(context)?.idToken)
    }
}
