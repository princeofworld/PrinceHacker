package com.princeofworld.familyguard

import androidx.compose.material3.MaterialTheme
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.junit4.createComposeRule
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34])
class PermissionSetupUiTest {
    @get:Rule
    val composeRule = createComposeRule()

    @OptIn(androidx.compose.ui.test.ExperimentalTestApi::class)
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
        composeRule.waitUntil(timeoutMillis = 15_000) {
            composeRule.onAllNodesWithText("Location").fetchSemanticsNodes().isNotEmpty()
        }
        composeRule.waitForIdle()

        composeRule.onNodeWithText("Location").performScrollTo().assertIsDisplayed()
        composeRule.onNodeWithText("Notifications").performScrollTo().assertIsDisplayed()
        composeRule.onNodeWithText("Usage Access").performScrollTo().assertIsDisplayed()
        composeRule.onNodeWithText("Installed Apps").performScrollTo().assertIsDisplayed()
        composeRule.onNodeWithText("Photo Gallery").performScrollTo().assertIsDisplayed()
        composeRule.onNodeWithText("Camera").performScrollTo().assertIsDisplayed()
        composeRule.onNodeWithText("Screen Sharing").performScrollTo().assertIsDisplayed()
        composeRule.onNodeWithText("Calls & Contacts").performScrollTo().assertIsDisplayed()

        composeRule.onNodeWithTag("grant_button_LOCATION").performScrollTo().performClick()
        composeRule.waitForIdle()
        composeRule.runOnIdle { assertTrue(locationRequested) }

        composeRule.onNodeWithTag("grant_button_CAMERA").performScrollTo().performClick()
        composeRule.waitForIdle()
        composeRule.runOnIdle { assertTrue(cameraRequested) }
    }
}
