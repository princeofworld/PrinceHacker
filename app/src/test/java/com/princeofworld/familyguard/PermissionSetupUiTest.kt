package com.princeofworld.familyguard

import androidx.compose.material3.MaterialTheme
import androidx.compose.ui.test.assertExists
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.waitUntilAtLeastOneExists
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35])
class PermissionSetupUiTest {
    @get:Rule
    val composeRule = createComposeRule()

    @Test
    fun categoriesAreVisibleAndGrantButtonsCallOnlyTheirOwnHandlers() {
        var locationRequested = false
        var cameraRequested = false

        composeRule.setContent {
            MaterialTheme {
                PermissionSetupScreen(
                    consentAccepted = true,
                    permissionStatusText = "Location: Not granted\nNotifications: Not granted\nUsage Access: Premium only\nInstalled Apps: Sync OFF\nPhoto Gallery: Selected items only\nCamera: Not granted\nScreen Sharing: Per session\nCalls & Contacts: Not granted",
                    permissionSetupComplete = false,
                    installedAppsSync = false,
                    callsContactsSync = false,
                    onInstalledAppsSyncChanged = {},
                    onCallsContactsSyncChanged = {},
                    onAcceptAndContinue = {},
                    onContinueSetup = {},
                    onOpenUsageAccess = {},
                    onRequestLocation = { locationRequested = true },
                    onRequestNotifications = {},
                    onRequestCamera = { cameraRequested = true },
                    onPickPhoto = {},
                    onExplainScreenSharing = {},
                    onFinish = {},
                    onDecline = {}
                )
            }
        }

        // Wait for Compose to publish the first stable UI node; avoid fixed sleeps.
        composeRule.waitUntilAtLeastOneExists(
            matcher = hasText("Location"),
            timeoutMillis = 15_000
        )
        composeRule.waitForIdle()

        composeRule.onNodeWithText("Location").assertExists()
        composeRule.onNodeWithText("Notifications").assertExists()
        composeRule.onNodeWithText("Usage Access").assertExists()
        composeRule.onNodeWithText("Installed Apps").assertExists()
        composeRule.onNodeWithText("Photo Gallery").assertExists()
        composeRule.onNodeWithText("Camera").assertExists()
        composeRule.onNodeWithText("Screen Sharing").assertExists()
        composeRule.onNodeWithText("Calls & Contacts").assertExists()

        composeRule.onAllNodesWithText("Grant").get(0).performClick()
        composeRule.runOnIdle { assertTrue(locationRequested) }

        composeRule.onAllNodesWithText("Grant").get(2).performClick()
        composeRule.runOnIdle { assertTrue(cameraRequested) }
    }
}
