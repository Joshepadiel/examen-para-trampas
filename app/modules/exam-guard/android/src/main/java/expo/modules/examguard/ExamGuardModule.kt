package expo.modules.examguard

import android.app.Activity
import android.app.ActivityManager
import android.content.ClipboardManager
import android.content.Context
import android.os.Build
import android.util.Log
import android.view.ViewTreeObserver
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

private const val TAG = "ExamGuard"
private const val FOCUS_EVENT = "onWindowFocusChange"

/**
 * Vigilancia nativa del examen en Android:
 *  - oculta ventanas flotantes de otras apps (Android 12+),
 *  - avisa cuando la ventana del examen pierde/recupera el foco
 *    (barra de notificaciones, burbujas, diálogos de otras apps, pantalla dividida),
 *  - dice si la app está en pantalla dividida,
 *  - fija la app en pantalla (screen pinning),
 *  - borra el portapapeles.
 */
class ExamGuardModule : Module() {
  private var focusListener: ViewTreeObserver.OnWindowFocusChangeListener? = null
  private var observedActivity: Activity? = null

  private fun activity(): Activity? = appContext.currentActivity

  private fun isMultiWindow(): Boolean {
    val a = activity() ?: return false
    return Build.VERSION.SDK_INT >= Build.VERSION_CODES.N && a.isInMultiWindowMode
  }

  private fun setHideOverlays(a: Activity, hide: Boolean) {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
      try {
        a.window.setHideOverlayWindows(hide)
      } catch (e: Throwable) {
        Log.w(TAG, "setHideOverlayWindows failed: ${e.message}")
      }
    }
  }

  private fun startGuard(): Boolean {
    val a = activity() ?: return false
    setHideOverlays(a, true)
    if (focusListener == null) {
      val listener = ViewTreeObserver.OnWindowFocusChangeListener { hasFocus ->
        try {
          sendEvent(FOCUS_EVENT, mapOf("hasFocus" to hasFocus, "multiWindow" to isMultiWindow()))
        } catch (e: Throwable) {
          Log.w(TAG, "sendEvent failed: ${e.message}")
        }
      }
      a.window.decorView.viewTreeObserver.addOnWindowFocusChangeListener(listener)
      focusListener = listener
      observedActivity = a
    }
    return true
  }

  private fun stopGuard() {
    val a = observedActivity
    val listener = focusListener
    if (a != null && listener != null) {
      val observer = a.window.decorView.viewTreeObserver
      if (observer.isAlive) observer.removeOnWindowFocusChangeListener(listener)
    }
    focusListener = null
    observedActivity = null
    activity()?.let { setHideOverlays(it, false) }
  }

  private fun lockTaskState(): Int {
    val ctx = appContext.reactContext ?: return 0
    val am = ctx.getSystemService(Context.ACTIVITY_SERVICE) as? ActivityManager ?: return 0
    return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) am.lockTaskModeState else 0
  }

  override fun definition() = ModuleDefinition {
    Name("ExamGuard")

    Events(FOCUS_EVENT)

    AsyncFunction("startGuard") {
      startGuard()
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("stopGuard") {
      stopGuard()
    }.runOnQueue(Queues.MAIN)

    Function("isInMultiWindowMode") {
      isMultiWindow()
    }

    /** 0 = no fijada, 1 = bloqueada por la escuela (kiosco), 2 = fijada por el alumno. */
    Function("getLockTaskState") {
      lockTaskState()
    }

    AsyncFunction("startLockTask") {
      val a = activity() ?: return@AsyncFunction false
      try {
        a.startLockTask()
        true
      } catch (e: Throwable) {
        Log.w(TAG, "startLockTask failed: ${e.message}")
        false
      }
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("stopLockTask") {
      val a = activity() ?: return@AsyncFunction false
      try {
        if (lockTaskState() != 0) a.stopLockTask()
        true
      } catch (e: Throwable) {
        Log.w(TAG, "stopLockTask failed: ${e.message}")
        false
      }
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("clearClipboard") {
      val ctx = appContext.reactContext ?: return@AsyncFunction false
      val cm = ctx.getSystemService(Context.CLIPBOARD_SERVICE) as? ClipboardManager ?: return@AsyncFunction false
      try {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
          cm.clearPrimaryClip()
        } else {
          cm.setPrimaryClip(android.content.ClipData.newPlainText("", ""))
        }
        true
      } catch (e: Throwable) {
        Log.w(TAG, "clearClipboard failed: ${e.message}")
        false
      }
    }.runOnQueue(Queues.MAIN)

    OnDestroy {
      try {
        stopGuard()
      } catch (e: Throwable) {
        Log.w(TAG, "OnDestroy cleanup failed: ${e.message}")
      }
    }
  }
}
