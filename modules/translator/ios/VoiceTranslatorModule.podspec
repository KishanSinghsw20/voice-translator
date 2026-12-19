Pod::Spec.new do |s|
  # Not "Translator": that would clash with ML Kit's own Translator class.
  s.name           = 'VoiceTranslatorModule'
  s.version        = '1.0.0'
  s.summary        = 'On-device translation backed by Google ML Kit'
  s.description    = 'On-device translation backed by Google ML Kit'
  s.license        = 'MIT'
  s.author         = 'Voice Translator'
  s.homepage       = 'https://developers.google.com/ml-kit/language/translation'
  s.platforms      = { :ios => '16.4' }
  s.swift_version  = '5.9'
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  s.dependency 'GoogleMLKit/Translate', '9.0.0'
  s.dependency 'GoogleMLKit/LanguageID', '9.0.0'

  s.source_files = '**/*.{h,m,swift}'
  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES' }
end
