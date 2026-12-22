package com.ocplugin.app

import android.app.Activity
import android.app.NotificationManager
import android.content.ClipData
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.provider.Settings
import android.util.Base64
import android.util.Log
import android.view.HapticFeedbackConstants
import android.webkit.WebView
import androidx.core.content.FileProvider
import androidx.core.view.WindowCompat
import app.tauri.annotation.Command
import app.tauri.annotation.InvokeArg
import app.tauri.annotation.TauriPlugin
import app.tauri.plugin.Invoke
import app.tauri.plugin.JSArray
import app.tauri.plugin.JSObject
import app.tauri.plugin.Plugin
import com.google.android.play.core.appupdate.AppUpdateManagerFactory
import com.google.android.play.core.install.model.UpdateAvailability
import com.google.firebase.messaging.FirebaseMessaging
import com.ocplugin.app.calls.CallChat
import com.ocplugin.app.calls.CallConfig
import com.ocplugin.app.calls.CallId
import com.ocplugin.app.calls.CallKind
import com.ocplugin.app.calls.CallRingback
import com.ocplugin.app.calls.CallOutputs
import com.ocplugin.app.calls.CallPip
import com.ocplugin.app.calls.CallSession
import com.ocplugin.app.calls.CallSessionState
import com.ocplugin.app.calls.IncomingCall
import com.ocplugin.app.calls.CallRinger
import com.ocplugin.app.calls.CallTelecom
import com.ocplugin.app.calls.IncomingCallNotifications
import com.ocplugin.app.commands.*
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlin.concurrent.thread

@Suppress("UNUSED")
@TauriPlugin
class OpenChatPlugin(private val activity: Activity) : Plugin(activity) {
    private val passkeyAuth = PasskeyAuth(activity)
    private var webView: WebView? = null

    // Called when the plugin is loaded.
    //
    // Initialise any values that may be required while the app is running.
    override fun load(webView: WebView) {
        this.webView = webView

        // Init notifications channel (if it's not been initialised before)
        NotificationsChannel.createMainChannel(activity)
        NotificationsChannel.createSummaryChannel(activity)
        IncomingCallNotifications.createChannel(activity)
        CallTelecom.ensureRegistered(activity)

        // Init the trigger fn!
        OCPluginCompanion.setTriggerRef(this)

        // Init FCM token cache, have it populated with a token!
        OCPluginCompanion.initFcmTokenCache()

        // Sweep shared files older than 24h out of the app cache. Runs on a
        // background thread, so this doesn't block the activity launch.
        ShareIntentManager.cleanupStaleShares(activity)
        CoroutineScope(Dispatchers.IO).launch {
            ShareOut.prune(ShareOut.root(activity.cacheDir), System.currentTimeMillis())
        }
    }

    @Command
    fun openUrl(invoke: Invoke) {
        OpenUrl(activity).handler(invoke)
    }

    @Command
    fun signUp(invoke: Invoke) {
        passkeyAuth.handleSignUp(invoke)
    }

    @Command
    fun signIn(invoke: Invoke) {
        passkeyAuth.handleSignIn(invoke)
    }

    @Command
    fun getFcmToken(invoke: Invoke) {
        invoke.resolve(JSObject().put("fcmToken", OCPluginCompanion.fcmToken))
    }

    // A haptic where the native design asks for one: a light tap (a tab tap) by default, the
    // long-press feedback for `style: "medium"` (a message's long-press menu opening). It follows
    // the system's own touch feedback setting.
    @Command
    fun haptic(invoke: Invoke) {
        val style = try {
            invoke.parseArgs(HapticArgs::class.java).style
        } catch (e: Exception) {
            null
        }
        val feedback = if (style == "medium") {
            HapticFeedbackConstants.LONG_PRESS
        } else {
            HapticFeedbackConstants.KEYBOARD_TAP
        }
        activity.runOnUiThread {
            activity.window.decorView.performHapticFeedback(feedback)
        }
        invoke.resolve()
    }

    // The system share sheet for a link, some text, or a message's media staged by
    // stageShareFile (the WebView has no Web Share API). Resolves once the sheet is up; what the
    // user picks there isn't reported.
    @Command
    fun share(invoke: Invoke) {
        val args = invoke.parseArgs(ShareArgs::class.java)
        val text = args.text?.takeIf { it.isNotEmpty() }
        val root = ShareOut.root(activity.cacheDir)
        val files = args.files.map { f ->
            val file = f.file?.let { ShareOut.resolve(root, it) }
            if (file == null) {
                invoke.reject("Unknown staged file")
                return
            }
            file to f.mimeType
        }
        if (text == null && files.isEmpty()) {
            invoke.reject("Nothing to share")
            return
        }
        activity.runOnUiThread {
            try {
                val spec = if (files.isEmpty()) null else {
                    // the app's own activities that take a send (share-in)
                    val ownTargets = activity.packageManager
                        .queryIntentActivities(
                            Intent(Intent.ACTION_SEND).setType("*/*").setPackage(activity.packageName),
                            0,
                        )
                        .map { ComponentName(it.activityInfo.packageName, it.activityInfo.name).flattenToString() }
                    ShareOut.send(files, ownTargets) {
                        FileProvider.getUriForFile(activity, "${activity.packageName}.fileprovider", it).toString()
                    }
                }
                val send = if (spec == null) {
                    Intent(Intent.ACTION_SEND).apply { type = "text/plain" }
                } else {
                    val uris = spec.streams.map { Uri.parse(it) }
                    Intent(spec.action).apply {
                        type = spec.type
                        if (uris.size == 1) {
                            putExtra(Intent.EXTRA_STREAM, uris[0])
                        } else {
                            putParcelableArrayListExtra(Intent.EXTRA_STREAM, ArrayList(uris))
                        }
                        // The grant goes with the ClipData, which the chooser passes on
                        clipData = ClipData.newRawUri(null, uris[0]).apply {
                            uris.drop(1).forEach { addItem(ClipData.Item(it)) }
                        }
                        addFlags(spec.flags)
                    }
                }
                send.apply {
                    text?.let { putExtra(Intent.EXTRA_TEXT, it) }
                    args.title?.let { putExtra(Intent.EXTRA_TITLE, it) }
                }
                val chooser = Intent.createChooser(send, args.title)
                spec?.exclude?.mapNotNull { ComponentName.unflattenFromString(it) }
                    ?.takeIf { it.isNotEmpty() }
                    ?.let { chooser.putExtra(Intent.EXTRA_EXCLUDE_COMPONENTS, it.toTypedArray()) }
                activity.startActivity(chooser)
                invoke.resolve()
            } catch (e: Exception) {
                invoke.reject("Couldn't open the share sheet: ${e.message}")
            }
        }
    }

    // A chunk (base64) of a message's media the web layer is about to share: the first starts a
    // new staged file, the rest (`file`) are appended to it. Resolves with the staged file's
    // name, for the next chunk and for share.
    @Command
    fun stageShareFile(invoke: Invoke) {
        val args = invoke.parseArgs(StageShareFileArgs::class.java)
        val data = args.data
        if (data == null) {
            invoke.reject("No data")
            return
        }
        CoroutineScope(Dispatchers.IO).launch {
            try {
                val bytes = Base64.decode(data, Base64.DEFAULT)
                val file = ShareOut.stage(ShareOut.root(activity.cacheDir), args.file, args.name, bytes)
                if (file == null) {
                    invoke.reject("Unknown staged file")
                } else {
                    invoke.resolve(JSObject().put("file", file))
                }
            } catch (e: Exception) {
                invoke.reject("Couldn't stage the file: ${e.message}")
            }
        }
    }

    // Resolves, which a shell older than it doesn't: the web layer asks once, to know whether the
    // message menu can offer Share for media (stageShareFile, and share with files).
    @Command
    fun canShareFiles(invoke: Invoke) {
        invoke.resolve()
    }

    // The window insets as last reported (MainActivity), for a WebView that starts listening after
    // they were sent. Empty until the activity has reported any. Insets aren't held back for
    // svelteReady (see triggerWindowInsets), so this answers before sign-in too.
    @Command
    fun getWindowInsets(invoke: Invoke) {
        invoke.resolve(OCPluginCompanion.lastWindowInsets ?: JSObject())
    }

    // The system font scale the page doesn't have yet: the WebView may already scale text by its
    // text zoom, so only the rest is reported. A change of font size restarts the activity (the
    // manifest doesn't handle fontScale itself), so the web layer reads it once.
    @Command
    fun getFontScale(invoke: Invoke) {
        activity.runOnUiThread {
            val textZoom = webView?.settings?.textZoom ?: 100
            val fontScale = activity.resources.configuration.fontScale
            val result = JSObject()
            result.put("scale", fontScale * 100.0 / textZoom.coerceAtLeast(1))
            invoke.resolve(result)
        }
    }

    // The status and navigation bars' icons: dark over a light theme, light over a dark one. The
    // app's theme can differ from the system's, which is all the activity knows (MainActivity), so
    // the WebView says which. Not held back for svelteReady: the signed-out start follows it too.
    @Command
    fun setSystemBarsStyle(invoke: Invoke) {
        val args = invoke.parseArgs(SetSystemBarsStyleArgs::class.java)
        activity.runOnUiThread {
            val controller = WindowCompat.getInsetsController(activity.window, activity.window.decorView)
            controller.isAppearanceLightStatusBars = args.darkIcons
            controller.isAppearanceLightNavigationBars = args.darkIcons
        }
        invoke.resolve()
    }

    // The language chosen in the app, which the shell's own text follows (AppLanguage)
    @Command
    fun setAppLanguage(invoke: Invoke) {
        val args = invoke.parseArgs(SetAppLanguageArgs::class.java)
        AppLanguage.set(activity, args.language)
        invoke.resolve()
    }

    // What Play offers this install, so a store build announces an update only
    // once it can be installed. Resolves without a versionCode when Play offers
    // nothing or cannot be asked; the caller treats both as no update.
    @Command
    fun getStoreUpdate(invoke: Invoke) {
        AppUpdateManagerFactory.create(activity).appUpdateInfo
            .addOnSuccessListener { info ->
                if (info.updateAvailability() == UpdateAvailability.UPDATE_AVAILABLE) {
                    invoke.resolve(JSObject().put("versionCode", info.availableVersionCode()))
                } else {
                    invoke.resolve(JSObject())
                }
            }
            .addOnFailureListener { e ->
                Log.w(LOG_TAG, "Play update check failed", e)
                invoke.resolve(JSObject())
            }
    }

    // Android 14 grants USE_FULL_SCREEN_INTENT by default only to calling and alarm apps.
    // Without it an incoming call on a locked phone rings as a heads-up notification
    // instead of the full-screen ring. Always granted below 14.
    @Command
    fun canUseFullScreenIntent(invoke: Invoke) {
        val granted = Build.VERSION.SDK_INT < Build.VERSION_CODES.UPSIDE_DOWN_CAKE ||
            activity.getSystemService(NotificationManager::class.java).canUseFullScreenIntent()
        invoke.resolve(JSObject().put("granted", granted))
    }

    // The system page where the user grants it; there is no runtime prompt for it.
    @Command
    fun openFullScreenIntentSettings(invoke: Invoke) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            try {
                activity.startActivity(
                    Intent(
                        Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT,
                        Uri.parse("package:${activity.packageName}")
                    )
                )
            } catch (e: Exception) {
                Log.w(LOG_TAG, "Couldn't open the full-screen intent settings", e)
            }
        }
        invoke.resolve()
    }

    @Command
    fun showNotification(invoke: Invoke) {
        ShowNotification(activity).handler(invoke)
    }

    @Command
    fun svelteReady(invoke: Invoke) {
        SvelteReady(activity).handler(invoke)
        OCPluginCompanion.flushQueuedEvents()
    }

    @Command
    fun releaseNotifications(invoke: Invoke) {
        ReleaseNotifications(activity).handler(invoke)
    }

    @Command
    fun clearAllNotifications(invoke: Invoke) {
        ClearAllNotifications(activity).handler(invoke)
    }

    @Command
    fun deleteFcmToken(invoke: Invoke) {
        DeleteFcmToken().handler(invoke)
    }

    @Command
    fun minimizeApp(invoke: Invoke) {
        MinimizeApp(activity).handler(invoke)
    }

    @Command
    fun restartApp(invoke: Invoke) {
        RestartApp(activity).handler(invoke)
    }

    @Command
    fun loadRecentMedia(invoke: Invoke) {
        val media = LoadRecentMedia(activity)
        if (media.checkPermissionGranted()) {
            media.handler(invoke)
        } else {
            // Save the intent reference, so that we can use it once we get a response from the
            // permission request within the Main activity. At that point we call the
            // OCPluginCompanion.resolvePermissionsGranted function.
            OCPluginCompanion.pendingMediaInvoke = invoke
            media.askForPermission()
        }
    }

    @Command
    fun enableViewportResize(invoke: Invoke) {
        ViewportResize(activity).enable(invoke)
    }

    @Command
    fun disableViewportResize(invoke: Invoke) {
        ViewportResize(activity).disable(invoke)
    }

    @Command
    fun updateChatShortcuts(invoke: Invoke) {
        UpdateChatShortcuts(activity).handler(invoke)
    }

    @Command
    fun getPendingDeepLink(invoke: Invoke) {
        val url = OCPluginCompanion.pendingDeepLinkUrl
        OCPluginCompanion.pendingDeepLinkUrl = null
        if (url != null) {
            invoke.resolve(JSObject().put("url", url))
        } else {
            invoke.resolve(JSObject())
        }
    }

    // Crashes, ANRs and kills since the last call (NativeExitReports), for the web layer to send to
    // Rollbar. Each is handed out once.
    @Command
    fun takeNativeExitReports(invoke: Invoke) {
        thread {
            val reports = JSArray()
            NativeExitReports.take(activity).forEach { reports.put(it) }
            invoke.resolve(JSObject().put("reports", reports))
        }
    }

    @Command
    fun getPendingNotificationTap(invoke: Invoke) {
        val payload = OCPluginCompanion.pendingNotificationTap
        OCPluginCompanion.pendingNotificationTap = null
        if (payload != null) {
            invoke.resolve(JSObject().put("payload", payload))
        } else {
            invoke.resolve(JSObject())
        }
    }

    @Command
    fun getPendingCallAction(invoke: Invoke) {
        val payload = OCPluginCompanion.takePendingCallAction()
        if (payload != null) {
            invoke.resolve(JSObject().put("payload", payload))
        } else {
            invoke.resolve(JSObject())
        }
    }

    @Command
    fun callRingHandled(invoke: Invoke) {
        val args = invoke.parseArgs(CallRingHandledArgs::class.java)
        args.messageId?.let { CallRinger.ringHandled(activity, it) }
        invoke.resolve()
    }

    @Command
    fun setCallConfig(invoke: Invoke) {
        val args = invoke.parseArgs(SetCallConfigArgs::class.java)
        CallConfig.set(activity, args.videoBridgeUrl)
        invoke.resolve()
    }

    // The web layer is in a call (joined or started).
    @Command
    fun callActive(invoke: Invoke) {
        val args = invoke.parseArgs(CallActiveArgs::class.java)
        val chatType = args.chatType
        val chatId = args.chatId
        val messageId = args.messageId
        if (chatType == null || chatId == null || messageId == null) {
            invoke.reject("chatType, chatId and messageId are required")
            return
        }
        val call = IncomingCall(
            id = CallId(CallChat(chatType, chatId, args.communityId), messageId),
            kind = if (args.video) CallKind.VIDEO else CallKind.AUDIO,
            started = System.currentTimeMillis(),
            title = args.title ?: "",
            callerName = null,
            avatarUrl = null,
        )
        CallSession.active(activity, call, args.video, activity.taskId)
        invoke.resolve()
    }

    // The in-app speaker control.
    @Command
    fun setCallSpeaker(invoke: Invoke) {
        val args = invoke.parseArgs(SetCallSpeakerArgs::class.java)
        CallSession.setSpeaker(activity, args.speaker)
        invoke.resolve()
    }

    // The new UI draws a video call: picture in picture is armed while it says so (N14).
    @Command
    fun setCallPip(invoke: Invoke) {
        val args = invoke.parseArgs(SetCallPipArgs::class.java)
        CallPip.request(activity, args.on)
        invoke.resolve()
    }

    // The in-app output menu's pick (N14): speaker, earpiece, wired or bluetooth.
    @Command
    fun setCallOutput(invoke: Invoke) {
        val args = invoke.parseArgs(SetCallOutputArgs::class.java)
        val route = CallOutputs.routeOf(args.route)
        if (route == null) {
            invoke.reject("Unknown output ${args.route}")
            return
        }
        CallSession.chooseOutput(route)
        invoke.resolve()
    }

    // The caller's ringback while a direct call rings out.
    @Command
    fun setCallRingback(invoke: Invoke) {
        val args = invoke.parseArgs(SetCallRingbackArgs::class.java)
        CallRingback.set(args.on)
        invoke.resolve()
    }

    // The bridge token that ends the active direct call for both sides, refreshed while
    // the call runs.
    @Command
    fun setCallEndToken(invoke: Invoke) {
        val args = invoke.parseArgs(SetCallEndTokenArgs::class.java)
        val chatType = args.chatType
        val chatId = args.chatId
        val messageId = args.messageId
        val token = args.token
        if (chatType == null || chatId == null || messageId == null || token == null) {
            invoke.reject("chatType, chatId, messageId and token are required")
            return
        }
        val kind = if (args.kind == "leave") CallSessionState.TeardownKind.LEAVE else CallSessionState.TeardownKind.END
        CallSession.setTeardown(CallId(CallChat(chatType, chatId, args.communityId), messageId), CallSessionState.Teardown(kind, token, args.sessionId))
        invoke.resolve()
    }

    // The web layer left the call.
    @Command
    fun callEnded(invoke: Invoke) {
        val args = invoke.parseArgs(CallEndedArgs::class.java)
        val chatType = args.chatType
        val chatId = args.chatId
        val messageId = args.messageId
        if (chatType == null || chatId == null || messageId == null) {
            invoke.reject("chatType, chatId and messageId are required")
            return
        }
        CallSession.ended(activity, CallId(CallChat(chatType, chatId, args.communityId), messageId))
        invoke.resolve()
    }
}

@InvokeArg
class ShareArgs {
    var text: String? = null
    var title: String? = null
    var files: List<ShareFileArg> = emptyList()
}

@InvokeArg
class ShareFileArg {
    // a staged file's name, as stageShareFile resolved with
    var file: String? = null
    var mimeType: String? = null
}

@InvokeArg
class StageShareFileArgs {
    // the staged file to append to; none for a file's first chunk
    var file: String? = null
    var name: String? = null
    var data: String? = null
}

@InvokeArg
class CallRingHandledArgs {
    var messageId: String? = null
}

@InvokeArg
class SetCallConfigArgs {
    var videoBridgeUrl: String? = null
}

@InvokeArg
class CallActiveArgs {
    var chatType: String? = null
    var chatId: String? = null
    var communityId: String? = null
    var messageId: String? = null
    var video: Boolean = false
    var title: String? = null
}

@InvokeArg
class HapticArgs {
    var style: String? = null
}

@InvokeArg
class SetAppLanguageArgs {
    var language: String? = null
}

@InvokeArg
class SetSystemBarsStyleArgs {
    var darkIcons: Boolean = false
}

@InvokeArg
class SetCallSpeakerArgs {
    var speaker: Boolean = false
}

@InvokeArg
class SetCallPipArgs {
    var on: Boolean = false
}

@InvokeArg
class SetCallOutputArgs {
    var route: String? = null
}

@InvokeArg
class SetCallRingbackArgs {
    var on: Boolean = false
}

@InvokeArg
class SetCallEndTokenArgs {
    var chatType: String? = null
    var chatId: String? = null
    var communityId: String? = null
    var messageId: String? = null
    var token: String? = null
    // "end" or "leave"
    var kind: String? = null
    // This device's Daily session, for a leave
    var sessionId: String? = null
}

@InvokeArg
class CallEndedArgs {
    var chatType: String? = null
    var chatId: String? = null
    var communityId: String? = null
    var messageId: String? = null
}

object OCPluginCompanion {

    // Indicates that the UI is ready!
    //
    // @Volatile: written by the SvelteReady command and read from the
    // notification-tap handler (see NotificationsManager) on a different thread;
    // without it the store-vs-trigger decision could read a stale value.
    @Volatile
    var svelteReady: Boolean = false

    // Allows the viewport to resize when keyboard pops up
    var viewportResizeEnabled: Boolean = true

    // FCM token cache!
    //
    // Creates cache for the FCM token.
    var fcmToken: String? = null

    // Deep link URL received during cold start (before the WebView was ready).
    // JS pulls this via getPendingDeepLink() once mounted. @Volatile: written on
    // the intent-handling thread, read on the command-invoke thread.
    @Volatile
    var pendingDeepLinkUrl: String? = null

    // Notification tap payload received before the WebView was ready. Taps are
    // NOT sent through the event queue in that case: the queue flushes the
    // moment svelteReady fires, which can beat the async listener registration
    // and silently drop the event. JS pulls this via getPendingNotificationTap()
    // once its listener is in place. @Volatile: written on the tap-handling
    // thread, read on the command-invoke thread.
    @Volatile
    var pendingNotificationTap: String? = null

    // A call answered from the native ring, or a call log redial, received before the
    // WebView was ready. Same rule as the tap above. Written only by CallRinger, which
    // only writes for a call it was ringing or a handle it minted; a launch intent never
    // carries it, so nothing outside this process can put a call here.
    @Volatile
    var pendingCallAction: String? = null

    // Cleared on read, so an answer is delivered once.
    @Synchronized
    fun takePendingCallAction(): String? {
        val payload = pendingCallAction
        pendingCallAction = null
        return payload
    }

    fun initFcmTokenCache() {
        FirebaseMessaging.getInstance().token.addOnCompleteListener { task ->
            if (!task.isSuccessful) {
                // Log.e(LOG_TAG, "Fetching FCM registration token failed", task.exception)
                return@addOnCompleteListener
            }

            // Get FCM token
            val token = task.result
            // Log.d(LOG_TAG, "FCM Token: $token")

            // Cache token locally so that we can query it!
            fcmToken = token
        }
    }

    // Cache new token
    //
    // Once the Firebase service reports a new token, we cache it, and send it to the UI.
    fun cacheNewFcmToken(token: String) {
        fcmToken = token
        triggerRef("fcm-token-refresh", JSObject().apply { put("fcmToken", token) })
        // Log.d(LOG_TAG, "FCM token refreshed: $token")
    }

    // Fire Svelte handled event
    //
    // We can use this function anywhere in our codebase to fire a JS event, that will get
    // handled by our Svelte code, and pass any data as JSON payload!
    var triggerRef: (event: String, payload: JSObject) -> Unit = { event, payload ->
        eventQueue.add(Pair(event, payload.toString()))
    }

    // The last window insets reported (MainActivity), which getWindowInsets answers with.
    var lastWindowInsets: JSObject? = null

    // The plugin, once loaded, which window insets go to straight away.
    private var pluginRef: OpenChatPlugin? = null

    // Window insets are the screen's state, not an intent like a deep link or a notification tap:
    // the UI needs them whether or not anyone is signed in, and svelteReady only comes once
    // someone is. So they skip the queue: sent at once to whoever listens, and kept for
    // getWindowInsets, which a listener that arrives later asks for the current ones.
    fun triggerWindowInsets(payload: JSObject) {
        lastWindowInsets = payload
        pluginRef?.trigger("window-inset-change", payload)
    }

    // The system back is a gesture for the screen showing, not an intent to keep: signed-out
    // screens need it before svelteReady (which only comes once someone is signed in), and a press
    // held back until then would replay on whatever shows after sign-in. So it skips the queue: sent
    // at once to whoever listens, and dropped when no one does.
    fun triggerBackPressed() {
        pluginRef?.trigger("back-pressed", JSObject())
    }

    fun setTriggerRef(plugin: OpenChatPlugin) {
        pluginRef = plugin
        triggerRef = { event, payload ->
            if (svelteReady) {
                Log.d(LOG_TAG, "FIRE EVENT: $event, $payload")
                plugin.trigger(event, payload)
            } else {
                Log.d(LOG_TAG, "ADD EVENT TO QUEUE: $event, $payload")
                eventQueue.add(Pair(event, payload.toString()))
            }
        }
    }

    // Events queue!
    //
    // This is a queue for any event that might have fired while the UI was initialising. The
    // queue is flushed when the Svelte code reports that it's ready to process events.
    var eventQueue = mutableListOf<Pair<String, String>>()

    fun flushQueuedEvents() {
        if (svelteReady) {
            // Log.d(LOG_TAG, "Flushing queued events")
            eventQueue.forEach { (event, payload) -> triggerRef(event, JSObject(payload)) }
            eventQueue.clear()
        } else {
            Log.e(LOG_TAG, "Svelte is not ready yet! Trying to flush queued events.")
        }
    }

    // Reference to the notification manager!
    //
    // Notifications manager is used to register new notifications, and cancel existing ones.
    // Initialised as singleton, to make it a bit more convenient to use.
    var notificationsManager: NotificationManager? = null

    fun getNotificationsManager(context: Context): NotificationManager {
        if (notificationsManager == null) {
            notificationsManager =
                    context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        }

        return notificationsManager!!
    }

    // Invoke for media permission request
    var pendingMediaInvoke: Invoke? = null

    // This function is called from MainActivity, and handles results of any permission requests.
    // Each permission request has a unique request code.
    fun resolvePermissionsGranted(activity: Activity, requestCode: Int, grantResults: IntArray) {
        when (requestCode) {
            PERM_CODE_GALLERY -> {
                if (pendingMediaInvoke != null) {
                    if (grantResults.firstOrNull() == PackageManager.PERMISSION_GRANTED) {
                        LoadRecentMedia(activity).handler(pendingMediaInvoke!!)
                    } else {
                        Log.d(LOG_TAG, "@@@ WARNING: Media permission denied!")

                        // Basically tell the UI that the permission was denied!
                        pendingMediaInvoke!!.resolve(
                                JSObject().put("permission", "denied").put("media", JSArray())
                        )
                    }
                } else {
                    Log.d(LOG_TAG, "@@@ ERROR: Media invoke not available!")
                }
            }
        }
    }
}
