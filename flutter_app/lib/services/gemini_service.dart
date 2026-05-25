import 'dart:convert';
import 'package:http/http.dart' as http;
import '../config.dart';

class GeminiResponse {
  final String transcript;
  final String reply;
  GeminiResponse({required this.transcript, required this.reply});
}

class GeminiService {
  final List<Map<String, dynamic>> _history = [];

  /// Transcribe audio bytes (webm/wav/etc) to text using Gemini multimodal.
  Future<String> transcribe(List<int> audioBytes, String mimeType) async {
    final base64Audio = base64Encode(audioBytes);

    final body = {
      'contents': [
        {
          'parts': [
            {
              'inlineData': {
                'mimeType': mimeType,
                'data': base64Audio,
              }
            },
            {
              'text':
                  'Transcribe the speech in this audio clip. Return ONLY the spoken words, nothing else. If there is no speech or only silence, return an empty string.'
            }
          ]
        }
      ],
      'generationConfig': {
        'temperature': 0.0,
        'maxOutputTokens': 1024,
      }
    };

    final url = Uri.parse(
        '${Config.geminiBaseUrl}/${Config.geminiModel}:generateContent?key=${Config.geminiApiKey}');

    final res = await http.post(url,
        headers: {'Content-Type': 'application/json'},
        body: jsonEncode(body));

    if (res.statusCode == 429) {
      throw Exception('Gemini API Quota Exceeded (HTTP 429). Please wait a moment before speaking again.');
    }
    if (res.statusCode != 200) {
      throw Exception('Gemini transcription error: ${res.statusCode} ${res.body}');
    }

    final data = jsonDecode(res.body) as Map<String, dynamic>;
    final text = data['candidates']?[0]?['content']?['parts']?[0]?['text'] as String? ?? '';
    return text.trim();
  }

  /// Sends the audio bytes directly into the chat history, and gets BOTH the transcript
  /// and conversational reply in a SINGLE API call.
  Future<GeminiResponse> chatMultimodal(List<int> audioBytes, String mimeType) async {
    final base64Audio = base64Encode(audioBytes);

    // 1. Add user turn with the audio data to history
    _history.add({
      'role': 'user',
      'parts': [
        {
          'inlineData': {
            'mimeType': mimeType,
            'data': base64Audio,
          }
        }
      ]
    });

    // 2. Build structured request using JSON Schema
    final body = {
      'system_instruction': {
        'parts': [
          {
            'text': '${Config.systemPrompt}\n\n'
                'You must analyze the user\'s audio input. '
                'You are required to reply to the user\'s input AND provide the transcription of their spoken words in JSON format.'
          }
        ]
      },
      'contents': _history,
      'generationConfig': {
        'responseMimeType': 'application/json',
        'responseSchema': {
          'type': 'OBJECT',
          'properties': {
            'transcript': {
              'type': 'STRING',
              'description': 'The exact transcription of the user\'s speech in the audio. Return an empty string if there is only silence, noise, or no spoken words.'
            },
            'reply': {
              'type': 'STRING',
              'description': 'Your direct, confident and brief assistant response to the user\'s spoken query.'
            }
          },
          'required': ['transcript', 'reply']
        },
        'temperature': 0.7,
        'maxOutputTokens': 2048,
      }
    };

    final url = Uri.parse(
        '${Config.geminiBaseUrl}/${Config.geminiModel}:generateContent?key=${Config.geminiApiKey}');

    final res = await http.post(url,
        headers: {'Content-Type': 'application/json'},
        body: jsonEncode(body));

    if (res.statusCode == 429) {
      _history.removeLast();
      throw Exception('Gemini API Quota Exceeded (HTTP 429). Please wait a moment before speaking again.');
    }
    if (res.statusCode != 200) {
      // Rollback history turn if the network request fails
      _history.removeLast();
      throw Exception('Gemini multimodal chat error: ${res.statusCode} ${res.body}');
    }

    final data = jsonDecode(res.body) as Map<String, dynamic>;
    final jsonText = data['candidates']?[0]?['content']?['parts']?[0]?['text'] as String? ?? '';

    // 3. Parse JSON response fields
    final parsed = jsonDecode(jsonText.trim()) as Map<String, dynamic>;
    final transcript = (parsed['transcript'] as String? ?? '').trim();
    final reply = (parsed['reply'] as String? ?? '').trim();

    // 4. Optimize History: Replace the heavy base64 audio turn with the light text transcript
    _history.removeLast();
    if (transcript.isNotEmpty) {
      _history.add({
        'role': 'user',
        'parts': [
          {'text': transcript}
        ]
      });

      // Add model's reply
      _history.add({
        'role': 'model',
        'parts': [
          {'text': reply}
        ]
      });
    }

    return GeminiResponse(transcript: transcript, reply: reply);
  }

  /// Send a user message and get Mira's reply.
  /// Maintains conversation history for context.
  Future<String> chat(String userMessage) async {
    _history.add({
      'role': 'user',
      'parts': [
        {'text': userMessage}
      ]
    });

    final body = {
      'system_instruction': {
        'parts': [
          {'text': Config.systemPrompt}
        ]
      },
      'contents': _history,
      'generationConfig': {
        'temperature': 0.9,
        'maxOutputTokens': 2048,
      }
    };

    final url = Uri.parse(
        '${Config.geminiBaseUrl}/${Config.geminiModel}:generateContent?key=${Config.geminiApiKey}');

    final res = await http.post(url,
        headers: {'Content-Type': 'application/json'},
        body: jsonEncode(body));

    if (res.statusCode == 429) {
      _history.removeLast();
      throw Exception('Gemini API Quota Exceeded (HTTP 429). Please wait a moment before trying again.');
    }
    if (res.statusCode != 200) {
      throw Exception('Gemini chat error: ${res.statusCode} ${res.body}');
    }

    final data = jsonDecode(res.body) as Map<String, dynamic>;
    final reply = data['candidates']?[0]?['content']?['parts']?[0]?['text'] as String? ?? '';

    _history.add({
      'role': 'model',
      'parts': [
        {'text': reply}
      ]
    });

    return reply.trim();
  }

  /// Clear conversation history.
  void clearHistory() => _history.clear();

  /// Get the current conversation history.
  List<Map<String, dynamic>> get history => _history;

  /// Load a stored conversation history.
  void setHistory(List<Map<String, dynamic>> newHistory) {
    _history.clear();
    _history.addAll(newHistory);
  }

  /// Greet the user on first launch.
  Future<String> getGreeting() async {
    return chat('Hello! Introduce yourself briefly in one sentence.');
  }
}
