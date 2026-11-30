package com.princeofworld.familyguard

object PermissionSetupState {
    fun coreSetupComplete(locationGranted: Boolean, notificationsGranted: Boolean): Boolean =
        locationGranted && notificationsGranted

    fun callsAndContactsGranted(results: Map<String, Boolean>): Boolean =
        results["android.permission.READ_CALL_LOG"] == true &&
            results["android.permission.READ_CONTACTS"] == true

    fun optionalSyncAllowed(consentAccepted: Boolean, requiredPermissionsGranted: Boolean): Boolean =
        consentAccepted && requiredPermissionsGranted

    fun status(granted: Boolean): String = if (granted) "Granted" else "Not granted"
}
