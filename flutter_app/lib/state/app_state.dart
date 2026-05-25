import 'dart:convert';
import 'package:flutter/foundation.dart';
import 'package:universal_io/io.dart';
import 'package:http/http.dart' as http;
import '../services/secure_storage_service.dart';
import '../config.dart';
import '../services/gemini_service.dart';
import '../services/elevenlabs_service.dart';
import '../services/voice_service.dart';
import '../services/firebase_service.dart';

enum AppStatus { idle, booting, listening, transcribing, thinking, speaking }

class Message {
  final String role; // 'user' | 'assistant' | 'system'
  final String content;
  final DateTime timestamp;
  Message({required this.role, required this.content})
      : timestamp = DateTime.now();
}

class AppState extends ChangeNotifier {
  AppStatus _status = AppStatus.idle;
  final List<Message> _messages = [];
  double _audioLevel = 0.0;
  bool _initialized = false;

  // Cloud Sync State
  bool _isAuthLoading = false;
  String? _authError;
  bool _isCloudSyncEnabled = false;
  String? _userEmail;
  String? _uid;
  String? _idToken;
  int _activeTurnId = 0; // Monotonically increasing counter to isolate user barge-in turns

  AppStatus get status => _status;
  List<Message> get messages => List.unmodifiable(_messages);
  double get audioLevel => _audioLevel;
  bool get initialized => _initialized;
  
  bool get isAuthLoading => _isAuthLoading;
  String? get authError => _authError;
  bool get isCloudSyncEnabled => _isCloudSyncEnabled;
  String? get userEmail => _userEmail;

  // Services
  final _gemini = GeminiService();
  final _elevenlabs = ElevenLabsService();
  final _voice = VoiceService();
  final _firebase = FirebaseService();
  final _secureStorage = SecureStorageService();

  void _setStatus(AppStatus s) {
    _status = s;
    notifyListeners();
  }

  void _addMessage(String role, String content) {
    _messages.add(Message(role: role, content: content));
    notifyListeners();
  }

  /// Initialize MIRA and start listening.
  Future<void> initialize() async {
    if (_initialized) return;

    // Check for credentials in secure vault for auto-login
    if (!Config.hasKeysLoaded && !_isCloudSyncEnabled) {
      try {
        final email = await _secureStorage.read(key: 'mira_email');
        final password = await _secureStorage.read(key: 'mira_password');
        if (email != null && password != null && email.isNotEmpty && password.isNotEmpty) {
          _setStatus(AppStatus.booting);
          _addMessage('system', 'Auto-logging in from secure vault...');
          final success = await loginAndFetchKeys(email, password);
          if (!success) {
            _setStatus(AppStatus.idle);
            _addMessage('system', 'Auto-login failed: $_authError');
            return;
          }
          return;
        }
      } catch (e) {
        print('[APP] Error reading secure storage: $e');
      }
    }

    _setStatus(AppStatus.booting);
    _addMessage('system', 'MIRA AI initializing...');

    // Wire VAD callbacks
    _voice.onStateChanged = (vadState) {
      switch (vadState) {
        case VadState.listening:
          if (_status != AppStatus.speaking) _setStatus(AppStatus.listening);
          break;
        case VadState.processing:
          _setStatus(AppStatus.transcribing);
          break;
        default:
          break;
      }
    };

    _voice.onSpeechReady = (filePath) async {
      await _handleSpeechFile(filePath);
    };

    _voice.onAmplitudeChanged = (level) {
      if (_status == AppStatus.listening) {
        _audioLevel = level;
        notifyListeners();
      } else if (_audioLevel != 0.0) {
        _audioLevel = 0.0;
        notifyListeners();
      }
    };

    // Start VAD loop
    _initialized = true;

    // Get greeting
    if (_gemini.history.isEmpty) {
      try {
        _setStatus(AppStatus.thinking);
        final greeting = await _gemini.getGreeting();
        _addMessage('assistant', greeting);
        _syncHistoryToCloud();
        await _speak(greeting);
      } catch (e) {
        String errMsg = e.toString();
        if (errMsg.startsWith('Exception: ')) {
          errMsg = errMsg.substring('Exception: '.length);
        }
        _addMessage('system', 'Error getting greeting: $errMsg');
      }
    } else {
      _addMessage('system', 'Welcome back! Memory and personality synchronized.');
      await _speak("Welcome back!");
    }

    await _voice.startListening();
  }

  Future<void> _handleSpeechFile(String filePath) async {
    // 1. Increment turn ID to isolate this new turn
    _activeTurnId++;
    final myTurnId = _activeTurnId;

    // 2. Barge-in check: If assistant is currently speaking or thinking, interrupt them!
    if (_status == AppStatus.speaking || _status == AppStatus.thinking) {
      print('[APP] Barge-in detected! Interrupting current voice/thought pipeline.');
      await cancelSpeech();
    }

    try {
      List<int> bytes;
      String mimeType;
      if (kIsWeb) {
        final res = await http.get(Uri.parse(filePath));
        bytes = res.bodyBytes;
        mimeType = 'audio/webm';
      } else {
        final file = File(filePath);
        bytes = await file.readAsBytes();
        await file.delete(); // clean up temp file
        mimeType = 'audio/mp4';
      }

      // Interruption check: Did the user speak again while we read the file?
      if (myTurnId != _activeTurnId) {
        print('[APP] Turn $myTurnId was interrupted before Gemini call.');
        return;
      }

      _setStatus(AppStatus.thinking);
      final result = await _gemini.chatMultimodal(bytes.toList(), mimeType);
      
      // Interruption check: Did the user speak again while Gemini was thinking?
      if (myTurnId != _activeTurnId) {
        print('[APP] Turn $myTurnId was interrupted during Gemini call.');
        return;
      }

      if (result.transcript.isEmpty) {
        print('[APP] Empty transcript (silence/noise).');
        return;
      }

      // Render the user's spoken words
      _addMessage('user', result.transcript);

      // Render the assistant's reply
      _addMessage('assistant', result.reply);

      // Sync conversation history to cloud asynchronously
      _syncHistoryToCloud();

      // Speak reply
      await _speak(result.reply, myTurnId);
    } catch (e) {
      if (myTurnId == _activeTurnId) {
        String errMsg = e.toString();
        if (errMsg.startsWith('Exception: ')) {
          errMsg = errMsg.substring('Exception: '.length);
        }
        _addMessage('system', errMsg);
      }
    }
  }

  Future<void> _speak(String text, [int? turnId]) async {
    final myTurnId = turnId ?? ++_activeTurnId;
    
    // Let the VAD know that ElevenLabs playback is active so it raises the speech detection threshold
    _voice.isPlaybackActive = true;
    _setStatus(AppStatus.speaking);
    try {
      await _elevenlabs.speak(
        text,
        onStart: () {
          if (myTurnId == _activeTurnId) {
            _setStatus(AppStatus.speaking);
          }
        },
        onDone: () {},
      );
    } catch (e) {
      print('[APP] TTS error: $e');
    } finally {
      _voice.isPlaybackActive = false;
    }

    if (myTurnId == _activeTurnId) {
      _setStatus(AppStatus.listening);
    }
  }

  /// Asynchronously upload active chat history and system prompt to Firestore.
  Future<void> _syncHistoryToCloud() async {
    if (!_isCloudSyncEnabled || _idToken == null || _uid == null) return;
    try {
      final chatHistoryJson = jsonEncode(_gemini.history);
      await _firebase.uploadKeys(
        idToken: _idToken!,
        uid: _uid!,
        geminiKey: Config.geminiApiKey,
        elevenLabsKey: Config.elevenLabsApiKey,
        voiceId: Config.elevenLabsVoiceId,
        chatHistory: chatHistoryJson,
        systemPrompt: Config.systemPrompt,
      );
      print('[APP] Successfully synced chat history and system prompt to Firestore.');
    } catch (e) {
      print('[APP] Failed to sync to cloud: $e');
    }
  }

  /// Cancel current speech (barge-in).
  Future<void> cancelSpeech() async {
    await _elevenlabs.stop();
    _setStatus(AppStatus.listening);
  }

  /// Handle user tapping the Neural Orb (barge-in or manual VAD cutoff).
  Future<void> handleOrbTap() async {
    print('[APP] Orb tapped. Status: $_status');
    if (_status == AppStatus.speaking) {
      // 1. Interrupt assistant speech and go back to listening immediately
      print('[APP] Interrupting assistant speech.');
      await cancelSpeech();
      await _voice.startListening();
    } else if (_status == AppStatus.listening) {
      // 2. Cut off current recording and force process it immediately!
      // Bypasses VAD timeout (perfect manual Tap-to-Talk fallback)
      print('[APP] Forcing speech processing from manual tap.');
      _setStatus(AppStatus.transcribing);
      
      final resultPath = await _voice.stopAndGetRecordingPath();
      if (resultPath != null) {
        await _handleSpeechFile(resultPath);
      } else {
        // Fallback: start standard listening
        await _voice.startListening();
      }
    } else if (_status == AppStatus.idle) {
      // 3. System is idle, start standard VAD/listening
      print('[APP] Starting system from idle.');
      await _voice.startListening();
    }
  }

  /// Authenticate user via Firebase and retrieve API keys dynamically into memory.
  Future<bool> loginAndFetchKeys(String email, String password) async {
    _authError = null;
    _isAuthLoading = true;
    notifyListeners();
    try {
      final authData = await _firebase.signIn(email, password);
      final uid = authData['localId'] as String;
      final token = authData['idToken'] as String;

      _uid = uid;
      _idToken = token;

      final keys = await _firebase.fetchKeys(token, uid);

      Config.geminiApiKey = keys['geminiApiKey'] ?? '';
      Config.elevenLabsApiKey = keys['elevenLabsApiKey'] ?? '';
      if (keys['elevenLabsVoiceId'] != null && keys['elevenLabsVoiceId']!.isNotEmpty) {
        Config.elevenLabsVoiceId = keys['elevenLabsVoiceId']!;
      }

      if (keys['systemPrompt'] != null && keys['systemPrompt']!.isNotEmpty) {
        Config.systemPrompt = keys['systemPrompt']!;
      }

      if (keys['chatHistory'] != null && keys['chatHistory']!.isNotEmpty) {
        try {
          final historyList = List<Map<String, dynamic>>.from(
            jsonDecode(keys['chatHistory']!) as List
          );
          _gemini.setHistory(historyList);

          // Populate the UI message logs with the conversation history!
          _messages.clear();
          for (final turn in historyList) {
            final role = turn['role'] as String? ?? '';
            final parts = turn['parts'] as List? ?? [];
            if (parts.isNotEmpty) {
              final text = parts[0]['text'] as String? ?? '';
              if (text.isNotEmpty) {
                _messages.add(Message(
                  role: role == 'user' ? 'user' : 'assistant',
                  content: text,
                ));
              }
            }
          }
        } catch (e) {
          print('[APP] Error parsing loaded chat history: $e');
        }
      } else {
        _gemini.clearHistory();
        _messages.clear();
      }

      // Save credentials in the secure native Windows Credential Manager
      try {
        await _secureStorage.write(key: 'mira_email', value: email);
        await _secureStorage.write(key: 'mira_password', value: password);
      } catch (e) {
        print('[APP] Error writing to secure storage: $e');
      }

      _userEmail = email;
      _isCloudSyncEnabled = true;
      _isAuthLoading = false;
      notifyListeners();
      await initialize();
      return true;
    } catch (e) {
      _authError = e.toString().replaceAll('Exception: ', '');
      _isAuthLoading = false;
      notifyListeners();
      return false;
    }
  }

  /// Register a new user on Firebase and securely sync active memory keys to Firestore.
  Future<bool> registerAndUploadKeys(
    String email,
    String password, {
    required String geminiKey,
    required String elevenLabsKey,
    required String voiceId,
  }) async {
    _authError = null;
    _isAuthLoading = true;
    notifyListeners();
    try {
      final authData = await _firebase.signUp(email, password);
      final uid = authData['localId'] as String;
      final token = authData['idToken'] as String;

      _uid = uid;
      _idToken = token;

      await _firebase.uploadKeys(
        idToken: token,
        uid: uid,
        geminiKey: geminiKey,
        elevenLabsKey: elevenLabsKey,
        voiceId: voiceId,
        systemPrompt: Config.systemPrompt,
        chatHistory: jsonEncode(_gemini.history),
      );

      Config.geminiApiKey = geminiKey;
      Config.elevenLabsApiKey = elevenLabsKey;
      Config.elevenLabsVoiceId = voiceId;

      // Save credentials in the secure native Windows Credential Manager
      try {
        await _secureStorage.write(key: 'mira_email', value: email);
        await _secureStorage.write(key: 'mira_password', value: password);
      } catch (e) {
        print('[APP] Error writing to secure storage: $e');
      }

      _userEmail = email;
      _isCloudSyncEnabled = true;
      _isAuthLoading = false;
      notifyListeners();
      await initialize();
      return true;
    } catch (e) {
      _authError = e.toString().replaceAll('Exception: ', '');
      _isAuthLoading = false;
      notifyListeners();
      return false;
    }
  }

  /// Disconnect from the cloud, clear sensitive key data from RAM, and return to logon.
  void disconnectCloud() {
    Config.geminiApiKey = '';
    Config.elevenLabsApiKey = '';
    _isCloudSyncEnabled = false;
    _userEmail = null;
    _uid = null;
    _idToken = null;
    _initialized = false;
    _status = AppStatus.idle;
    _messages.clear();
    _gemini.clearHistory();
    
    // Clear auto-login credentials from the native Windows Credential Manager
    try {
      _secureStorage.delete(key: 'mira_email');
      _secureStorage.delete(key: 'mira_password');
    } catch (e) {
      print('[APP] Error deleting from secure storage: $e');
    }
    
    notifyListeners();
  }

  @override
  void dispose() {
    _voice.dispose();
    _elevenlabs.dispose();
    super.dispose();
  }
}
