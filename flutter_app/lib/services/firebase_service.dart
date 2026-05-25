import 'dart:convert';
import 'package:http/http.dart' as http;

class FirebaseService {
  static const String projectId = 'gen-lang-client-0895523105';
  static const String webApiKey = 'AIzaSyCfYP6ikKjhQjWk-DEjvKu-FX2UrFZsqp4';

  /// Sign in with Email and Password using Firebase Auth REST API.
  /// Returns a Map containing: 'idToken', 'localId' (UID), 'expiresIn'.
  Future<Map<String, dynamic>> signIn(String email, String password) async {
    final url = Uri.parse(
      'https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=$webApiKey',
    );

    final body = jsonEncode({
      'email': email,
      'password': password,
      'returnSecureToken': true,
    });

    final res = await http.post(
      url,
      headers: {'Content-Type': 'application/json'},
      body: body,
    );

    if (res.statusCode != 200) {
      final data = jsonDecode(res.body);
      final errMsg = data['error']?['message'] ?? 'Authentication failed';
      throw Exception(errMsg);
    }

    return jsonDecode(res.body) as Map<String, dynamic>;
  }

  /// Register a new user with Email and Password using Firebase Auth REST API.
  Future<Map<String, dynamic>> signUp(String email, String password) async {
    final url = Uri.parse(
      'https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=$webApiKey',
    );

    final body = jsonEncode({
      'email': email,
      'password': password,
      'returnSecureToken': true,
    });

    final res = await http.post(
      url,
      headers: {'Content-Type': 'application/json'},
      body: body,
    );

    if (res.statusCode != 200) {
      final data = jsonDecode(res.body);
      final errMsg = data['error']?['message'] ?? 'Registration failed';
      throw Exception(errMsg);
    }

    return jsonDecode(res.body) as Map<String, dynamic>;
  }

  /// Retrieve the Gemini and ElevenLabs API keys from Cloud Firestore for the given UID.
  Future<Map<String, String>> fetchKeys(String idToken, String uid) async {
    final url = Uri.parse(
      'https://firestore.googleapis.com/v1/projects/$projectId/databases/(default)/documents/users/$uid',
    );

    final res = await http.get(
      url,
      headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer $idToken',
      },
    );

    if (res.statusCode == 404) {
      throw Exception('Keys not found. Please sync your keys from a local .env configuration first.');
    } else if (res.statusCode != 200) {
      throw Exception('Error loading cloud keys: ${res.statusCode}');
    }

    final data = jsonDecode(res.body) as Map<String, dynamic>;
    final fields = data['fields'] as Map<String, dynamic>? ?? {};

    return {
      'geminiApiKey': fields['geminiApiKey']?['stringValue'] as String? ?? '',
      'elevenLabsApiKey': fields['elevenLabsApiKey']?['stringValue'] as String? ?? '',
      'elevenLabsVoiceId': fields['elevenLabsVoiceId']?['stringValue'] as String? ?? '',
      'systemPrompt': fields['systemPrompt']?['stringValue'] as String? ?? '',
      'chatHistory': fields['chatHistory']?['stringValue'] as String? ?? '',
    };
  }

  /// Securely upload the local Gemini and ElevenLabs API keys to Cloud Firestore for the given UID.
  Future<void> uploadKeys({
    required String idToken,
    required String uid,
    required String geminiKey,
    required String elevenLabsKey,
    required String voiceId,
    String? systemPrompt,
    String? chatHistory,
  }) async {
    final List<String> paths = [
      'geminiApiKey',
      'elevenLabsApiKey',
      'elevenLabsVoiceId'
    ];
    final Map<String, dynamic> fields = {
      'geminiApiKey': {'stringValue': geminiKey},
      'elevenLabsApiKey': {'stringValue': elevenLabsKey},
      'elevenLabsVoiceId': {'stringValue': voiceId},
    };

    if (systemPrompt != null) {
      paths.add('systemPrompt');
      fields['systemPrompt'] = {'stringValue': systemPrompt};
    }
    if (chatHistory != null) {
      paths.add('chatHistory');
      fields['chatHistory'] = {'stringValue': chatHistory};
    }

    final queryParams = paths.map((p) => 'updateMask.fieldPaths=$p').join('&');
    final url = Uri.parse(
      'https://firestore.googleapis.com/v1/projects/$projectId/databases/(default)/documents/users/$uid?$queryParams',
    );

    final body = jsonEncode({'fields': fields});

    final res = await http.patch(
      url,
      headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer $idToken',
      },
      body: body,
    );

    if (res.statusCode != 200) {
      throw Exception('Failed to sync keys to cloud: ${res.body}');
    }
  }
}
