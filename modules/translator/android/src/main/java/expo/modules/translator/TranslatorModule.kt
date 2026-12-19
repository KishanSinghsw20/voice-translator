package expo.modules.translator

import com.google.mlkit.common.model.DownloadConditions
import com.google.mlkit.nl.languageid.LanguageIdentification
import com.google.mlkit.nl.translate.TranslateLanguage
import com.google.mlkit.nl.translate.Translation
import com.google.mlkit.nl.translate.Translator
import com.google.mlkit.nl.translate.TranslatorOptions
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

private class UnsupportedLanguageException(language: String) :
  CodedException("ERR_UNSUPPORTED_LANGUAGE", "Translation is not available for \"$language\"", null)

private class TranslationFailedException(cause: Throwable) :
  CodedException("ERR_TRANSLATION_FAILED", cause.message ?: "Translation failed", cause)

class TranslatorModule : Module() {
  // Loading a model is the slow part, so translators stay open while the app runs.
  private val translators = HashMap<String, Translator>()
  private val identifier = lazy { LanguageIdentification.getClient() }

  override fun definition() = ModuleDefinition {
    Name("Translator")

    AsyncFunction("prepare") { source: String, target: String, promise: Promise ->
      translatorFor(source, target)
        .downloadModelIfNeeded(DownloadConditions.Builder().build())
        .addOnSuccessListener { promise.resolve(null) }
        .addOnFailureListener { promise.reject(TranslationFailedException(it)) }
    }

    AsyncFunction("translate") { text: String, source: String, target: String, promise: Promise ->
      val translator = translatorFor(source, target)
      translator
        .downloadModelIfNeeded(DownloadConditions.Builder().build())
        .onSuccessTask { translator.translate(text) }
        .addOnSuccessListener { promise.resolve(it) }
        .addOnFailureListener { promise.reject(TranslationFailedException(it)) }
    }

    AsyncFunction("identify") { text: String, promise: Promise ->
      identifier.value
        .identifyLanguage(text)
        .addOnSuccessListener { promise.resolve(it) }
        .addOnFailureListener { promise.reject(TranslationFailedException(it)) }
    }

    OnDestroy {
      synchronized(translators) {
        translators.values.forEach { it.close() }
        translators.clear()
      }
      if (identifier.isInitialized()) {
        identifier.value.close()
      }
    }
  }

  private fun translatorFor(source: String, target: String): Translator {
    val from = TranslateLanguage.fromLanguageTag(source) ?: throw UnsupportedLanguageException(source)
    val to = TranslateLanguage.fromLanguageTag(target) ?: throw UnsupportedLanguageException(target)
    return synchronized(translators) {
      translators.getOrPut("$from-$to") {
        Translation.getClient(
          TranslatorOptions.Builder().setSourceLanguage(from).setTargetLanguage(to).build()
        )
      }
    }
  }
}
