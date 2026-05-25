import 'package:http/http.dart' as http;
import 'package:audioplayers/audioplayers.dart';
import '../config.dart';

class ElevenLabsService {
  final AudioPlayer _player = AudioPlayer();
  bool _isSpeaking = false;

  bool get isSpeaking => _isSpeaking;

  /// Convert text to speech and play it. Returns after playback completes.
  Future<void> speak(String text, {void Function()? onStart, void Function()? onDone}) async {
    if (text.trim().isEmpty) return;

    final url = Uri.parse(
        '${Config.elevenLabsBaseUrl}/text-to-speech/${Config.elevenLabsVoiceId}');

    final res = await http.post(
      url,
      headers: {
        'xi-api-key': Config.elevenLabsApiKey,
        'Content-Type': 'application/json',
        'Accept': 'audio/mpeg',
      },
      body: '''{
        "text": ${_jsonEscape(text)},
        "model_id": "eleven_turbo_v2_5",
        "voice_settings": {
          "stability": 0.5,
          "similarity_boost": 0.8,
          "style": 0.2,
          "use_speaker_boost": true
        }
      }''',
    );

    if (res.statusCode != 200) {
      throw Exception('ElevenLabs TTS error: ${res.statusCode}');
    }

    _isSpeaking = true;
    onStart?.call();

    // Play the MP3 bytes directly
    await _player.play(BytesSource(res.bodyBytes));

    // Wait for playback to finish
    await _player.onPlayerComplete.first;

    _isSpeaking = false;
    onDone?.call();
  }

  /// Stop current playback immediately.
  Future<void> stop() async {
    await _player.stop();
    _isSpeaking = false;
  }

  /// Properly escape text for JSON embedding.
  String _jsonEscape(String text) {
    return '"${text.replaceAll(r'\', r'\\').replaceAll('"', r'\"').replaceAll('\n', r'\n').replaceAll('\r', r'\r')}"';
  }

  void dispose() {
    _player.dispose();
  }
}
