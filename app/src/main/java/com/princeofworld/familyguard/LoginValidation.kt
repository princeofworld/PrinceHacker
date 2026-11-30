package com.princeofworld.familyguard

object LoginValidation {
    private val emailPattern = Regex(
        "^[A-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Z0-9](?:[A-Z0-9-]{0,61}[A-Z0-9])?(?:\\.[A-Z0-9](?:[A-Z0-9-]{0,61}[A-Z0-9])?)+$",
        RegexOption.IGNORE_CASE
    )

    fun error(email: String, password: String): String? {
        val normalizedEmail = email.trim()
        if (normalizedEmail.isEmpty()) return "Enter your email address."
        if (normalizedEmail.length > 254 || !emailPattern.matches(normalizedEmail)) {
            return "Enter a valid email address."
        }
        if (password.isBlank()) return "Enter your password."
        if (password.length > 1024) return "Password is too long."
        return null
    }

    fun isValid(email: String, password: String): Boolean = error(email, password) == null
}
