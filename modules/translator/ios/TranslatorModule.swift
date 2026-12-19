import AVFAudio
import ExpoModulesCore
import MLKitCommon
import MLKitTranslate

internal final class UnsupportedLanguageException: GenericException<String> {
  override var reason: String {
    "Translation is not available for \"\(param)\""
  }
}

internal final class TranslationFailedException: GenericException<String> {
  override var reason: String {
    param
  }
}

public final class TranslatorModule: Module {
  // Loading a model is the slow part, so translators stay alive while the app runs.
  private var translators: [String: Translator] = [:]
  private let lock = NSLock()
  /// Used on the main queue only.
  private var downloads: [String: [Promise]] = [:]
  private var observers: [NSObjectProtocol] = []

  public func definition() -> ModuleDefinition {
    Name("Translator")

    OnCreate {
      let center = NotificationCenter.default
      self.observers = [
        center.addObserver(
          forName: .mlkitModelDownloadDidSucceed, object: nil, queue: .main
        ) { [weak self] in self?.finishDownload($0, error: nil) },
        center.addObserver(
          forName: .mlkitModelDownloadDidFail, object: nil, queue: .main
        ) { [weak self] in
          let error = $0.userInfo?[ModelDownloadUserInfoKey.error.rawValue] as? NSError
          self?.finishDownload($0, error: error?.localizedDescription ?? "Download failed")
        },
      ]
    }

    OnDestroy {
      self.observers.forEach { NotificationCenter.default.removeObserver($0) }
    }

    AsyncFunction("downloadedModels") { () -> [String] in
      ModelManager.modelManager().downloadedTranslateModels.map { $0.language.rawValue }
    }

    AsyncFunction("downloadModel") { (language: String, wifiOnly: Bool, promise: Promise) in
      let model = try self.model(for: language)
      if ModelManager.modelManager().isModelDownloaded(model) {
        promise.resolve(nil)
        return
      }
      self.downloads[language, default: []].append(promise)
      ModelManager.modelManager().download(
        model,
        conditions: ModelDownloadConditions(
          allowsCellularAccess: !wifiOnly, allowsBackgroundDownloading: true))
    }.runOnQueue(.main)

    AsyncFunction("deleteModel") { (language: String, promise: Promise) in
      ModelManager.modelManager().deleteDownloadedModel(try self.model(for: language)) { error in
        if let error {
          promise.reject(TranslationFailedException(error.localizedDescription))
        } else {
          promise.resolve(nil)
        }
      }
    }

    // Never downloads by itself: the user may have allowed downloads on Wi-Fi only.
    AsyncFunction("translate") { (text: String, source: String, target: String, promise: Promise) in
      try self.translator(from: source, to: target).translate(text) { translated, error in
        if let translated {
          promise.resolve(translated)
        } else {
          promise.reject(
            TranslationFailedException(error?.localizedDescription ?? "Translation failed"))
        }
      }
    }

    Function("headphonesConnected") { () -> Bool in
      let ports: [AVAudioSession.Port] = [.headphones, .bluetoothA2DP, .bluetoothLE, .bluetoothHFP]
      return AVAudioSession.sharedInstance().currentRoute.outputs.contains {
        ports.contains($0.portType)
      }
    }
  }

  private func finishDownload(_ notification: Notification, error: String?) {
    guard
      let model = notification.userInfo?[ModelDownloadUserInfoKey.remoteModel.rawValue]
        as? TranslateRemoteModel
    else { return }
    for promise in downloads.removeValue(forKey: model.language.rawValue) ?? [] {
      if let error {
        promise.reject(TranslationFailedException(error))
      } else {
        promise.resolve(nil)
      }
    }
  }

  private func model(for language: String) throws -> TranslateRemoteModel {
    let code = TranslateLanguage(rawValue: language)
    guard TranslateLanguage.allLanguages().contains(code) else {
      throw UnsupportedLanguageException(language)
    }
    return TranslateRemoteModel.translateRemoteModel(language: code)
  }

  private func translator(from source: String, to target: String) throws -> Translator {
    let supported = TranslateLanguage.allLanguages()
    let from = TranslateLanguage(rawValue: source)
    let to = TranslateLanguage(rawValue: target)
    guard supported.contains(from) else { throw UnsupportedLanguageException(source) }
    guard supported.contains(to) else { throw UnsupportedLanguageException(target) }

    lock.lock()
    defer { lock.unlock() }
    let key = "\(source)-\(target)"
    if let existing = translators[key] {
      return existing
    }
    let created = Translator.translator(
      options: TranslatorOptions(sourceLanguage: from, targetLanguage: to))
    translators[key] = created
    return created
  }
}
