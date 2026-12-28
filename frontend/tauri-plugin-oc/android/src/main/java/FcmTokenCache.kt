package com.ocplugin.app

// This device's FCM token, asked of Firebase (`request`) whenever none is held. Signing out or
// switching push off deletes the token, and Firebase makes the next one only when it's asked to.
class FcmTokenCache(private val request: (onToken: (String?) -> Unit) -> Unit) {
    @Volatile
    private var token: String? = null

    // Null only if Firebase gives none, e.g. without a network connection
    fun get(onToken: (String?) -> Unit) {
        token?.let { return onToken(it) }
        request { fresh ->
            if (fresh != null) token = fresh
            onToken(fresh)
        }
    }

    fun set(newToken: String) {
        token = newToken
    }

    fun clear() {
        token = null
    }
}
