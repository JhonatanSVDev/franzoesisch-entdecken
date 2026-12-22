package expo.modules.downloadkeepalive

import android.content.Intent
import android.util.Log
import androidx.core.content.ContextCompat
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * JS side: start / update / stop the foreground service that keeps the app process (and with it the
 * JavaScript download loop) alive while the learner uses other apps. Every call is best effort: if
 * Android refuses the service (e.g. started from the background), the download simply runs as before.
 */
class DownloadKeepAliveModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("DownloadKeepAlive")

    Function("start") { title: String, text: String, storedCount: Int, totalCount: Int ->
      sendToService(DownloadKeepAliveService.ACTION_SHOW, title, text, storedCount, totalCount, startAsForeground = true)
    }

    // If the service could not start (Android refuses it while the app is in the background), every
    // update tries again, so it starts as soon as she is back in the app.
    Function("update") { title: String, text: String, storedCount: Int, totalCount: Int ->
      val isRunning = DownloadKeepAliveService.isRunning
      sendToService(DownloadKeepAliveService.ACTION_SHOW, title, text, storedCount, totalCount, startAsForeground = !isRunning)
    }

    Function("stop") {
      val context = appContext.reactContext ?: return@Function false
      context.stopService(Intent(context, DownloadKeepAliveService::class.java))
      true
    }
  }

  private fun sendToService(action: String, title: String, text: String, storedCount: Int, totalCount: Int, startAsForeground: Boolean): Boolean {
    val context = appContext.reactContext ?: return false
    val serviceIntent = Intent(context, DownloadKeepAliveService::class.java).apply {
      this.action = action
      putExtra(DownloadKeepAliveService.EXTRA_TITLE, title)
      putExtra(DownloadKeepAliveService.EXTRA_TEXT, text)
      putExtra(DownloadKeepAliveService.EXTRA_STORED_COUNT, storedCount)
      putExtra(DownloadKeepAliveService.EXTRA_TOTAL_COUNT, totalCount)
    }
    return try {
      if (startAsForeground) ContextCompat.startForegroundService(context, serviceIntent) else context.startService(serviceIntent)
      true
    } catch (serviceError: Exception) {
      Log.w("DownloadKeepAlive", "Foreground service not started: ${serviceError.message}")
      false
    }
  }
}
