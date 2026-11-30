package com.princeofworld.familyguard

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class LoginValidationTest {
    @Test fun rejectsBlankEmailAndPassword() {
        assertEquals("Enter your email address.", LoginValidation.error("", "password"))
        assertEquals("Enter your password.", LoginValidation.error("parent@example.com", " "))
    }

    @Test fun rejectsMalformedEmail() {
        assertFalse(LoginValidation.isValid("not-an-email", "password123"))
        assertFalse(LoginValidation.isValid("parent@", "password123"))
    }

    @Test fun acceptsEmailAndPasswordWithoutTrimmingPassword() {
        assertTrue(LoginValidation.isValid(" Parent.Example@gmail.com ", " password123 "))
    }

    @Test fun rejectsOverlongInputs() {
        assertFalse(LoginValidation.isValid("a".repeat(250) + "@example.com", "password"))
        assertFalse(LoginValidation.isValid("a@example.com", "x".repeat(1025)))
    }
}
