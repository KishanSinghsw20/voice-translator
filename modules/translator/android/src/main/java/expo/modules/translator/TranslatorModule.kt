package expo.modules.translator

import android.content.Context
import android.media.AudioDeviceInfo
import android.media.AudioManager
import com.google.mlkit.common.model.DownloadConditions
import com.google.mlkit.common.model.RemoteModelManager
import com.google.mlkit.nl.translate.TranslateLanguage
import com.google.mlkit.nl.translate.TranslateRemoteModel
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

// 26 is TYPE_BLE_HEADSET, which has a name only from Android 12.
private val HEADPHONES = setOf(
  AudioDeviceInfo.TYPE_WIRED_HEADSET,
  AudioDeviceInfo.TYPE_WIRED_HEADPHONES,
  AudioDeviceInfo.TYPE_USB_HEADSET,
  AudioDeviceInfo.TYPE_BLUETOOTH_A2DP,
  26,
)

class TranslatorModule : Module() {
  // Loading a model is the slow part, so translators stay open while the app runs.
  private val translators = HashMap<String, Translator>()

  override fun definition() = ModuleDefinition {
    Name("Translator")

    AsyncFunction("downloadedModels") { promise: Promise ->
      RemoteModelManager.getInstance()
        .getDownloadedModels(TranslateRemoteModel::class.java)
        .addOnSuccessListener { models -> promise.resolve(models.map { it.language }) }
        .addOnFailureListener { promise.reject(TranslationFailedException(it)) }
    }

    AsyncFunction("downloadModel") { language: String, wifiOnly: Boolean, promise: Promise ->
      val conditions = DownloadConditions.Builder().apply { if (wifiOnly) requireWifi() }.build()
      RemoteModelManager.getInstance()
        .download(modelFor(language), conditions)
        .addOnSuccessListener { promise.resolve(null) }
        .addOnFailureListener { promise.reject(TranslationFailedException(it)) }
    }

    AsyncFunction("deleteModel") { language: String, promise: Promise ->
      RemoteModelManager.getInstance()
        .deleteDownloadedModel(modelFor(language))
        .addOnSuccessListener { promise.resolve(null) }
        .addOnFailureListener { promise.reject(TranslationFailedException(it)) }
    }

    // Never downloads by itself: the user may have allowed downloads on Wi-Fi only.
    AsyncFunction("translate") { text: String, source: String, target: String, promise: Promise ->
      translatorFor(source, target)
        .translate(text)
        .addOnSuccessListener { promise.resolve(it) }
        .addOnFailureListener { promise.reject(TranslationFailedException(it)) }
    }

    Function("headphonesConnected") {
      val audio = appContext.reactContext?.getSystemService(Context.AUDIO_SERVICE) as? AudioManager
      audio?.getDevices(AudioManager.GET_DEVICES_OUTPUTS)?.any { it.type in HEADPHONES } ?: false
    }

    OnDestroy {
      synchronized(translators) {
        translators.values.forEach { it.close() }
        translators.clear()
      }
    }
  }

  private fun modelFor(language: String): TranslateRemoteModel {
    val code = TranslateLanguage.fromLanguageTag(language) ?: throw UnsupportedLanguageException(language)
    return TranslateRemoteModel.Builder(code).build()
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
