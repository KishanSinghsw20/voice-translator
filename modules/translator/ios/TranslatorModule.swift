import ExpoModulesCore
import MLKitCommon
import MLKitLanguageID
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

  public func definition() -> ModuleDefinition {
    Name("Translator")

    AsyncFunction("prepare") { (source: String, target: String, promise: Promise) in
      let translator = try self.translator(from: source, to: target)
      translator.downloadModelIfNeeded(with: Self.downloadConditions) { error in
        if let error {
          promise.reject(TranslationFailedException(error.localizedDescription))
        } else {
          promise.resolve(nil)
        }
      }
    }

    AsyncFunction("translate") { (text: String, source: String, target: String, promise: Promise) in
      let translator = try self.translator(from: source, to: target)
      translator.downloadModelIfNeeded(with: Self.downloadConditions) { error in
        if let error {
          promise.reject(TranslationFailedException(error.localizedDescription))
          return
        }
        translator.translate(text) { translated, error in
          if let translated {
            promise.resolve(translated)
          } else {
            promise.reject(
              TranslationFailedException(error?.localizedDescription ?? "Translation failed"))
          }
        }
      }
    }

    AsyncFunction("identify") { (text: String, promise: Promise) in
      LanguageIdentification.languageIdentification().identifyLanguage(for: text) { code, error in
        if let error {
          promise.reject(TranslationFailedException(error.localizedDescription))
        } else {
          promise.resolve(code ?? "und")
        }
      }
    }
  }

  private static var downloadConditions: ModelDownloadConditions {
    ModelDownloadConditions(allowsCellularAccess: true, allowsBackgroundDownloading: true)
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
