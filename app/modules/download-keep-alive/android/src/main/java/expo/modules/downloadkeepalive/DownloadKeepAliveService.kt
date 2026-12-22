package expo.modules.downloadkeepalive

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import android.os.PowerManager
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat

/**
 * Foreground service (type dataSync) that only shows the progress notification «Lektionen werden
 * geladen …». While it runs, Android keeps the app process and its network access, so the download
 * in JavaScript goes on when the learner switches to another app or turns the screen off.
 */
class DownloadKeepAliveService : Service() {
  companion object {
    const val ACTION_SHOW = "expo.modules.downloadkeepalive.SHOW"
    const val EXTRA_TITLE = "title"
    const val EXTRA_TEXT = "text"
    const val EXTRA_STORED_COUNT = "storedCount"
    const val EXTRA_TOTAL_COUNT = "totalCount"
    private const val CHANNEL_ID = "lesson-download"
    private const val CHANNEL_NAME = "Lektionen laden"
    private const val NOTIFICATION_ID = 4711
    /** Safety net: the wake lock is released after this time even if JavaScript never calls stop(). */
    private const val WAKE_LOCK_TIMEOUT_MILLISECONDS = 60L * 60L * 1000L

    @Volatile
    var isRunning = false
      private set
  }

  private var wakeLock: PowerManager.WakeLock? = null

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    val notification = buildNotification(
      intent?.getStringExtra(EXTRA_TITLE) ?: "",
      intent?.getStringExtra(EXTRA_TEXT) ?: "",
      intent?.getIntExtra(EXTRA_STORED_COUNT, 0) ?: 0,
      intent?.getIntExtra(EXTRA_TOTAL_COUNT, 0) ?: 0,
    )
    try {
      val serviceType = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC else 0
      ServiceCompat.startForeground(this, NOTIFICATION_ID, notification, serviceType)
    } catch (startError: Exception) {
      stopSelf()
      return START_NOT_STICKY
    }
    isRunning = true
    acquireWakeLock()
    return START_NOT_STICKY
  }

  /** Android 15 limits dataSync services (6 h a day): then the download continues only in the foreground. */
  override fun onTimeout(startId: Int, foregroundServiceType: Int) {
    stopSelf()
  }

  override fun onDestroy() {
    isRunning = false
    wakeLock?.let { if (it.isHeld) it.release() }
    wakeLock = null
    super.onDestroy()
  }

  private fun acquireWakeLock() {
    if (wakeLock?.isHeld == true) return
    val powerManager = getSystemService(Context.POWER_SERVICE) as PowerManager
    wakeLock = powerManager.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "FranzoesischEntdecken:LessonDownload").apply {
      setReferenceCounted(false)
      acquire(WAKE_LOCK_TIMEOUT_MILLISECONDS)
    }
  }

  private fun buildNotification(title: String, text: String, storedCount: Int, totalCount: Int): Notification {
    val notificationManager = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && notificationManager.getNotificationChannel(CHANNEL_ID) == null) {
      notificationManager.createNotificationChannel(NotificationChannel(CHANNEL_ID, CHANNEL_NAME, NotificationManager.IMPORTANCE_LOW))
    }
    val openAppIntent = packageManager.getLaunchIntentForPackage(packageName)?.let { launchIntent ->
      PendingIntent.getActivity(this, 0, launchIntent, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
    }
    return NotificationCompat.Builder(this, CHANNEL_ID)
      .setSmallIcon(android.R.drawable.stat_sys_download)
      .setContentTitle(title)
      .setContentText(text)
      .setProgress(totalCount, storedCount.coerceIn(0, totalCount.coerceAtLeast(0)), totalCount <= 0)
      .setOngoing(true)
      .setOnlyAlertOnce(true)
      .setSilent(true)
      .setCategory(NotificationCompat.CATEGORY_PROGRESS)
      .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE)
      .apply { if (openAppIntent != null) setContentIntent(openAppIntent) }
      .build()
  }
}
