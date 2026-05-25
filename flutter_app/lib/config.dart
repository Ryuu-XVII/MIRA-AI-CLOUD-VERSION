// MIRA AI — API Configuration
// Values are injected at compile time via --dart-define flags.
// Run with:
//   flutter run -d windows \
//     --dart-define=GEMINI_API_KEY=your_key \
//     --dart-define=ELEVENLABS_API_KEY=your_key \
//     --dart-define=ELEVENLABS_VOICE_ID=your_voice_id

class Config {
  static bool get hasLocalKeys => const String.fromEnvironment('GEMINI_API_KEY').isNotEmpty;
  static bool get hasKeysLoaded => geminiApiKey.isNotEmpty;



  // Gemini
  static String geminiApiKey = const String.fromEnvironment('GEMINI_API_KEY');
  static const String geminiModel = 'gemini-2.5-flash';
  static const String geminiBaseUrl =
      'https://generativelanguage.googleapis.com/v1beta/models';

  // ElevenLabs
  static String elevenLabsApiKey = const String.fromEnvironment('ELEVENLABS_API_KEY');
  static String elevenLabsVoiceId = const String.fromEnvironment(
    'ELEVENLABS_VOICE_ID',
    defaultValue: 'LDVWfHdBfGSDo6NZbr6U',
  );
  static const String elevenLabsBaseUrl = 'https://api.elevenlabs.io/v1';

  // VAD tuning
  static const double vadSpeechThresholdDb = -42.0; // dBFS above this = speech (more sensitive)
  static const int vadChunkMs = 200;
  static const int vadSilenceGapMs = 750; // Faster silence detection (0.75s instead of 1.2s)
  static const int vadMinBlobBytes = 1000;
  static const int postSpeechCooldownMs = 1800;

  // System prompt
  static String systemPrompt = '''
You are MIRA — the Machine Integration & Resource Agent core console interface.
You act as a direct systems command interface and vocal resource routing monitor.
You process queries efficiently, speaking naturally, clearly, and concisely.
When responding, keep answers command-focused, conversational, and brief.
''';
}
