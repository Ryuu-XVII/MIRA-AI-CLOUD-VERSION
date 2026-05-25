import 'dart:async';
import 'package:flutter/foundation.dart';
import 'package:universal_io/io.dart';
import 'package:record/record.dart';
import 'package:path_provider/path_provider.dart';
import 'package:permission_handler/permission_handler.dart';
import '../config.dart';

enum VadState { idle, listening, recording, processing }

/// Voice Activity Detection + Recording service.
/// Uses the `record` package's amplitude stream for native VAD on Windows.
/// No MediaRecorder hacks — pure native audio capture.
class VoiceService {
  final AudioRecorder _recorder = AudioRecorder();
  
  VadState _state = VadState.idle;
  bool _active = false;
  bool isPlaybackActive = false; // Tracks if assistant is currently speaking to adjust VAD sensitivity

  // Recording output path
  String? _recordingPath;

  // VAD state
  bool _speechDetected = false;
  DateTime? _silenceStart;
  Timer? _silenceTimer;
  StreamSubscription? _amplitudeSubscription;
  Timer? _amplitudeTimer;

  // Callbacks
  void Function(VadState)? onStateChanged;
  void Function(String filePath)? onSpeechReady; // called with path to audio file
  void Function(double level)? onAmplitudeChanged;

  VadState get state => _state;
  bool get isActive => _active;

  void _setState(VadState s) {
    _state = s;
    onStateChanged?.call(s);
  }

  /// Start autonomous VAD listening loop.
  Future<void> startListening() async {
    if (_active) return;

    // 1. Check current permission status
    var status = await Permission.microphone.status;
    if (status.isDenied) {
      // 2. Request if denied
      status = await Permission.microphone.request();
    }

    // 3. Fallback to recorder's native permission check if not granted via permission_handler
    if (!status.isGranted && !status.isLimited) {
      print('[VAD] permission_handler reported non-granted status: $status. Trying native fallback...');
      final hasNative = await _recorder.hasPermission();
      if (!hasNative) {
        print('[VAD] Native permission check also failed. Cannot start audio acquisition.');
        return;
      }
    }

    _active = true;
    _speechDetected = false;
    _silenceStart = null;
    _setState(VadState.listening);

    try {
      await _startRecordingSession();
      _startAmplitudeMonitor();
      print('[VAD] ✅ Listening started (native amplitude VAD)');
    } catch (e) {
      print('[VAD] Error starting recording session: $e');
      _active = false;
      _setState(VadState.idle);
    }
  }

  Future<void> _startRecordingSession() async {
    if (kIsWeb) {
      _recordingPath = 'web_session';
      await _recorder.start(
        const RecordConfig(
          encoder: AudioEncoder.opus,
          sampleRate: 44100,
          numChannels: 1,
          echoCancel: true,
          noiseSuppress: true,
          autoGain: true,
        ),
        path: '',
      );
      print('[VAD] Recording session started on Web');
    } else {
      // Record to a safe temp file using path_provider
      final tempDir = await getTemporaryDirectory();
      _recordingPath = '${tempDir.path}/mira_vad_${DateTime.now().millisecondsSinceEpoch}.m4a';

      try {
        await _recorder.start(
          const RecordConfig(
            encoder: AudioEncoder.aacLc,
            sampleRate: 44100,   // Standard rate 44.1 kHz universally compatible with mobile and desktop
            numChannels: 1,
            bitRate: 128000,     // Standard bitrate for crystal clear AAC audio
            echoCancel: true,    // Enable hardware echo cancellation on all platforms
            noiseSuppress: true, // Enable noise suppression to prevent room hum from triggering VAD
            autoGain: true,      // Enable automatic gain control for strong mic signals on Samsung/mobile
          ),
          path: _recordingPath!,
        );
        print('[VAD] Recording session started with HW filters → $_recordingPath');
      } catch (e) {
        print('[VAD] Failed to start with HW filters: $e. Retrying with safe fallback config...');
        // Fallback: start without hardware echo cancellation/noise suppression/auto-gain
        await _recorder.start(
          const RecordConfig(
            encoder: AudioEncoder.aacLc,
            sampleRate: 44100,
            numChannels: 1,
            bitRate: 128000,
            echoCancel: false,
            noiseSuppress: false,
            autoGain: false,
          ),
          path: _recordingPath!,
        );
        print('[VAD] Recording session started with safe fallback → $_recordingPath');
      }
    }
  }

  void _startAmplitudeMonitor() {
    _amplitudeSubscription?.cancel();
    _amplitudeTimer?.cancel();

    // Use a periodic Dart timer polling _recorder.getAmplitude() to bypass
    // buggy or suspended native stream delivery issues on Android.
    _amplitudeTimer = Timer.periodic(
      const Duration(milliseconds: Config.vadChunkMs),
      (timer) async {
        if (!_active) {
          timer.cancel();
          return;
        }
        try {
          final amp = await _recorder.getAmplitude();
          _onAmplitude(amp);
        } catch (e) {
          print('[VAD] Error polling amplitude: $e');
        }
      },
    );
  }

  void _onAmplitude(Amplitude amp) {
    if (!_active) return;

    final db = amp.current; // dBFS (negative, 0 = max)
    
    // Adaptive VAD threshold based on platform. Android/iOS microphone hardware gain can produce
    // quieter signals than a standard desktop headset, requiring higher sensitivity.
    final isMobile = !kIsWeb && (Platform.isAndroid || Platform.isIOS);
    
    // If MIRA is currently speaking, raise the threshold to require a louder,
    // clear user voice to barge in (e.g. -35.0 dBFS), preventing speaker output from self-triggering VAD.
    final threshold = isPlaybackActive 
        ? -35.0 
        : (isMobile ? -48.0 : Config.vadSpeechThresholdDb);
    final isSpeech = db > threshold;

    // Normalize dBFS amplitude to 0.0 - 1.0 for UI visualization
    double level = 0.0;
    final noiseFloor = isMobile ? -65.0 : -60.0;
    if (db > noiseFloor) {
      level = (db - noiseFloor) / (0.0 - noiseFloor);
      if (level > 1.0) level = 1.0;
      if (level < 0.0) level = 0.0;
    }
    onAmplitudeChanged?.call(level);

    if (isSpeech) {
      _speechDetected = true;
      _silenceStart = null;
      // Cancel any pending silence timer
      _silenceTimer?.cancel();
      _silenceTimer = null;
    } else if (_speechDetected) {
      // We were speaking, now silence
      _silenceStart ??= DateTime.now();
      final silenceDuration = DateTime.now().difference(_silenceStart!);

      if (silenceDuration.inMilliseconds >= Config.vadSilenceGapMs) {
        // Enough silence — process the recording
        _silenceStart = null;
        _speechDetected = false;
        _processSpeech();
      }
    }
  }

  Future<void> _processSpeech() async {
    if (!_active || _recordingPath == null) return;

    _setState(VadState.processing);

    // Stop the current recording session and cancel the monitoring timer
    _amplitudeSubscription?.cancel();
    _amplitudeTimer?.cancel();
    
    try {
      final resultPath = await _recorder.stop();
      _recordingPath = null;

      // Start a NEW recording session immediately so the microphone is active and listening all the time!
      // This allows the user to speak again while Gemini is thinking or while TTS is playing!
      _speechDetected = false;
      _silenceStart = null;
      if (_active) {
        await _startRecordingSession();
        _startAmplitudeMonitor();
        _setState(VadState.listening);
      }

      if (resultPath != null) {
        if (kIsWeb) {
          print('[VAD] Speech blob URL on Web: $resultPath');
          onSpeechReady?.call(resultPath);
        } else {
          final file = File(resultPath);
          if (await file.exists()) {
            final bytes = await file.length();
            print('[VAD] Speech file: $bytes bytes → $resultPath');

            if (bytes >= Config.vadMinBlobBytes) {
              onSpeechReady?.call(resultPath);
              // Note: caller is responsible for deleting the file after use
            } else {
              print('[VAD] Too small, discarding.');
              await file.delete();
            }
          }
        }
      }
    } catch (e) {
      print('[VAD] Error processing speech: $e');
      if (_active) {
        _speechDetected = false;
        _silenceStart = null;
        await _startRecordingSession();
        _startAmplitudeMonitor();
        _setState(VadState.listening);
      }
    }
  }

  /// Resume listening after processing is complete.
  Future<void> resumeListening() async {
    if (!_active) return;
    _speechDetected = false;
    _silenceStart = null;
    _setState(VadState.listening);
    await _startRecordingSession();
    _startAmplitudeMonitor();
  }

  /// Stop VAD entirely.
  Future<void> stopListening() async {
    _active = false;
    _amplitudeSubscription?.cancel();
    _amplitudeTimer?.cancel();
    _silenceTimer?.cancel();
    try {
      await _recorder.stop();
    } catch (e) {
      print('[VAD] Error stopping recorder: $e');
    }
    _setState(VadState.idle);
    print('[VAD] Stopped.');
  }

  /// Force-stop the current recording session and return the file path.
  /// Bypasses auto VAD timers to allow manual Tap-to-Talk cutoff.
  Future<String?> stopAndGetRecordingPath() async {
    _amplitudeSubscription?.cancel();
    _amplitudeTimer?.cancel();
    _silenceTimer?.cancel();
    String? resultPath;
    try {
      resultPath = await _recorder.stop();
    } catch (e) {
      print('[VAD] Error stopping recorder in stopAndGetRecordingPath: $e');
    }
    _recordingPath = null;
    _active = false;
    _setState(VadState.idle);
    return resultPath;
  }

  void dispose() {
    _active = false;
    _amplitudeSubscription?.cancel();
    _amplitudeTimer?.cancel();
    _silenceTimer?.cancel();
    _recorder.dispose();
  }
}
