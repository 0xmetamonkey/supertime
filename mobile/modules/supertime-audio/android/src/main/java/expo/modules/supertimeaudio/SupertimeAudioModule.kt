package expo.modules.supertimeaudio

import android.content.Context
import android.media.AudioAttributes
import android.media.AudioDeviceCallback
import android.media.AudioDeviceInfo
import android.media.AudioFocusRequest
import android.media.AudioManager
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.PowerManager
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class SupertimeAudioModule : Module() {
  private val mainHandler = Handler(Looper.getMainLooper())
  private var currentRoute: String = "earpiece"
  private var isCallActive: Boolean = false
  private var isBluetoothWarmupActive: Boolean = false
  private var wakeLock: PowerManager.WakeLock? = null
  private var audioFocusRequest: AudioFocusRequest? = null
  private var deviceCallback: AudioDeviceCallback? = null

  private val reassertRunnable = Runnable {
    if (isCallActive) {
      applyRouteOnMainThread(currentRoute)
    }
  }

  private val warmupTimeoutRunnable = Runnable {
    if (!isCallActive && isBluetoothWarmupActive) {
      isBluetoothWarmupActive = false
      resetAudioRouting()
    }
  }

  private fun getAudioManager(): AudioManager? {
    val context = appContext.reactContext ?: return null
    return context.getSystemService(Context.AUDIO_SERVICE) as? AudioManager
  }

  private fun hasBluetoothHeadset(am: AudioManager): Boolean {
    return try {
      val outputs = am.getDevices(AudioManager.GET_DEVICES_OUTPUTS)
      outputs.any {
        it.type == AudioDeviceInfo.TYPE_BLUETOOTH_SCO ||
          it.type == AudioDeviceInfo.TYPE_BLUETOOTH_A2DP ||
          (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S &&
            it.type == AudioDeviceInfo.TYPE_BLE_HEADSET)
      }
    } catch (_: Throwable) {
      false
    }
  }

  private fun registerDeviceCallback(am: AudioManager) {
    if (deviceCallback != null) return
    val callback = object : AudioDeviceCallback() {
      override fun onAudioDevicesAdded(addedDevices: Array<out AudioDeviceInfo>?) {
        if (isCallActive) {
          applyRouteOnMainThread(currentRoute)
        }
      }

      override fun onAudioDevicesRemoved(removedDevices: Array<out AudioDeviceInfo>?) {
        if (isCallActive) {
          applyRouteOnMainThread(currentRoute)
        }
      }
    }
    deviceCallback = callback
    try {
      am.registerAudioDeviceCallback(callback, mainHandler)
    } catch (_: Throwable) {
      deviceCallback = null
    }
  }

  private fun unregisterDeviceCallback(am: AudioManager) {
    val callback = deviceCallback ?: return
    deviceCallback = null
    try {
      am.unregisterAudioDeviceCallback(callback)
    } catch (_: Throwable) {}
  }

  @Suppress("DEPRECATION")
  private fun startBluetoothScoSafe(am: AudioManager) {
    try {
      if (!am.isBluetoothScoOn) {
        am.startBluetoothSco()
        am.isBluetoothScoOn = true
      }
    } catch (_: Throwable) {}
  }

  @Suppress("DEPRECATION")
  private fun stopBluetoothScoSafe(am: AudioManager) {
    try {
      if (am.isBluetoothScoOn) {
        am.isBluetoothScoOn = false
        am.stopBluetoothSco()
      }
    } catch (_: Throwable) {}
  }

  private fun acquireWakeLock() {
    val context = appContext.reactContext ?: return
    try {
      if (wakeLock == null) {
        val pm = context.getSystemService(Context.POWER_SERVICE) as? PowerManager
        wakeLock = pm?.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "Supertime::CallAudioWakeLock")
        wakeLock?.setReferenceCounted(false)
      }
      if (wakeLock?.isHeld == false) {
        wakeLock?.acquire(2 * 60 * 60 * 1000L) // 2h safety cap
      }
    } catch (_: Throwable) {}
  }

  private fun releaseWakeLock() {
    try {
      if (wakeLock?.isHeld == true) {
        wakeLock?.release()
      }
    } catch (_: Throwable) {}
  }

  private fun requestCallAudioFocus(am: AudioManager) {
    try {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        if (audioFocusRequest == null) {
          val attrs = AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_VOICE_COMMUNICATION)
            .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
            .build()
          audioFocusRequest = AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT)
            .setAudioAttributes(attrs)
            .setAcceptsDelayedFocusGain(true)
            .build()
        }
        audioFocusRequest?.let { am.requestAudioFocus(it) }
      } else {
        @Suppress("DEPRECATION")
        am.requestAudioFocus(null, AudioManager.STREAM_VOICE_CALL, AudioManager.AUDIOFOCUS_GAIN_TRANSIENT)
      }
    } catch (_: Throwable) {}
  }

  private fun abandonCallAudioFocus(am: AudioManager) {
    try {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        audioFocusRequest?.let { am.abandonAudioFocusRequest(it) }
      } else {
        @Suppress("DEPRECATION")
        am.abandonAudioFocus(null)
      }
    } catch (_: Throwable) {}
  }

  @Suppress("DEPRECATION")
  private fun applyRouteOnMainThread(route: String): Boolean {
    val am = getAudioManager() ?: return false
    val wantSpeaker = route == "speaker"

    return try {
      am.mode = AudioManager.MODE_IN_COMMUNICATION

      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
        val devices = am.availableCommunicationDevices
        val targetDevice: AudioDeviceInfo? = if (wantSpeaker) {
          stopBluetoothScoSafe(am)
          devices.firstOrNull { it.type == AudioDeviceInfo.TYPE_BUILTIN_SPEAKER }
        } else {
          // Prefer connected Bluetooth/wired headset before falling back to internal earpiece
          devices.firstOrNull {
            it.type == AudioDeviceInfo.TYPE_BLE_HEADSET ||
              it.type == AudioDeviceInfo.TYPE_BLUETOOTH_SCO ||
              it.type == AudioDeviceInfo.TYPE_WIRED_HEADSET ||
              it.type == AudioDeviceInfo.TYPE_USB_HEADSET
          } ?: devices.firstOrNull { it.type == AudioDeviceInfo.TYPE_BUILTIN_EARPIECE }
        }

        if (targetDevice != null) {
          am.setCommunicationDevice(targetDevice)
          if (targetDevice.type == AudioDeviceInfo.TYPE_BLUETOOTH_SCO) {
            startBluetoothScoSafe(am)
          }
        }
        am.isSpeakerphoneOn = wantSpeaker
      } else {
        if (!wantSpeaker && hasBluetoothHeadset(am)) {
          am.isSpeakerphoneOn = false
          startBluetoothScoSafe(am)
        } else {
          stopBluetoothScoSafe(am)
          am.isSpeakerphoneOn = wantSpeaker
        }
      }

      true
    } catch (_: Throwable) {
      false
    }
  }

  private fun scheduleChromiumGuard() {
    mainHandler.removeCallbacks(reassertRunnable)
    // Chromium WebRTC ADM sets speakerphone on ~200-800ms after stream start; re-assert earpiece.
    mainHandler.postDelayed(reassertRunnable, 250L)
    mainHandler.postDelayed(reassertRunnable, 900L)
  }

  @Suppress("DEPRECATION")
  private fun resetAudioRouting() {
    mainHandler.removeCallbacks(reassertRunnable)
    mainHandler.removeCallbacks(warmupTimeoutRunnable)
    isBluetoothWarmupActive = false
    releaseWakeLock()
    val am = getAudioManager() ?: return
    unregisterDeviceCallback(am)
    try {
      stopBluetoothScoSafe(am)
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
        am.clearCommunicationDevice()
      }
      am.isSpeakerphoneOn = false
      am.mode = AudioManager.MODE_NORMAL
      abandonCallAudioFocus(am)
    } catch (_: Throwable) {}
  }

  override fun definition() = ModuleDefinition {
    Name("SupertimeAudio")

    AsyncFunction("setAudioRouteAsync") { route: String ->
      currentRoute = if (route == "speaker") "speaker" else "earpiece"
      var result = false
      mainHandler.post {
        result = applyRouteOnMainThread(currentRoute)
        if (isCallActive && currentRoute == "earpiece") {
          scheduleChromiumGuard()
        }
      }
      if (Looper.myLooper() == Looper.getMainLooper()) {
        result = applyRouteOnMainThread(currentRoute)
      } else {
        result = true
      }
      result
    }

    AsyncFunction("setCallStateAsync") { active: Boolean, _isVideo: Boolean ->
      isCallActive = active
      mainHandler.removeCallbacks(warmupTimeoutRunnable)
      isBluetoothWarmupActive = false
      mainHandler.post {
        if (active) {
          acquireWakeLock()
          getAudioManager()?.let {
            requestCallAudioFocus(it)
            registerDeviceCallback(it)
          }
          applyRouteOnMainThread(currentRoute)
          if (currentRoute == "earpiece") {
            scheduleChromiumGuard()
          }
        } else {
          resetAudioRouting()
        }
      }
      true
    }

    AsyncFunction("warmUpBluetoothAsync") {
      val am = getAudioManager() ?: return@AsyncFunction false
      if (isCallActive || !hasBluetoothHeadset(am)) {
        return@AsyncFunction false
      }
      isBluetoothWarmupActive = true
      mainHandler.removeCallbacks(warmupTimeoutRunnable)
      mainHandler.post {
        if (!isCallActive) {
          applyRouteOnMainThread("earpiece")
          mainHandler.postDelayed(warmupTimeoutRunnable, 6000L)
        }
      }
      true
    }

    OnDestroy {
      isCallActive = false
      resetAudioRouting()
    }
  }
}
