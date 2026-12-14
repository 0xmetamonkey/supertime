import AVFoundation
import ExpoModulesCore

public final class SupertimeAudioModule: Module {
  private var currentRoute: String = "earpiece"
  private var isCallActive: Bool = false

  private func applyRoute(route: String) -> Bool {
    #if os(iOS)
    let session = AVAudioSession.sharedInstance()
    do {
      try session.setCategory(
        .playAndRecord,
        mode: .voiceChat,
        options: [.allowBluetooth, .allowBluetoothA2DP]
      )
      try session.setActive(true)
      try session.overrideOutputAudioPort(route == "speaker" ? .speaker : .none)
      return true
    } catch {
      return false
    }
    #else
    return false
    #endif
  }

  private func deactivateSession() {
    #if os(iOS)
    let session = AVAudioSession.sharedInstance()
    do {
      try session.overrideOutputAudioPort(.none)
      try session.setActive(false, options: .notifyOthersOnDeactivation)
    } catch {}
    #endif
  }

  public func definition() -> ModuleDefinition {
    Name("SupertimeAudio")

    AsyncFunction("setAudioRouteAsync") { (route: String) -> Bool in
      self.currentRoute = (route == "speaker") ? "speaker" : "earpiece"
      return self.applyRoute(route: self.currentRoute)
    }

    AsyncFunction("setCallStateAsync") { (active: Bool, _isVideo: Bool) -> Bool in
      self.isCallActive = active
      if active {
        return self.applyRoute(route: self.currentRoute)
      }
      self.deactivateSession()
      return true
    }

    AsyncFunction("warmUpBluetoothAsync") { () -> Bool in
      #if os(iOS)
      let session = AVAudioSession.sharedInstance()
      let hasBt = session.availableInputs?.contains(where: {
        $0.portType == .bluetoothHFP || $0.portType == .bluetoothLE
      }) ?? false
      if hasBt && !self.isCallActive {
        return self.applyRoute(route: self.currentRoute)
      }
      return hasBt
      #else
      return false
      #endif
    }

    OnDestroy {
      self.isCallActive = false
      self.deactivateSession()
    }
  }
}
