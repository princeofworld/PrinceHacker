package com.princeofworld.familyguard

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class PermissionSetupStateTest {
    @Test fun coreSetupRequiresBothLocationAndNotifications() {
        assertFalse(PermissionSetupState.coreSetupComplete(false, false))
        assertFalse(PermissionSetupState.coreSetupComplete(true, false))
        assertFalse(PermissionSetupState.coreSetupComplete(false, true))
        assertTrue(PermissionSetupState.coreSetupComplete(true, true))
    }

    @Test fun callsAndContactsRequiresBothAndroidGrants() {
        assertFalse(PermissionSetupState.callsAndContactsGranted(emptyMap()))
        assertFalse(PermissionSetupState.callsAndContactsGranted(mapOf("android.permission.READ_CALL_LOG" to true)))
        assertFalse(PermissionSetupState.callsAndContactsGranted(mapOf("android.permission.READ_CONTACTS" to true)))
        assertTrue(PermissionSetupState.callsAndContactsGranted(mapOf(
            "android.permission.READ_CALL_LOG" to true,
            "android.permission.READ_CONTACTS" to true
        )))
    }

    @Test fun deniedPermissionDoesNotEnableOptionalSyncWithoutConsent() {
        assertFalse(PermissionSetupState.optionalSyncAllowed(false, true))
        assertFalse(PermissionSetupState.optionalSyncAllowed(true, false))
        assertTrue(PermissionSetupState.optionalSyncAllowed(true, true))
    }
}
