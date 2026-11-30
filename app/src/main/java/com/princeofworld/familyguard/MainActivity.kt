package com.princeofworld.familyguard

import android.Manifest
import android.app.AppOpsManager
import android.app.usage.UsageStatsManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.location.Location
import android.location.LocationManager
import android.media.projection.MediaProjectionManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import androidx.work.WorkManager
import androidx.core.content.ContextCompat
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.Image
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.Divider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalDrawerSheet
import androidx.compose.material3.ModalNavigationDrawer
import androidx.compose.material3.rememberDrawerState
import androidx.compose.material3.DrawerValue
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.runtime.rememberCoroutineScope
import kotlinx.coroutines.launch
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.unit.dp
import java.text.DateFormat
import java.util.Date
import java.net.URL
import java.util.concurrent.Executors
import org.json.JSONObject

class MainActivity : ComponentActivity() {
    private var signedIn by mutableStateOf(false)
    private var loginMessage by mutableStateOf("")
    private var locationText by mutableStateOf("Location permission has not been requested.")
    private var consentAccepted by mutableStateOf(false)
    private var permissionSetupVisible by mutableStateOf(false)
    private var usageText by mutableStateOf("Usage report is available to Premium subscribers after enabling Usage Access.")
    private var premium by mutableStateOf(false)
    private var billingReady by mutableStateOf(false)
    private var billingMessage by mutableStateOf("Sign in to check your PrinceCircle plan.")
    private var premiumPriceLabel by mutableStateOf("₹1,999 / month")
    private val verificationExecutor = Executors.newSingleThreadExecutor()
    private val commandPollHandler = Handler(Looper.getMainLooper())
    private val commandPollRunnable = object : Runnable {
        override fun run() {
            if (!signedIn) return
            pollRemoteCommands()
            if (signedIn) commandPollHandler.postDelayed(this, 15_000L)
        }
    }
    private var notice by mutableStateOf<String?>(null)
    private var pendingDisclosure by mutableStateOf<String?>(null)
    private var pendingMediaShare by mutableStateOf<String?>(null)
    private var permissionStatusText by mutableStateOf("Checking permissions…")
    private var usageAccessGranted by mutableStateOf(false)
    private var permissionSetupComplete by mutableStateOf(false)
    private var showDeleteDataDialog by mutableStateOf(false)
    private var familyStatus by mutableStateOf("Sign in to PrinceCircle to create or join a family.")
    private var familyId by mutableStateOf("")
    private var inviteCode by mutableStateOf("")
    private var familyLocationsText by mutableStateOf("No family locations loaded.")
    private var familyConsentEnabled by mutableStateOf(false)
    private var locationSharingActive by mutableStateOf(false)
    private var installedAppsSync by mutableStateOf(false)
    private var callsContactsSync by mutableStateOf(false)
    private var profileName by mutableStateOf("")
    private var profilePhone by mutableStateOf("")
    private var profileMessage by mutableStateOf("Loading profile…")
    private var remoteConsentStatus by mutableStateOf("Server consent has not been refreshed yet.")
    private var remoteLockRequestId by mutableStateOf<String?>(null)
    private var remoteLockMessage by mutableStateOf("A family member requested a temporary in-app lock.")
    private var inAppLocked by mutableStateOf(false)

    private val locationPermissionLauncher = registerForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) { grants ->
        if (grants[Manifest.permission.ACCESS_FINE_LOCATION] == true ||
            grants[Manifest.permission.ACCESS_COARSE_LOCATION] == true
        ) readCurrentLocation()
        else locationText = "Location permission was not granted. Location remains off."
        pendingDisclosure = null
        updatePermissionStatus()
    }

    private val notificationsPermissionLauncher = registerForActivityResult(ActivityResultContracts.RequestPermission()) {
        updatePermissionStatus()
        pendingDisclosure = null
        notice = if (it) "Notifications permission granted." else "Notifications denied; features needing notices remain limited."
    }

    private val usageSettingsLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) {
        refreshUsageReport()
        updatePermissionStatus()
        pendingDisclosure = null
        if (installedAppsSync && hasUsageAccess()) DeviceSummarySyncScheduler.schedule(this)
        else if (installedAppsSync && !hasUsageAccess()) updateInstalledAppsSync(false)
    }

    private val onboardingCameraPermissionLauncher = registerForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        updatePermissionStatus()
        notice = if (granted) "Camera permission granted. Camera remains OFF until you start a sharing session."
            else "Camera permission denied. Camera sharing remains OFF."
    }

    private val screenCaptureLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { result ->
        val data = result.data
        if (result.resultCode == RESULT_OK && data != null) {
            LiveSharingService.startScreen(this, result.resultCode, data)
            notice = "Screen sharing started. A persistent notification provides the Stop control."
        } else {
            notice = "Screen sharing was cancelled. Nothing was captured."
        }
    }

    private val cameraPermissionLauncher = registerForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { granted ->
        if (granted) {
            LiveSharingService.startCamera(this)
            notice = "Camera sharing started. A persistent notification provides the Stop control."
        } else {
            notice = "Camera permission was not granted. Camera sharing remains off."
        }
    }

    private val photoPickerLauncher = registerForActivityResult(
        ActivityResultContracts.PickVisualMedia()
    ) { uri ->
        if (uri != null) verificationExecutor.execute {
            try {
                FamilyGuardApi.uploadPhoto(this, uri)
                runOnUiThread { notice = "Selected photo uploaded to your private PrinceCircle gallery." }
            } catch (error: Exception) {
                runOnUiThread { notice = "Photo upload failed: ${error.message}" }
            }
        }
    }

    private val callsSummaryPermissionLauncher = registerForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) { grants ->
        val allowed = PermissionSetupState.callsAndContactsGranted(grants)
        if (allowed && callsContactsSync) DeviceSummarySyncScheduler.schedule(this)
        else if (callsContactsSync) {
            callsContactsSync = false
            getSharedPreferences(DeviceSummarySyncWorker.PREFS, Context.MODE_PRIVATE).edit()
                .putBoolean(DeviceSummarySyncWorker.KEY_CALLS, false).apply()
            DeviceSummarySyncScheduler.schedule(this)
            notice = "Both Call Log and Contacts permissions are required. Sync remains OFF."
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        consentAccepted = getSharedPreferences("familyguard_privacy", Context.MODE_PRIVATE)
            .getBoolean("parental_disclosure_accepted_v1", false)
        familyId = getSharedPreferences("familyguard_family", Context.MODE_PRIVATE).getString("familyId", "") ?: ""
        familyConsentEnabled = getSharedPreferences("familyguard_family", Context.MODE_PRIVATE).getBoolean("locationConsent", false)
        val summaryPrefs = getSharedPreferences(DeviceSummarySyncWorker.PREFS, Context.MODE_PRIVATE)
        installedAppsSync = summaryPrefs.getBoolean(DeviceSummarySyncWorker.KEY_APPS, false)
        callsContactsSync = summaryPrefs.getBoolean(DeviceSummarySyncWorker.KEY_CALLS, false)
        signedIn = SessionStore.read(this) != null
        permissionSetupVisible = signedIn && !getSharedPreferences("familyguard_permissions", Context.MODE_PRIVATE)
            .getBoolean("one_time_setup_completed_v1", false)
        if (signedIn) {
            refreshSubscriptionStatus()
            verificationExecutor.execute {
                try {
                    syncRemoteDeviceConsentNow()
                    refreshProfile()
                } catch (_: Exception) { }
            }
        }
        setContent {
            MaterialTheme(colorScheme = darkColorScheme()) {

                if (inAppLocked) {
                    Surface(modifier = Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.background) {
                        Column(modifier = Modifier.fillMaxSize().padding(24.dp), verticalArrangement = Arrangement.Center) {
                            Text("PrinceCircle temporarily locked", style = MaterialTheme.typography.headlineMedium)
                            Spacer(Modifier.height(12.dp))
                            Text("This pause applies only inside PrinceCircle. Android and other apps are unaffected.")
                            Spacer(Modifier.height(20.dp))
                            Button(onClick = { inAppLocked = false }, modifier = Modifier.fillMaxWidth()) { Text("UNLOCK APP") }
                        }
                    }
                } else if (!signedIn) {
                    LoginScreen(
                        message = loginMessage,
                        onLogin = { email, password -> authenticateFamily(email, password) },
                        onOpenWebsite = { openWebPage("https://princehacker.onrender.com/") }
                    )
                } else if (permissionSetupVisible || !consentAccepted) {
                    PermissionSetupScreen(
                        consentAccepted = consentAccepted,
                        permissionStatusText = permissionStatusText,
                        permissionSetupComplete = permissionSetupComplete,
                        installedAppsSync = installedAppsSync,
                        callsContactsSync = callsContactsSync,
                        onInstalledAppsSyncChanged = { updateInstalledAppsSync(it) },
                        onCallsContactsSyncChanged = { updateCallsContactsSync(it) },
                        onAcceptAndContinue = {
                            getSharedPreferences("familyguard_privacy", Context.MODE_PRIVATE)
                                .edit().putBoolean("parental_disclosure_accepted_v1", true).apply()
                            consentAccepted = true
                            refreshUsageReport()
                            beginPermissionSetup()
                        },
                        onContinueSetup = { beginPermissionSetup() },
                        onOpenUsageAccess = { openUsageAccessSettings() },
                        onRequestLocation = { pendingDisclosure = "location" },
                        onRequestNotifications = { pendingDisclosure = "notifications" },
                        onRequestCamera = { pendingDisclosure = "camera" },
                        onPickPhoto = { photoPickerLauncher.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)) },
                        onExplainScreenSharing = { notice = "Screen sharing has no permanent permission. Android displays a separate capture confirmation every time you start a session; nothing is shared before you approve it." },
                        onFinish = {
                            getSharedPreferences("familyguard_permissions", Context.MODE_PRIVATE)
                                .edit().putBoolean("one_time_setup_completed_v1", true).apply()
                            permissionSetupVisible = false
                        },
                        onDecline = { finish() }
                    )
                } else GoldenPrinceDashboard(
                    premium = premium,
                    billingMessage = billingMessage,
                    usageText = usageText,
                    permissionStatusText = permissionStatusText,
                    usageAccessGranted = usageAccessGranted,
                    permissionSetupComplete = permissionSetupComplete,
                    familyConsentEnabled = familyConsentEnabled,
                    onSetupPermissions = { permissionSetupVisible = true; beginPermissionSetup() },
                    onUsage = { openUsageAccessSettings() },
                    onOpenWebsite = { openWebPage("https://princehacker.onrender.com/") },
                    onLogout = { logout() },
                    onPrivacy = { openWebPage("https://raw.githubusercontent.com/princeofworld/PrinceHacker/main/PRIVACY_POLICY.md") },
                    onTerms = { openWebPage("https://raw.githubusercontent.com/princeofworld/PrinceHacker/main/TERMS_OF_SERVICE.md") },
                    onDeleteAccount = { showDeleteDataDialog = true },
                    familyStatus = familyStatus,
                    locationSharingActive = locationSharingActive,
                    onStartSharing = { startFamilyLocationSharing() },
                    onStopSharing = { stopFamilyLocationSharing() },
                    installedAppsSync = installedAppsSync,
                    callsContactsSync = callsContactsSync,
                    onInstalledAppsSyncChanged = { updateInstalledAppsSync(it) },
                    onCallsContactsSyncChanged = { updateCallsContactsSync(it) },
                    profileName = profileName,
                    profilePhone = profilePhone,
                    profileMessage = profileMessage,
                    remoteConsentStatus = remoteConsentStatus,
                    onRefreshConsent = { refreshDeviceConsent(manual = true) },
                    onSaveProfile = { name, phone -> saveProfile(name, phone) },
                    onPickPhoto = { photoPickerLauncher.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)) },
                    onStartScreenShare = { requestScreenShare() },
                    onStartCameraShare = { requestCameraShare() },
                    onStopMediaShare = { LiveSharingService.stop(this) }
                )

                remoteLockRequestId?.let {
                    AlertDialog(
                        onDismissRequest = { acknowledgeLockRequest(false) },
                        title = { Text("Temporary in-app lock request") },
                        text = { Text("$remoteLockMessage\n\nThis affects only the PrinceCircle app. You can decline; accepting does not lock Android or other apps.") },
                        confirmButton = { TextButton(onClick = { acknowledgeLockRequest(true) }) { Text("Accept for this app") } },
                        dismissButton = { TextButton(onClick = { acknowledgeLockRequest(false) }) { Text("Decline") } }
                    )
                }
                if (inAppLocked) {
                    AlertDialog(
                        onDismissRequest = { },
                        title = { Text("PrinceCircle temporarily locked") },
                        text = { Text("This is an app-only pause. Android remains fully available, and you can unlock this app now.") },
                        confirmButton = { TextButton(onClick = { inAppLocked = false }) { Text("Unlock app") } }
                    )
                }

                pendingMediaShare?.let { mode ->
                    val screen = mode == "screen"
                    AlertDialog(
                        onDismissRequest = { pendingMediaShare = null },
                        title = { Text(if (screen) "Share your screen now?" else "Share your camera now?") },
                        text = { Text(
                            if (screen) "If you continue, PrinceCircle will transmit the screen you choose to share to the signed-in account's dashboard. Android will show its own screen-capture confirmation, and a persistent notification with a Stop control will remain visible. Do not share passwords, private chats, or other sensitive content. Sharing starts only after both confirmations and stops when you tap Stop."
                            else "If you continue, PrinceCircle will transmit live camera video to the signed-in account's dashboard. Camera permission is required, a persistent notification with a Stop control will remain visible, and you can stop at any time. The camera is not started until you confirm here and grant Android permission."
                        ) },
                        confirmButton = {
                            TextButton(onClick = {
                                pendingMediaShare = null
                                if (screen) launchScreenSharePermission() else launchCameraSharePermission()
                            }) { Text("I agree — continue") }
                        },
                        dismissButton = { TextButton(onClick = { pendingMediaShare = null }) { Text("Cancel") } }
                    )
                }
                pendingDisclosure?.let { step ->
                    val disclosure = when (step) {
                        "location" -> "LOCATION SHARING DISCLOSURE: If you agree and grant Android foreground location permission, PrinceCircle collects your device's latitude/longitude, accuracy, capture time and optional battery percentage. When you separately opt in and start sharing, these details are sent over HTTPS to members of the family you joined. A persistent notification remains visible. Each session ends automatically after 10 minutes; sharing and consent are then switched off, and you must press Start again for another session. You can stop earlier or revoke permission at any time. PrinceCircle does not request background location permission."
                        "notifications" -> "PrinceCircle requests permission for visible safety and account notices. You can deny this and continue using features that do not require notifications."
                        "usage_restricted" -> "Android blocks Usage Access for some sideloaded apps until the device user allows restricted settings. PrinceCircle cannot switch this on. On the next screen, open the three-dot menu and choose Allow restricted settings. Android may ask you to confirm your device lock. Return to PrinceCircle and tap One-Click Permission Setup again; then enable PrinceCircle in Usage Access. If Android does not offer this option, do not bypass the device's security controls."
                        "camera" -> "CAMERA PERMISSION: This only grants camera access to PrinceCircle. It does not start the camera or transmit video. Camera sharing starts only after a separate action, a visible foreground notification, and a Stop control."
                        else -> "This optional Premium report reads app usage on this device. Android will open Usage Access settings so you can explicitly enable or decline it."
                    }
                    AlertDialog(
                        onDismissRequest = { pendingDisclosure = null },
                        title = { Text(if (step == "usage_restricted") "Android restricted settings" else "Before enabling $step") },
                        text = { Text(disclosure) },
                        confirmButton = {
                            TextButton(onClick = {
                                pendingDisclosure = null
                                when (step) {
                                    "location" -> locationPermissionLauncher.launch(arrayOf(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION))
                                    "notifications" -> if (Build.VERSION.SDK_INT >= 33) notificationsPermissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS) else notice = "Notifications are enabled by Android on this version."
                                    "camera" -> onboardingCameraPermissionLauncher.launch(Manifest.permission.CAMERA)
                                    "usage_restricted" -> {
                                        getSharedPreferences("familyguard_permissions", Context.MODE_PRIVATE)
                                            .edit().putBoolean("usage_restricted_help_shown", true).apply()
                                        try {
                                            startActivity(
                                                Intent(
                                                    Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                                                    Uri.parse("package:$packageName")
                                                )
                                            )
                                        } catch (_: Exception) {
                                            notice = "Could not open App Info. Open Android Settings > Apps > PrinceCircle manually, then review the three-dot menu."
                                        }
                                    }
                                    "usage" -> if (premium) usageSettingsLauncher.launch(Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS))
                                    "summary_usage" -> usageSettingsLauncher.launch(Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS))
                                }
                            }) { Text("Agree and continue") }
                        },
                        dismissButton = { TextButton(onClick = { pendingDisclosure = null }) { Text("Not now") } }
                    )
                }
                if (showDeleteDataDialog) {
                    AlertDialog(
                        onDismissRequest = { showDeleteDataDialog = false },
                        title = { Text("Delete PrinceCircle account?") },
                        text = { Text("This permanently deletes your account, device registrations, payment-review records and family membership. Any family you own will be transferred to a remaining member or deleted if empty. This cannot be undone. Direct UPI payments do not create recurring mandates.") },
                        confirmButton = {
                            TextButton(onClick = {
                                showDeleteDataDialog = false
                                notice = "Deleting your account and associated data…"
                                verificationExecutor.execute {
                                    try {
                                        LiveSharingService.stop(this)
                                        stopService(Intent(this, FamilyLocationService::class.java))
                                        FamilyGuardApi.deleteAccount(this)
                                        FamilyGuardApi.clearSession(this)
                                        getSharedPreferences("familyguard_family", Context.MODE_PRIVATE).edit().clear().apply()
                                        getSharedPreferences("familyguard_privacy", Context.MODE_PRIVATE).edit().clear().apply()
                                        getSharedPreferences("familyguard_permissions", Context.MODE_PRIVATE).edit().clear().apply()
                                        runOnUiThread {
                                            signedIn = false
                                            premium = false
                                            consentAccepted = false
                                            familyConsentEnabled = false
                                            showDeleteDataDialog = false
                                            notice = "Your PrinceCircle account and associated server data were deleted."
                                        }
                                    } catch (e: Exception) {
                                        runOnUiThread { notice = e.message ?: "Account deletion failed. Please try again." }
                                    }
                                }
                            }) { Text("Delete account and data") }
                        },
                        dismissButton = { TextButton(onClick = { showDeleteDataDialog = false }) { Text("Cancel") } }
                    )
                }
                notice?.let { message ->
                    AlertDialog(
                        onDismissRequest = { notice = null },
                        title = { Text("PrinceCircle") },
                        text = { Text(message) },
                        confirmButton = { TextButton(onClick = { notice = null }) { Text("OK") } }
                    )
                }
            }
        }
    }


    /**
     * Remote commands are fetched only while the app is open/resumed. Alert and ring
     * commands create ordinary user-visible notifications. A lock command can only
     * show a local confirmation; accepting it activates a dismissible in-app screen.
     */
    private fun startRemoteCommandPolling() {
        commandPollHandler.removeCallbacks(commandPollRunnable)
        if (signedIn) {
            pollRemoteCommands()
            commandPollHandler.postDelayed(commandPollRunnable, 15_000L)
        }
    }

    private fun pollRemoteCommands() {
        if (!signedIn) return
        verificationExecutor.execute {
            try {
                FamilyGuardApi.registerThisDevice(this)
                val deviceId = getSharedPreferences("familyguard_family", Context.MODE_PRIVATE)
                    .getString("deviceId", null) ?: return@execute
                val result = FamilyGuardApi.get(this, "/api/devices/$deviceId/commands")
                val commands = result.optJSONArray("commands") ?: return@execute
                for (i in 0 until commands.length()) {
                    val command = commands.optJSONObject(i) ?: continue
                    val commandId = command.optString("commandId")
                    val kind = command.optString("kind")
                    val payload = command.optJSONObject("payload") ?: JSONObject()
                    val message = payload.optString("message", "PrinceCircle alert").take(180)
                    when (kind) {
                        "alert", "ring" -> {
                            if (showRemoteSafetyNotification(commandId, kind, message)) {
                                FamilyGuardApi.post(this, "/api/devices/$deviceId/commands/$commandId/ack",
                                    JSONObject().put("status", "completed"))
                            }
                        }
                        "in_app_lock_request" -> runOnUiThread {
                            if (remoteLockRequestId == null && !inAppLocked) {
                                remoteLockRequestId = commandId
                                remoteLockMessage = message
                            }
                        }
                    }
                }
            } catch (error: Exception) {
                requireLoginAfterAuthFailure(error)
            }
        }
    }

    private fun showRemoteSafetyNotification(commandId: String, kind: String, message: String): Boolean {
        val manager = getSystemService(Context.NOTIFICATION_SERVICE) as android.app.NotificationManager
        val channelId = "princecircle_remote_safety"
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O &&
            manager.getNotificationChannel(channelId) == null) {
            manager.createNotificationChannel(android.app.NotificationChannel(
                channelId, "Family safety alerts", android.app.NotificationManager.IMPORTANCE_HIGH
            ))
        }
        val launch = Intent(this, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP
        }
        val pending = android.app.PendingIntent.getActivity(
            this, commandId.hashCode(), launch,
            android.app.PendingIntent.FLAG_UPDATE_CURRENT or android.app.PendingIntent.FLAG_IMMUTABLE
        )
        val title = if (kind == "ring") "PrinceCircle ring" else "PrinceCircle alert"
        if (Build.VERSION.SDK_INT >= 33 &&
            ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) return false
        val builder = android.app.Notification.Builder(this, channelId)
        val notification = builder.setSmallIcon(android.R.drawable.ic_dialog_info)
            .setContentTitle(title).setContentText(message).setStyle(
                android.app.Notification.BigTextStyle().bigText(message)
            ).setContentIntent(pending).setAutoCancel(true).build()
        manager.notify(commandId.hashCode(), notification)
        return true
    }

    private fun acknowledgeLockRequest(accepted: Boolean) {
        val commandId = remoteLockRequestId ?: return
        val deviceId = getSharedPreferences("familyguard_family", Context.MODE_PRIVATE)
            .getString("deviceId", null) ?: return
        remoteLockRequestId = null
        verificationExecutor.execute {
            try {
                FamilyGuardApi.post(this, "/api/devices/$deviceId/commands/$commandId/ack",
                    JSONObject().put("status", if (accepted) "accepted" else "declined"))
                if (accepted) runOnUiThread { inAppLocked = true }
            } catch (error: Exception) {
                runOnUiThread { notice = "Could not acknowledge lock request: ${error.message}" }
            }
        }
    }

    override fun onResume() {
        super.onResume()
        if (signedIn && consentAccepted) refreshUsageReport()
        if (signedIn) refreshSubscriptionStatus()
        if (signedIn) refreshFamilyContext()
        if (signedIn) refreshProfile()
        locationSharingActive = getSharedPreferences("familyguard_family", Context.MODE_PRIVATE)
            .getString("locationSessionStatus", "stopped") == "active"
        if (signedIn) refreshDeviceConsent()
        startRemoteCommandPolling()
        updatePermissionStatus()
    }

    override fun onPause() {
        commandPollHandler.removeCallbacks(commandPollRunnable)
        super.onPause()
    }

    override fun onDestroy() {
        commandPollHandler.removeCallbacks(commandPollRunnable)
        verificationExecutor.shutdownNow()
        super.onDestroy()
    }

    private fun requireLoginAfterAuthFailure(error: Exception) {
        if (!FamilyGuardApi.isSessionInvalid(error)) return
        FamilyGuardApi.clearSession(this)
        commandPollHandler.removeCallbacks(commandPollRunnable)
        runOnUiThread {
            signedIn = false
            premium = false
            billingReady = false
            loginMessage = "Your session expired. Sign in again with your email and password."
            profileMessage = "Please sign in again to manage your profile."
            remoteConsentStatus = "Sign in again to verify server consent."
            locationSharingActive = false
        }
        DeviceSummarySyncScheduler.cancel(this)
        LiveSharingService.stop(this)
        stopService(Intent(this, FamilyLocationService::class.java))
    }

    private fun runFamilyTask(action: () -> String) {
        verificationExecutor.execute {
            try {
                val message = action()
                runOnUiThread { familyStatus = message }
            } catch (e: Exception) {
                requireLoginAfterAuthFailure(e)
                runOnUiThread { familyStatus = e.message ?: "Family service request failed." }
            }
        }
    }

    private fun refreshDeviceConsent(manual: Boolean = false) {
        if (!signedIn) return
        verificationExecutor.execute { syncRemoteDeviceConsentNow(manual) }
    }

    // Must run on verificationExecutor: fetch authoritative server flags before any
    // local worker is scheduled. Missing/unreachable consent fails closed for sharing.
    private fun syncRemoteDeviceConsentNow(manual: Boolean = false) {
        try {
            FamilyGuardApi.registerThisDevice(this)
            val familyPrefs = getSharedPreferences("familyguard_family", Context.MODE_PRIVATE)
            val deviceId = familyPrefs.getString("deviceId", null)
                ?: throw IllegalStateException("Device registration is not ready.")
            val remote = FamilyGuardApi.getDeviceConsent(this, deviceId)
            val locationOn = remote.optBoolean("location", false)
            val batteryOn = remote.optBoolean("battery", false)
            val summariesOn = remote.optBoolean("summaries", false)
            val summaryPrefs = getSharedPreferences(DeviceSummarySyncWorker.PREFS, Context.MODE_PRIVATE)

            if (!summariesOn) {
                summaryPrefs.edit()
                    .putBoolean(DeviceSummarySyncWorker.KEY_APPS, false)
                    .putBoolean(DeviceSummarySyncWorker.KEY_CALLS, false)
                    .apply()
                DeviceSummarySyncScheduler.cancel(this)
            }
            if (!locationOn) {
                familyPrefs.edit()
                    .putBoolean("locationConsent", false)
                    .putString("locationSessionStatus", "stopped")
                    .apply()
                // Stop the foreground location service immediately when website consent is revoked.
                stopService(Intent(this, FamilyLocationService::class.java))
            }

            val appsNow = summariesOn && summaryPrefs.getBoolean(DeviceSummarySyncWorker.KEY_APPS, false)
            val callsNow = summariesOn && summaryPrefs.getBoolean(DeviceSummarySyncWorker.KEY_CALLS, false)
            runOnUiThread {
                installedAppsSync = appsNow
                callsContactsSync = callsNow
                locationSharingActive = locationOn &&
                    familyPrefs.getString("locationSessionStatus", "stopped") == "active"
                remoteConsentStatus = "Server consent — Location: " + (if (locationOn) "ON" else "OFF") +
                    " · Battery: " + (if (batteryOn) "ON" else "OFF") +
                    " · Device summaries: " + (if (summariesOn) "ON" else "OFF")
                if (summariesOn && (appsNow || callsNow)) {
                    if (manual) DeviceSummarySyncScheduler.syncNow(this)
                    else DeviceSummarySyncScheduler.schedule(this)
                }
                if (manual) notice = "Latest device consent refreshed from your PrinceCircle account."
            }
        } catch (e: Exception) {
            runOnUiThread {
                installedAppsSync = false
                callsContactsSync = false
                locationSharingActive = false
                remoteConsentStatus = "Could not refresh server consent. Background collection remains blocked until consent is verified."
                if (manual) notice = e.message ?: "Consent refresh failed. No new background sync was started."
            }
            // Fail closed if consent cannot be verified: cancel pending summary work and stop location.
            getSharedPreferences(DeviceSummarySyncWorker.PREFS, Context.MODE_PRIVATE).edit()
                .putBoolean(DeviceSummarySyncWorker.KEY_APPS, false)
                .putBoolean(DeviceSummarySyncWorker.KEY_CALLS, false)
                .apply()
            DeviceSummarySyncScheduler.cancel(this)
            getSharedPreferences("familyguard_family", Context.MODE_PRIVATE).edit()
                .putBoolean("locationConsent", false)
                .putString("locationSessionStatus", "stopped")
                .apply()
            stopService(Intent(this, FamilyLocationService::class.java))
        }
    }

    private fun refreshProfile() {
        verificationExecutor.execute {
            try {
                val profile = FamilyGuardApi.getProfile(this)
                runOnUiThread {
                    profileName = profile.optString("name", "")
                    profilePhone = profile.optString("phone", "")
                    profileMessage = "Profile loaded."
                }
            } catch (e: Exception) {
                requireLoginAfterAuthFailure(e)
                runOnUiThread { profileMessage = e.message ?: "Profile could not be loaded." }
            }
        }
    }

    private fun saveProfile(name: String, phone: String) {
        profileMessage = "Saving profile…"
        verificationExecutor.execute {
            try {
                val profile = FamilyGuardApi.updateProfile(this, name, phone)
                runOnUiThread {
                    profileName = profile.optString("name", "")
                    profilePhone = profile.optString("phone", "")
                    profileMessage = "Profile saved to your PrinceCircle account."
                }
            } catch (e: Exception) {
                requireLoginAfterAuthFailure(e)
                runOnUiThread { profileMessage = e.message ?: "Profile update failed." }
            }
        }
    }

    private fun authenticateFamily(email: String, password: String) {
        loginMessage = "Signing in…"
        verificationExecutor.execute {
            try {
                val result = FamilyGuardApi.authenticate(email.trim(), password)
                FamilyGuardApi.saveSession(this, result)
                runOnUiThread {
                    signedIn = true
                    permissionSetupVisible = !getSharedPreferences("familyguard_permissions", Context.MODE_PRIVATE)
                        .getBoolean("one_time_setup_completed_v1", false)
                    startRemoteCommandPolling()
                    loginMessage = "Signed in successfully."
                    refreshSubscriptionStatus()
                }
            } catch (e: Exception) {
                runOnUiThread { loginMessage = e.message ?: "Sign-in failed. Check your details and try again." }
            }
        }
    }

    private fun logout() {
        DeviceSummarySyncScheduler.cancel(this)
        commandPollHandler.removeCallbacks(commandPollRunnable)
        LiveSharingService.stop(this)
        stopService(Intent(this, FamilyLocationService::class.java))
        FamilyGuardApi.clearSession(this)
        commandPollHandler.removeCallbacks(commandPollRunnable)
        signedIn = false
        premium = false
        billingReady = false
        loginMessage = "You have been signed out."
    }

    private fun syncDeviceSummaryNow() {
        DeviceSummarySyncScheduler.syncNow(this)
        notice = "Sync requested. Only enabled categories and currently granted permissions will be uploaded."
    }

    private fun persistSummaryConsent() {
        val id = getSharedPreferences("familyguard_family", Context.MODE_PRIVATE).getString("deviceId", null) ?: return
        val enabled = installedAppsSync || callsContactsSync
        verificationExecutor.execute {
            try { FamilyGuardApi.updateDeviceConsent(this, id, summaries = enabled) }
            catch (e: Exception) { runOnUiThread { notice = e.message ?: "Server consent update failed; uploads remain blocked." } }
        }
    }

    private fun updateInstalledAppsSync(enabled: Boolean) {
        val prefs = getSharedPreferences(DeviceSummarySyncWorker.PREFS, Context.MODE_PRIVATE)
        if (!enabled) {
            installedAppsSync = false
            prefs.edit().putBoolean(DeviceSummarySyncWorker.KEY_APPS, false).apply()
            DeviceSummarySyncScheduler.cancel(this)
            persistSummaryConsent()
            if (callsContactsSync) DeviceSummarySyncScheduler.schedule(this) else clearDeviceSummary()
            notice = "Installed Apps & Screen Time Sync is OFF. Pending work cancelled."
            return
        }
        if (!consentAccepted) { notice = "Accept the privacy disclosure first."; return }
        val id = getSharedPreferences("familyguard_family", Context.MODE_PRIVATE).getString("deviceId", null) ?: return
        verificationExecutor.execute {
            try {
                FamilyGuardApi.updateDeviceConsent(this, id, summaries = true)
                runOnUiThread {
                    installedAppsSync = true
                    prefs.edit().putBoolean(DeviceSummarySyncWorker.KEY_APPS, true).apply()
                    DeviceSummarySyncScheduler.syncNow(this)
                    if (hasUsageAccess()) DeviceSummarySyncScheduler.schedule(this) else pendingDisclosure = "summary_usage"
                }
            } catch (e: Exception) { runOnUiThread { notice = e.message ?: "Consent update failed; sync remains OFF." } }
        }
    }

    private fun updateCallsContactsSync(enabled: Boolean) {
        val prefs = getSharedPreferences(DeviceSummarySyncWorker.PREFS, Context.MODE_PRIVATE)
        if (!enabled) {
            callsContactsSync = false
            prefs.edit().putBoolean(DeviceSummarySyncWorker.KEY_CALLS, false).apply()
            DeviceSummarySyncScheduler.cancel(this)
            persistSummaryConsent()
            if (installedAppsSync) DeviceSummarySyncScheduler.schedule(this) else clearDeviceSummary()
            notice = "Today's Calls & Contacts Summary Sync is OFF. Pending work cancelled."
            return
        }
        if (!consentAccepted) { notice = "Accept the privacy disclosure first."; return }
        val id = getSharedPreferences("familyguard_family", Context.MODE_PRIVATE).getString("deviceId", null) ?: return
        verificationExecutor.execute {
            try {
                FamilyGuardApi.updateDeviceConsent(this, id, summaries = true)
                runOnUiThread {
                    callsContactsSync = true
                    prefs.edit().putBoolean(DeviceSummarySyncWorker.KEY_CALLS, true).apply()
                    DeviceSummarySyncScheduler.syncNow(this)
                    if (hasCallAndContactsPermissions()) DeviceSummarySyncScheduler.schedule(this)
                    else callsSummaryPermissionLauncher.launch(arrayOf(Manifest.permission.READ_CALL_LOG, Manifest.permission.READ_CONTACTS))
                }
            } catch (e: Exception) { runOnUiThread { notice = e.message ?: "Consent update failed; sync remains OFF." } }
        }
    }

    private fun hasCallAndContactsPermissions(): Boolean =
        ContextCompat.checkSelfPermission(this, Manifest.permission.READ_CALL_LOG) == PackageManager.PERMISSION_GRANTED &&
            ContextCompat.checkSelfPermission(this, Manifest.permission.READ_CONTACTS) == PackageManager.PERMISSION_GRANTED

    private fun clearDeviceSummary() {
        val prefs = getSharedPreferences("familyguard_family", Context.MODE_PRIVATE)
        val id = prefs.getString("deviceId", null) ?: return
        verificationExecutor.execute {
            try {
                FamilyGuardApi.postDeviceSummary(this, id, JSONObject()
                    .put("installed_apps", org.json.JSONArray())
                    .put("screen_time_minutes", 0)
                    .put("today_calls_count", 0)
                    .put("today_calls_duration_sec", 0)
                    .put("contacts_count", 0))
            } catch (_: Exception) {
                // Local consent remains OFF even if a network reset must be retried later.
            }
        }
    }

    private fun createFamily(name: String) {
        runFamilyTask {
            val result = FamilyGuardApi.post(this, "/family/create", JSONObject().put("displayName", name))
            familyId = result.getString("familyId")
            inviteCode = result.getString("inviteCode")
            familyConsentEnabled = false
            getSharedPreferences("familyguard_family", MODE_PRIVATE).edit().putString("familyId", familyId).putBoolean("locationConsent", false).apply()
            "Family created. Invite code " + inviteCode + " (valid for 15 minutes)."
        }
    }

    private fun joinFamily(code: String) {
        runFamilyTask {
            val result = FamilyGuardApi.post(this, "/family/join", JSONObject().put("inviteCode", code))
            familyId = result.getString("familyId")
            familyConsentEnabled = false
            getSharedPreferences("familyguard_family", MODE_PRIVATE).edit().putString("familyId", familyId).putBoolean("locationConsent", false).apply()
            "Joined family " + result.optString("familyName", "")
        }
    }

    private fun setFamilyConsent(enabled: Boolean) {
        if (!enabled) stopService(Intent(this, FamilyLocationService::class.java))
        runFamilyTask {
            val id = familyId.ifBlank { getSharedPreferences("familyguard_family", MODE_PRIVATE).getString("familyId", "") ?: "" }
            require(id.isNotBlank()) { "Create or join a family first." }
            FamilyGuardApi.post(this, "/family/consent", JSONObject().put("familyId", id).put("shareLocation", enabled))
            familyConsentEnabled = enabled
            getSharedPreferences("familyguard_family", MODE_PRIVATE).edit().putBoolean("locationConsent", enabled).apply()
            if (!enabled) stopService(Intent(this, FamilyLocationService::class.java))
            if (enabled) "Location consent enabled. Press Start live sharing to begin." else "Location consent revoked."
        }
    }

    private fun refreshFamilyContext() {
        verificationExecutor.execute {
            try {
                val result = FamilyGuardApi.get(this, "/family/mine")
                val families = result.optJSONArray("families")
                val first = if (families != null && families.length() > 0) families.getJSONObject(0) else null
                val id = first?.optString("familyId").orEmpty()
                val members = first?.optJSONArray("members")
                val uid = SessionStore.read(this)?.uid
                var consent = false
                if (members != null) {
                    for (i in 0 until members.length()) {
                        val member = members.getJSONObject(i)
                        if (member.optString("uid") == uid) consent = member.optBoolean("locationConsent", false)
                    }
                }
                getSharedPreferences("familyguard_family", Context.MODE_PRIVATE).edit()
                    .putString("familyId", id).putBoolean("locationConsent", consent).apply()
                runOnUiThread {
                    familyId = id
                    familyConsentEnabled = consent
                    familyStatus = if (id.isBlank()) "No family joined yet. Join a family on the website first."
                        else "Connected to family. Sharing requires a fresh 10-minute session."
                }
            } catch (e: Exception) {
                runOnUiThread { familyStatus = e.message ?: "Could not load family membership." }
            }
        }
    }

    private fun startFamilyLocationSharing() {
        if (!familyConsentEnabled) {
            notice = "Location sharing is not enabled by your family consent settings. Enable consent on the PrinceCircle website first."
            return
        }
        if (!hasLocationPermission()) {
            notice = "Grant foreground location permission first, then try again."
            return
        }
        if (!hasNotificationPermission()) {
            notice = "Allow notifications so Android can show the persistent sharing notification."
            if (Build.VERSION.SDK_INT >= 33) notificationsPermissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
            return
        }
        if (familyId.isBlank()) { notice = "Sign in and create or join a family first."; return }
        if (BuildConfig.FAMILYGUARD_API_BASE_URL.isBlank()) {
            notice = "PrinceCircle service URL is not configured. Please try again after the service is available."
            return
        }
        runFamilyTask {
            val deviceId = getSharedPreferences("familyguard_family", MODE_PRIVATE).getString("deviceId", null) ?: throw IllegalStateException("Register this device first.")
            FamilyGuardApi.updateDeviceConsent(this, deviceId, location = true)
            FamilyGuardApi.post(this, "/family/consent", JSONObject().put("familyId", familyId).put("shareLocation", true))
            familyConsentEnabled = true
            getSharedPreferences("familyguard_family", MODE_PRIVATE).edit().putBoolean("locationConsent", true).apply()
            val intent = Intent(this, FamilyLocationService::class.java)
            if (Build.VERSION.SDK_INT >= 26) startForegroundService(intent) else startService(intent)
            locationSharingActive = true
            getSharedPreferences("familyguard_family", MODE_PRIVATE).edit().putString("locationSessionStatus", "active").apply()
            "Live sharing started. Android displays a persistent notification; this session automatically ends after 10 minutes."
        }
    }

    private fun stopFamilyLocationSharing() {
        val stopIntent = Intent(this, FamilyLocationService::class.java).setAction(FamilyLocationService.ACTION_STOP)
        try { startService(stopIntent) } catch (_: Exception) { stopService(Intent(this, FamilyLocationService::class.java)) }
        locationSharingActive = false
        getSharedPreferences("familyguard_family", MODE_PRIVATE).edit().putString("locationSessionStatus", "stopped").putBoolean("locationConsent", false).apply()
        runFamilyTask {
            val id = familyId.ifBlank { getSharedPreferences("familyguard_family", MODE_PRIVATE).getString("familyId", "") ?: "" }
            if (id.isNotBlank()) FamilyGuardApi.post(this, "/family/consent", JSONObject().put("familyId", id).put("shareLocation", false))
            val deviceId = getSharedPreferences("familyguard_family", MODE_PRIVATE).getString("deviceId", null)
            if (!deviceId.isNullOrBlank()) FamilyGuardApi.updateDeviceConsent(this, deviceId, location = false)
            familyConsentEnabled = false
            getSharedPreferences("familyguard_family", MODE_PRIVATE).edit().putBoolean("locationConsent", false).apply()
            "Sharing stopped and consent revoked."
        }
    }

    private fun fetchFamilyLocations() {
        runFamilyTask {
            val id = familyId.ifBlank { getSharedPreferences("familyguard_family", MODE_PRIVATE).getString("familyId", "") ?: "" }
            require(id.isNotBlank()) { "Create or join a family first." }
            val result = FamilyGuardApi.get(this, "/location/family?familyId=" + java.net.URLEncoder.encode(id, "UTF-8"))
            val array = result.optJSONArray("locations")
            val rows = (0 until (array?.length() ?: 0)).map { i ->
                val item = array!!.getJSONObject(i)
                "Member " + item.optString("uid").take(8) + ": %.5f, %.5f".format(item.optDouble("latitude"), item.optDouble("longitude")) +
                    " • Battery " + (if (item.isNull("batteryPercent")) "N/A" else item.optInt("batteryPercent").toString() + "%") +
                    " • " + if (item.optBoolean("isOnline")) "Online" else "Last check-in stale"
            }
            familyLocationsText = if (rows.isEmpty()) "No opted-in family locations available." else rows.joinToString("\n")
            "Family locations refreshed."
        }
    }

    private fun requestScreenShare() {
        pendingMediaShare = "screen"
    }

    private fun launchScreenSharePermission() {
        if (!hasNotificationPermission()) {
            notice = "Allow notifications first so Android can keep the live-sharing Stop control visible, then tap Share Screen again."
            if (Build.VERSION.SDK_INT >= 33) notificationsPermissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
            return
        }
        try {
            val manager = getSystemService(MediaProjectionManager::class.java)
            screenCaptureLauncher.launch(manager.createScreenCaptureIntent())
        } catch (error: Exception) {
            notice = "Could not request Android screen capture: ${error.message}"
        }
    }

    private fun requestCameraShare() {
        pendingMediaShare = "camera"
    }

    private fun launchCameraSharePermission() {
        if (!hasNotificationPermission()) {
            notice = "Allow notifications first so Android can keep the live-sharing Stop control visible, then tap Share Camera again."
            if (Build.VERSION.SDK_INT >= 33) notificationsPermissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
            return
        }
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) {
            LiveSharingService.startCamera(this)
        } else {
            cameraPermissionLauncher.launch(Manifest.permission.CAMERA)
        }
    }

    private fun openWebPage(url: String) {
        try { startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url))) }
        catch (_: Exception) { notice = "The page could not be opened." }
    }

    private fun hasLocationPermission(): Boolean =
        ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED ||
            ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED

    private fun hasNotificationPermission(): Boolean =
        Build.VERSION.SDK_INT < 33 ||
            ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED

    private fun beginPermissionSetup() {
        pendingDisclosure = null
        updatePermissionStatus()
        notice = "Choose each permission category separately. Android will show its own system prompt or Settings page; optional features stay OFF if declined."
    }

    private fun updatePermissionStatus() {
        val location = PermissionSetupState.status(hasLocationPermission())
        val notifications = PermissionSetupState.status(hasNotificationPermission())
        val restrictedHelpShown = getSharedPreferences("familyguard_permissions", Context.MODE_PRIVATE)
            .getBoolean("usage_restricted_help_shown", false)
        val usage = when {
            hasUsageAccess() -> "Granted"
            !premium -> "Premium only"
            Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU && !restrictedHelpShown -> "Action needed: review Android Restricted Settings"
            else -> "Pending: enable PrinceCircle in Usage Access settings"
        }
        usageAccessGranted = hasUsageAccess()
        permissionSetupComplete = PermissionSetupState.coreSetupComplete(hasLocationPermission(), hasNotificationPermission())
        val camera = PermissionSetupState.status(
            ContextCompat.checkSelfPermission(this, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED
        )
        val calls = PermissionSetupState.status(hasCallAndContactsPermissions())
        val apps = if (installedAppsSync) "Sync ON; Usage Access required" else "Visible to app; sync OFF"
        val photos = "No broad gallery permission; selected items only"
        val screen = "Android confirmation required for each session"
        permissionStatusText = "Location: $location\nNotifications: $notifications\nUsage Access: $usage\nInstalled Apps: $apps\nPhoto Gallery: $photos\nCamera: $camera\nScreen Sharing: $screen\nCalls & Contacts: $calls\nBackground location: Not requested; sharing uses a user-started foreground service."
    }

    private fun openPremiumCheckout() {
        billingMessage = "Open the official website, sign in with this same account and complete the ₹1,999/month checkout."
        openWebPage("https://princehacker.onrender.com/#pricing")
    }

    private fun refreshSubscriptionStatus() {
        verificationExecutor.execute {
            try {
                val status = FamilyGuardApi.get(this, "/billing/status")
                val active = status.optBoolean("premium", false)
                runOnUiThread {
                    premium = active
                    billingReady = true
                    billingMessage = if (active) "Premium is active for this account." else
                        "Free plan. UPI payments stay Pending until an administrator verifies the bank credit."
                    refreshUsageReport()
                    updatePermissionStatus()
                }
            } catch (e: Exception) {
                runOnUiThread {
                    premium = false
                    billingReady = false
                    billingMessage = e.message ?: "Sign in to refresh plan status."
                    refreshUsageReport()
                    updatePermissionStatus()
                }
            }
        }
    }

    private fun checkForAppUpdate() {
        verificationExecutor.execute {
            var connection: java.net.HttpURLConnection? = null
            try {
                connection = (java.net.URL("https://princehacker.onrender.com/app/latest-version").openConnection() as java.net.HttpURLConnection).apply {
                    requestMethod = "GET"
                    connectTimeout = 10000
                    readTimeout = 12000
                    setRequestProperty("Accept", "application/json")
                }
                val code = connection.responseCode
                require(code in 200..299) { "Update service is temporarily unavailable." }
                val versionData = JSONObject(connection.inputStream.bufferedReader().use { it.readText() })
                val latestCode = versionData.optLong("versionCode", 0L)
                val currentInfo = packageManager.getPackageInfo(packageName, 0)
                val currentCode = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) currentInfo.longVersionCode else currentInfo.versionCode.toLong()
                val apkUrl = versionData.optString("apkUrl", "")
                runOnUiThread {
                    if (latestCode > currentCode && apkUrl.startsWith("https://")) {
                        notice = "PrinceCircle update " + versionData.optString("versionName") + " is available. The official APK will open in your browser. Review Android's installer prompt before updating."
                        openWebPage(apkUrl)
                    } else {
                        notice = "PrinceCircle is up to date. Current version: " + packageManager.getPackageInfo(packageName, 0).versionName + "."
                    }
                }
            } catch (e: Exception) {
                runOnUiThread { notice = e.message ?: "Could not check for updates. Try again later." }
            } finally {
                connection?.disconnect()
            }
        }
    }

    private fun hasUsageAccess(): Boolean {
        val appOps = getSystemService(Context.APP_OPS_SERVICE) as AppOpsManager
        @Suppress("DEPRECATION")
        val mode = appOps.checkOpNoThrow(
            AppOpsManager.OPSTR_GET_USAGE_STATS,
            android.os.Process.myUid(),
            packageName
        )
        return mode == AppOpsManager.MODE_ALLOWED
    }

    private fun openUsageAccessSettings() {
        if (!premium) {
            notice = "App Usage & Screen Time reports are a Premium feature. Subscribe through the official PrinceCircle website first."
            return
        }
        val restrictedHelpShown = getSharedPreferences("familyguard_permissions", Context.MODE_PRIVATE)
            .getBoolean("usage_restricted_help_shown", false)
        if (!hasUsageAccess() && Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU && !restrictedHelpShown) {
            pendingDisclosure = "usage_restricted"
        } else {
            usageSettingsLauncher.launch(Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS))
        }
    }

    private fun refreshUsageReport() {
        if (!consentAccepted) {
            usageText = "Usage Access remains off until the parent/guardian disclosure is accepted."
            return
        }
        if (!premium) {
            usageText = "Premium required. Your usage data is not read or collected on the Free plan."
            return
        }
        if (!hasUsageAccess()) {
            usageText = "Usage Access is not enabled. Open Usage Access settings and explicitly allow PrinceCircle."
            return
        }
        try {
            val manager = getSystemService(Context.USAGE_STATS_SERVICE) as UsageStatsManager
            val end = System.currentTimeMillis()
            val stats = manager.queryUsageStats(UsageStatsManager.INTERVAL_DAILY, end - 24 * 60 * 60 * 1000L, end)
                .orEmpty()
                .filter { it.totalTimeInForeground > 0 }
                .sortedByDescending { it.totalTimeInForeground }
                .take(8)
            usageText = if (stats.isEmpty()) "No app usage data is available for the last 24 hours." else {
                stats.joinToString("\n") { item ->
                    val label = try {
                        packageManager.getApplicationLabel(packageManager.getApplicationInfo(item.packageName, 0)).toString()
                    } catch (_: Exception) { item.packageName }
                    val minutes = item.totalTimeInForeground / 60_000L
                    "$label — $minutes min"
                }
            }
        } catch (_: Exception) {
            usageText = "Usage report could not be loaded. Check Usage Access permission."
        }
    }

    @Suppress("MissingPermission")
    private fun readCurrentLocation() {
        val fine = ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
        val coarse = ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED
        if (!fine && !coarse) {
            locationText = "Location permission is required."
            return
        }
        try {
            val manager = getSystemService(Context.LOCATION_SERVICE) as LocationManager
            val provider = if (fine) LocationManager.GPS_PROVIDER else LocationManager.NETWORK_PROVIDER
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                manager.getCurrentLocation(provider, null, mainExecutor) { location: Location? ->
                    locationText = location?.let {
                        "This device: %.5f, %.5f\nUpdated: %s".format(
                            it.latitude, it.longitude, DateFormat.getTimeInstance().format(Date(it.time))
                        )
                    } ?: "No location fix available. Try again outdoors."
                }
            } else {
                val location = manager.getLastKnownLocation(provider)
                locationText = location?.let {
                    "This device: %.5f, %.5f".format(it.latitude, it.longitude)
                } ?: "No recent location is available."
            }
        } catch (_: Exception) {
            locationText = "Location is currently unavailable."
        }
    }


}


@Composable
internal fun PermissionSetupScreen(
    consentAccepted: Boolean,
    permissionStatusText: String,
    permissionSetupComplete: Boolean,
    installedAppsSync: Boolean,
    callsContactsSync: Boolean,
    onInstalledAppsSyncChanged: (Boolean) -> Unit,
    onCallsContactsSyncChanged: (Boolean) -> Unit,
    onAcceptAndContinue: () -> Unit,
    onContinueSetup: () -> Unit,
    onOpenUsageAccess: () -> Unit,
    onRequestLocation: () -> Unit,
    onRequestNotifications: () -> Unit,
    onRequestCamera: () -> Unit,
    onPickPhoto: () -> Unit,
    onExplainScreenSharing: () -> Unit,
    onFinish: () -> Unit,
    onDecline: () -> Unit
) {
    var adultConfirmed by remember(consentAccepted) { mutableStateOf(consentAccepted) }
    Surface(modifier = Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.background) {
        Column(
            modifier = Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(20.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Text("PrinceCircle", style = MaterialTheme.typography.headlineLarge)
            Text("Single-Screen Permission Setup", style = MaterialTheme.typography.headlineMedium)
            Text("All eight permission categories are shown here. Each protected permission is requested separately by Android, and optional features remain OFF if you decline.")
            Card(modifier = Modifier.fillMaxWidth()) {
                Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("Permission status", style = MaterialTheme.typography.titleLarge)
                    val rows = listOf("Location", "Notifications", "Usage Access", "Installed Apps", "Photo Gallery", "Camera", "Screen Sharing", "Calls & Contacts")
                    rows.forEach { category ->
                        val status = permissionStatusText.lineSequence()
                            .firstOrNull { it.startsWith("$category:") }
                            ?.substringAfter(":")?.trim() ?: "Status refreshes when you return to the app"
                        val action = when (category) {
                            "Location" -> "Grant" to onRequestLocation
                            "Notifications" -> "Grant" to onRequestNotifications
                            "Usage Access" -> "Open" to onOpenUsageAccess
                            "Photo Gallery" -> "Choose" to onPickPhoto
                            "Camera" -> "Grant" to onRequestCamera
                            "Screen Sharing" -> "Details" to onExplainScreenSharing
                            else -> null
                        }
                        Row(modifier = Modifier.fillMaxWidth(), verticalAlignment = androidx.compose.ui.Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text(category, style = MaterialTheme.typography.bodyMedium)
                                Text(status, style = MaterialTheme.typography.bodySmall)
                            }
                            if (action != null) OutlinedButton(
                                onClick = action.second,
                                enabled = consentAccepted,
                                modifier = Modifier.testTag("grant_button_${category.uppercase().replace(" ", "_")}")
                            ) { Text(action.first) }
                        }
                    }
                    Divider()
                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                        Text("Installed Apps & Screen Time Sync", modifier = Modifier.weight(1f))
                        Switch(checked = installedAppsSync, onCheckedChange = onInstalledAppsSyncChanged, enabled = consentAccepted)
                    }
                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                        Text("Calls & Contacts totals sync", modifier = Modifier.weight(1f))
                        Switch(checked = callsContactsSync, onCheckedChange = onCallsContactsSyncChanged, enabled = consentAccepted)
                    }
                }
            }
            Card(modifier = Modifier.fillMaxWidth()) {
                Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("Important privacy information", style = MaterialTheme.typography.titleMedium)
                    Text("Location is shared only after the device user separately opts in and starts a visible session. A persistent notification and Stop control remain visible.")
                    Text("Usage Access and Installed Apps summaries are optional. Calls & Contacts reports contain totals only, not names, phone numbers, message contents or call details.")
                    Text("Photos are chosen individually with Android's system photo picker. Camera sharing starts only after a separate user action. Android asks for screen-capture confirmation each time screen sharing starts.")
                    Text("Android controls these permissions. PrinceCircle cannot silently grant them, combine separate system dialogs, or prevent you from revoking access in Settings.")
                }
            }
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                Switch(checked = adultConfirmed, onCheckedChange = { adultConfirmed = it })
                Text("I am the parent/legal guardian or authorized adult, and I have reviewed this notice and obtained the required consent.")
            }
            if (!consentAccepted) {
                Button(onClick = onAcceptAndContinue, enabled = adultConfirmed, modifier = Modifier.fillMaxWidth()) {
                    Text("ACCEPT NOTICE & CONTINUE SETUP")
                }
                OutlinedButton(onClick = onDecline, modifier = Modifier.fillMaxWidth()) { Text("DECLINE & EXIT") }
            } else {
                Text(
                    if (permissionSetupComplete) "Core location and notification permissions are ready."
                    else "Some core permissions are still pending. You can continue now and return to setup later.",
                    style = MaterialTheme.typography.bodySmall
                )
                Button(onClick = onContinueSetup, modifier = Modifier.fillMaxWidth()) { Text("CONTINUE PERMISSION SETUP") }
                OutlinedButton(onClick = onOpenUsageAccess, modifier = Modifier.fillMaxWidth()) { Text("OPEN USAGE ACCESS SETTINGS") }
                Button(onClick = onFinish, modifier = Modifier.fillMaxWidth()) { Text("FINISH & OPEN DASHBOARD") }
                Text("Some categories are optional or use a system picker/session confirmation rather than a permanent permission. You can finish setup without enabling every optional feature.", style = MaterialTheme.typography.bodySmall)
            }
        }
    }
}

@Composable
private fun ParentalConsentDisclosureScreen(
    onAccept: () -> Unit,
    onDecline: () -> Unit
) {
    var parentConfirmed by remember { mutableStateOf(false) }
    Surface(modifier = Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.background) {
        Column(
            modifier = Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(24.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp)
        ) {
            Text("PrinceCircle — Important privacy notice", style = MaterialTheme.typography.headlineMedium)
            Text(
                "A parent or legal guardian must review and accept this notice before PrinceCircle can request location permission or open Usage Access settings.",
                style = MaterialTheme.typography.bodyLarge
            )
            Text("Location", style = MaterialTheme.typography.titleMedium)
            Text("LOCATION SHARING: If you grant foreground location permission and then separately opt in and start a session, PrinceCircle collects latitude/longitude, accuracy, capture time and optional battery percentage and sends them over HTTPS to members of the family you joined. A persistent notification remains visible. Updates may be requested approximately every 60 seconds. Each session automatically stops after 10 minutes, revokes local sharing consent and requires you to press Start again. You can stop earlier or revoke permission at any time. ACCESS_BACKGROUND_LOCATION is not requested.")
            Text("App usage", style = MaterialTheme.typography.titleMedium)
            Text("APP USAGE: The optional report requires Usage Access separately in Android Settings. The separate Installed Apps & Screen Time Sync switch uploads launchable app labels and today's total screen-time minutes only while ON.")
            Text("Calls and contacts summary", style = MaterialTheme.typography.titleMedium)
            Text("CALLS & CONTACTS: A separate switch and Android runtime permission are required. While ON, PrinceCircle reads call dates and durations only to calculate today's total call count and total duration, and reads only the total contacts count. Phone numbers, call details, contact names and contact contents are never uploaded. Turning the switch OFF immediately stops future scheduled sync and clears the stored summary when the network is available.")
            Text("Data, sharing and safety", style = MaterialTheme.typography.titleMedium)
            Text("Location sharing is optional. When the device user explicitly enables it, the app sends location to the PrinceCircle server over HTTPS and shows an ongoing Android notification. The user can stop sharing and revoke consent at any time. Never use this app for covert monitoring.")
            Text("Parental consent", style = MaterialTheme.typography.titleMedium)
            Text("A parent or legal guardian should accept only after explaining the features to the device user and obtaining any consent required by local law. This on-device confirmation is not identity or age verification.")
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                Switch(checked = parentConfirmed, onCheckedChange = { parentConfirmed = it })
                Text("I am the parent/legal guardian (or authorized adult) and have read this notice and consent to enabling the selected features.")
            }
            Button(
                onClick = onAccept,
                enabled = parentConfirmed,
                modifier = Modifier.fillMaxWidth()
            ) { Text("Accept and continue") }
            OutlinedButton(onClick = onDecline, modifier = Modifier.fillMaxWidth()) {
                Text("Decline and exit")
            }
            Text("You can change Android permissions at any time in Settings. Read PRIVACY_POLICY.md in the project for more information.", style = MaterialTheme.typography.bodySmall)
        }
    }
}

@Composable
private fun LoginScreen(
    message: String,
    onLogin: (String, String) -> Unit,
    onOpenWebsite: () -> Unit
) {
    var email by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    Surface(modifier = Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.background) {
        Column(modifier = Modifier.fillMaxSize().padding(24.dp), verticalArrangement = Arrangement.Center) {
            Row(verticalAlignment = androidx.compose.ui.Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        Image(painter = painterResource(R.drawable.princecircle_logo), contentDescription = "PrinceCircle crown logo", modifier = Modifier.size(56.dp), contentScale = ContentScale.Fit)
                        Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                            Text("Prince", style = MaterialTheme.typography.headlineLarge)
                            Text("7842374273", style = MaterialTheme.typography.labelMedium)
                        }
                    }
            Spacer(Modifier.height(8.dp))
            Text("Sign in with the account created on the official website.")
            Spacer(Modifier.height(24.dp))
            OutlinedTextField(email, { email = it }, label = { Text("Email address") }, modifier = Modifier.fillMaxWidth(),
                singleLine = true, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email, imeAction = ImeAction.Next))
            Spacer(Modifier.height(12.dp))
            OutlinedTextField(password, { password = it }, label = { Text("Password") },
                visualTransformation = PasswordVisualTransformation(), modifier = Modifier.fillMaxWidth(),
                singleLine = true, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password, imeAction = ImeAction.Done))
            Spacer(Modifier.height(16.dp))
            Button(onClick = { onLogin(email, password) }, enabled = LoginValidation.isValid(email, password),
                modifier = Modifier.fillMaxWidth()) { Text("LOGIN") }
            OutlinedButton(onClick = onOpenWebsite, modifier = Modifier.fillMaxWidth()) {
                Text("Open PrinceCircle Website")
            }
            if (message.isNotBlank()) Text(message, style = MaterialTheme.typography.bodySmall)
            Spacer(Modifier.height(12.dp))
            Text("New accounts and Premium subscriptions are managed only on the website.",
                style = MaterialTheme.typography.bodySmall)
        }
    }
}

@Composable
private fun GoldenPrinceDashboard(
    premium: Boolean,
    installedAppsSync: Boolean,
    callsContactsSync: Boolean,
    onInstalledAppsSyncChanged: (Boolean) -> Unit,
    onCallsContactsSyncChanged: (Boolean) -> Unit,
    billingMessage: String,
    usageText: String,
    permissionStatusText: String,
    usageAccessGranted: Boolean,
    permissionSetupComplete: Boolean,
    familyConsentEnabled: Boolean,
    onSetupPermissions: () -> Unit,
    onUsage: () -> Unit,
    onOpenWebsite: () -> Unit,
    onLogout: () -> Unit,
    onPrivacy: () -> Unit,
    onTerms: () -> Unit,
    onDeleteAccount: () -> Unit,
    familyStatus: String,
    locationSharingActive: Boolean,
    onStartSharing: () -> Unit,
    onStopSharing: () -> Unit,
    profileName: String,
    profilePhone: String,
    profileMessage: String,
    remoteConsentStatus: String,
    onRefreshConsent: () -> Unit,
    onSaveProfile: (String, String) -> Unit,
    onPickPhoto: () -> Unit,
    onStartScreenShare: () -> Unit,
    onStartCameraShare: () -> Unit,
    onStopMediaShare: () -> Unit
) {
    val drawerState = rememberDrawerState(initialValue = DrawerValue.Closed)
    val scope = rememberCoroutineScope()
    ModalNavigationDrawer(
        drawerState = drawerState,
        drawerContent = {
            ModalDrawerSheet {
                Column(
                    modifier = Modifier.fillMaxWidth().padding(20.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    Text("PrinceCircle Menu", style = MaterialTheme.typography.titleLarge)
                    Text("Settings", style = MaterialTheme.typography.titleMedium)
                    OutlinedButton(
                        onClick = { scope.launch { drawerState.close(); onSetupPermissions() } },
                        modifier = Modifier.fillMaxWidth()
                    ) { Text("Permission Settings") }
                    OutlinedButton(
                        onClick = { scope.launch { drawerState.close(); onUsage() } },
                        modifier = Modifier.fillMaxWidth()
                    ) { Text("Usage Access Settings") }
                    OutlinedButton(
                        onClick = { scope.launch { drawerState.close(); onPrivacy() } },
                        modifier = Modifier.fillMaxWidth()
                    ) { Text("Privacy Policy") }
                    OutlinedButton(
                        onClick = { scope.launch { drawerState.close(); onTerms() } },
                        modifier = Modifier.fillMaxWidth()
                    ) { Text("Terms of Service") }
                    OutlinedButton(
                        onClick = { scope.launch { drawerState.close(); onDeleteAccount() } },
                        modifier = Modifier.fillMaxWidth()
                    ) { Text("Delete account and data") }
                    OutlinedButton(
                        onClick = { scope.launch { drawerState.close(); onLogout() } },
                        modifier = Modifier.fillMaxWidth()
                    ) { Text("Log out") }
                }
            }
        }
    ) {
        Surface(modifier = Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.background) {
            Column(
                modifier = Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(20.dp),
                verticalArrangement = Arrangement.spacedBy(16.dp)
            ) {
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                    Row(verticalAlignment = androidx.compose.ui.Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        Image(painter = painterResource(R.drawable.princecircle_logo), contentDescription = "Prince crown logo", modifier = Modifier.size(42.dp), contentScale = ContentScale.Fit)
                        Column(verticalArrangement = Arrangement.spacedBy(0.dp)) {
                            Text("Prince", style = MaterialTheme.typography.headlineLarge)
                            Text("7842374273", style = MaterialTheme.typography.labelSmall)
                        }
                    }
                    TextButton(onClick = { scope.launch { drawerState.open() } }) { Text("☰ Menu") }
                }
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    Card(modifier = Modifier.weight(1f)) {
                        Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            Text("Photo Gallery", style = MaterialTheme.typography.titleMedium)
                            Text("Select photos to share", style = MaterialTheme.typography.bodySmall)
                            OutlinedButton(onClick = onPickPhoto, modifier = Modifier.fillMaxWidth()) { Text("CHOOSE") }
                        }
                    }
                    Card(modifier = Modifier.weight(1f)) {
                        Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            Text("Location", style = MaterialTheme.typography.titleMedium)
                            Text(if (locationSharingActive) "Sharing is active" else "Sharing is off", style = MaterialTheme.typography.bodySmall)
                            OutlinedButton(onClick = { if (locationSharingActive) onStopSharing() else onStartSharing() }, enabled = familyConsentEnabled || locationSharingActive, modifier = Modifier.fillMaxWidth()) { Text(if (locationSharingActive) "STOP" else "START") }
                        }
                    }
                }
                Card(modifier = Modifier.fillMaxWidth()) {
                    Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        Text("Live Screen & Camera Sharing", style = MaterialTheme.typography.titleLarge)
                        Text("Sharing starts only after you choose an option. Android shows its own screen-capture confirmation, and a persistent notification stays visible with a Stop control.", style = MaterialTheme.typography.bodySmall)
                        Button(onClick = onStartScreenShare, modifier = Modifier.fillMaxWidth()) { Text("START SCREEN SHARING") }
                        OutlinedButton(onClick = onStartCameraShare, modifier = Modifier.fillMaxWidth()) { Text("START CAMERA SHARING") }
                        OutlinedButton(onClick = onStopMediaShare, modifier = Modifier.fillMaxWidth()) { Text("STOP LIVE SHARING") }
                    }
                }
                var editableName by remember(profileName) { mutableStateOf(profileName) }
                var editablePhone by remember(profilePhone) { mutableStateOf(profilePhone) }
                Card(modifier = Modifier.fillMaxWidth()) {
                    Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Text("Profile", style = MaterialTheme.typography.titleLarge)
                        OutlinedTextField(editableName, { editableName = it }, label = { Text("Name") }, modifier = Modifier.fillMaxWidth())
                        OutlinedTextField(editablePhone, { editablePhone = it }, label = { Text("Contact phone") }, modifier = Modifier.fillMaxWidth())
                        Text(profileMessage, style = MaterialTheme.typography.bodySmall)
                        Button(onClick = { onSaveProfile(editableName, editablePhone) }, modifier = Modifier.fillMaxWidth()) { Text("SAVE PROFILE") }
                    }
                }
                Card(modifier = Modifier.fillMaxWidth(), colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.primaryContainer)) {
                    Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Text(if (premium) "PREMIUM ACTIVE" else "ACCOUNT SIGNED IN", style = MaterialTheme.typography.titleLarge)
                        Text(billingMessage, style = MaterialTheme.typography.bodyMedium)
                        Button(onClick = onOpenWebsite, modifier = Modifier.fillMaxWidth()) { Text("Open Website Dashboard") }
                    }
                }
                Card(modifier = Modifier.fillMaxWidth()) {
                    Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        Text("App Usage & Device Summary", style = MaterialTheme.typography.titleLarge)
                        Text("Optional data categories are controlled independently. Only enabled summaries and currently granted permissions are synced.", style = MaterialTheme.typography.bodySmall)
                        Text(remoteConsentStatus, style = MaterialTheme.typography.bodySmall)
                        Button(onClick = onRefreshConsent, modifier = Modifier.fillMaxWidth()) { Text("REFRESH SERVER CONSENT & SYNC") }
                        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                            Column(Modifier.weight(1f)) {
                                Text("Installed Apps & Screen Time Sync")
                                Text("Uploads launchable app names and today's total usage minutes.", style = MaterialTheme.typography.bodySmall)
                            }
                            Switch(checked = installedAppsSync, onCheckedChange = onInstalledAppsSyncChanged)
                        }
                        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                            Column(Modifier.weight(1f)) {
                                Text("Today's Calls & Contacts Summary Sync")
                                Text("Uploads today's call count, total duration and contacts count only.", style = MaterialTheme.typography.bodySmall)
                            }
                            Switch(checked = callsContactsSync, onCheckedChange = onCallsContactsSyncChanged)
                        }
                        if (premium) {
                            Text("App Usage & Screen Time", style = MaterialTheme.typography.titleMedium)
                            Text(usageText, style = MaterialTheme.typography.bodyMedium)
                            if (!usageAccessGranted) {
                                OutlinedButton(onClick = onUsage, modifier = Modifier.fillMaxWidth()) { Text("Open Usage Access Settings") }
                            }
                        }
                    }
                }
                if (!permissionSetupComplete) {
                    Card(modifier = Modifier.fillMaxWidth()) {
                        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                            Text("Permissions & Privacy", style = MaterialTheme.typography.titleLarge)
                            Text("Grant each Android permission in sequence. Android will show its own prompt or Settings screen; location sharing stays off until you separately enable consent and start a session.")
                            Text(permissionStatusText, style = MaterialTheme.typography.bodyMedium)
                            Button(onClick = onSetupPermissions, modifier = Modifier.fillMaxWidth()) { Text("GRANT ALL PERMISSIONS") }
                        }
                    }
                }
                Text("PrinceCircle location sharing is visible, consent-based and revocable. Account settings are available from the menu.", style = MaterialTheme.typography.bodySmall)
            }
        }
    }
}
