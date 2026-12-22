package com.ocplugin.app

import org.junit.Assert.assertEquals
import org.junit.Test

// Pins invariant 1 of #11331
class FcmTokenCacheTest {
    @Test
    fun `invariant 1 with no token held Firebase is asked for one, and it is kept`() {
        var minted = 0
        val cache = FcmTokenCache { onToken -> onToken("token-${++minted}") }
        val given = mutableListOf<String?>()

        cache.get { given.add(it) }
        cache.get { given.add(it) }
        // Signing out, or push switched off, deletes the token
        cache.clear()
        cache.get { given.add(it) }

        assertEquals(listOf("token-1", "token-1", "token-2"), given)
    }

    @Test
    fun `invariant 1 a request that failed is made again the next time`() {
        val answers = mutableListOf(null, "token")
        val cache = FcmTokenCache { onToken -> onToken(answers.removeAt(0)) }
        val given = mutableListOf<String?>()

        cache.get { given.add(it) }
        cache.get { given.add(it) }

        assertEquals(listOf(null, "token"), given)
    }
}
