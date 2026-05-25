import 'dart:ui';
import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../config.dart';
import '../state/app_state.dart';
import 'neural_orb.dart';
import 'message_feed.dart';

class HomeScreen extends StatefulWidget {
  const HomeScreen({super.key});

  @override
  State<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends State<HomeScreen>
    with SingleTickerProviderStateMixin {
  late AnimationController _bgController;

  // Cloud Sync Form Controls
  final _formKey = GlobalKey<FormState>();
  final _emailController = TextEditingController();
  final _passwordController = TextEditingController();
  final _geminiKeyController = TextEditingController();
  final _elevenLabsKeyController = TextEditingController();
  final _voiceIdController = TextEditingController()..text = 'LDVWfHdBfGSDo6NZbr6U';
  bool _isSignUp = false;

  Map<String, dynamic> _fancyStatusConfig(AppStatus s) {
    switch (s) {
      case AppStatus.listening:
        return {
          'label': '● AUDIO CAPTURE ENGAGED',
          'color': const Color(0xFF00FF66),
          'glow': const Color(0x3300FF66),
        };
      case AppStatus.transcribing:
        return {
          'label': '◈ PARSING AUDIO STREAM...',
          'color': const Color(0xFFBC00FF),
          'glow': const Color(0x33BC00FF),
        };
      case AppStatus.thinking:
        return {
          'label': '◈ SYSTEM CONSOLE PROCESSING...',
          'color': const Color(0xFFFF3366),
          'glow': const Color(0x33FF3366),
        };
      case AppStatus.speaking:
        return {
          'label': '◉ TRANSMITTING DATASTREAM OUTPUT',
          'color': const Color(0xFF00F3FF),
          'glow': const Color(0x3300F3FF),
        };
      case AppStatus.booting:
        return {
          'label': '⟳ INITIALIZING SYSTEMS BRIDGE...',
          'color': const Color(0xFFFFAA00),
          'glow': const Color(0x33FFAA00),
        };
      default:
        return {
          'label': '○ SYSTEM CONSOLE STREAM IDLE',
          'color': Colors.white38,
          'glow': Colors.transparent,
        };
    }
  }

  @override
  void initState() {
    super.initState();
    _bgController = AnimationController(
      vsync: this,
      duration: const Duration(seconds: 20),
    )..repeat();
  }

  @override
  void dispose() {
    _bgController.dispose();
    _emailController.dispose();
    _passwordController.dispose();
    _geminiKeyController.dispose();
    _elevenLabsKeyController.dispose();
    _voiceIdController.dispose();
    super.dispose();
  }

  void _handleSubmit() async {
    if (!_formKey.currentState!.validate()) return;

    final state = context.read<AppState>();
    if (_isSignUp) {
      final success = await state.registerAndUploadKeys(
        _emailController.text.trim(),
        _passwordController.text,
        geminiKey: _geminiKeyController.text.trim(),
        elevenLabsKey: _elevenLabsKeyController.text.trim(),
        voiceId: _voiceIdController.text.trim(),
      );
      if (success) {
        _passwordController.clear();
      }
    } else {
      final success = await state.loginAndFetchKeys(
        _emailController.text.trim(),
        _passwordController.text,
      );
      if (success) {
        _passwordController.clear();
      }
    }
  }

  InputDecoration _inputDecoration(String label, IconData icon) {
    return InputDecoration(
      labelText: label,
      labelStyle: const TextStyle(
        fontFamily: 'JetBrainsMono',
        fontSize: 10,
        color: Color(0x8800F3FF),
        letterSpacing: 1.5,
      ),
      prefixIcon: Icon(icon, color: const Color(0xAA00F3FF), size: 18),
      filled: true,
      fillColor: const Color(0x0500F3FF),
      enabledBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(12),
        borderSide: const BorderSide(color: Color(0x2200F3FF)),
      ),
      focusedBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(12),
        borderSide: const BorderSide(color: Color(0xFF00F3FF), width: 1.5),
      ),
      errorBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(12),
        borderSide: const BorderSide(color: Color(0x66BC00FF)),
      ),
      focusedErrorBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(12),
        borderSide: const BorderSide(color: Color(0xFFBC00FF), width: 1.5),
      ),
      errorStyle: const TextStyle(
        color: Color(0xFFE580FF),
        fontSize: 10,
      ),
    );
  }

  Widget _buildGlassCard({required Widget child, EdgeInsetsGeometry? padding}) {
    return Container(
      decoration: BoxDecoration(
        boxShadow: [
          BoxShadow(
            color: Colors.black.withOpacity(0.4),
            blurRadius: 30,
            spreadRadius: 5,
          )
        ],
      ),
      child: ClipRRect(
        borderRadius: BorderRadius.circular(24),
        child: BackdropFilter(
          filter: ImageFilter.blur(sigmaX: 15, sigmaY: 15),
          child: Container(
            padding: padding ?? const EdgeInsets.all(32),
            decoration: BoxDecoration(
              color: const Color(0xFF06060F).withOpacity(0.85),
              borderRadius: BorderRadius.circular(24),
              border: Border.all(
                color: const Color(0x2200F3FF),
                width: 1.5,
              ),
            ),
            child: child,
          ),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final state = context.watch<AppState>();
    final size = MediaQuery.of(context).size;

    return Scaffold(
      backgroundColor: const Color(0xFF020205),
      body: Stack(
        children: [
          // ── Animated background grid ───────────────────────────────────────
          AnimatedBuilder(
            animation: _bgController,
            builder: (_, __) => CustomPaint(
              size: size,
              painter: _GridPainter(_bgController.value),
            ),
          ),

          // ── Radial gradient overlay ───────────────────────────────────────
          Container(
            decoration: const BoxDecoration(
              gradient: RadialGradient(
                center: Alignment.center,
                radius: 0.8,
                colors: [
                  Color(0x1500F3FF),
                  Colors.transparent,
                ],
              ),
            ),
          ),

          // ── Main content routing ──────────────────────────────────────────
          Center(
            child: _buildBody(state),
          ),
        ],
      ),
    );
  }

  Widget _buildBody(AppState state) {
    if (!Config.hasKeysLoaded) {
      return _buildCloudLoginScreen(state);
    } else if (!state.initialized) {
      return _buildBootScreen(state);
    } else {
      return _buildMainLayout(state);
    }
  }

  Widget _buildCloudLoginScreen(AppState state) {
    final size = MediaQuery.of(context).size;
    final isMobile = size.width < 720;
    return SingleChildScrollView(
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 40),
      child: Center(
        child: Container(
          width: double.infinity,
          constraints: const BoxConstraints(maxWidth: 480),
          child: _buildGlassCard(
            padding: EdgeInsets.all(isMobile ? 20 : 32),
            child: Form(
              key: _formKey,
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  // Title
                  Row(
                    mainAxisAlignment: MainAxisAlignment.center,
                    children: [
                      const Icon(Icons.cloud_queue, color: Color(0xFF00F3FF), size: 28),
                      const SizedBox(width: 12),
                      const Text(
                        'CLOUD SYNC',
                        style: TextStyle(
                          fontFamily: 'JetBrainsMono',
                          fontSize: 22,
                          fontWeight: FontWeight.bold,
                          color: Color(0xFF00F3FF),
                          letterSpacing: 4,
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 16),

                  // Description text
                  Text(
                    _isSignUp
                        ? 'Sync your system. Register and securely upload your Gemini & ElevenLabs keys to the cloud.'
                        : 'Enter credentials to fetch secure API keys into temporary system memory.',
                    textAlign: TextAlign.center,
                    style: const TextStyle(
                      fontSize: 12,
                      color: Color(0x99FFFFFF),
                      height: 1.5,
                    ),
                  ),
                  const SizedBox(height: 24),

                  // Error alert
                  if (state.authError != null) ...[
                    Container(
                      padding: const EdgeInsets.all(12),
                      decoration: BoxDecoration(
                        color: const Color(0x11FF00E6),
                        borderRadius: BorderRadius.circular(12),
                        border: Border.all(color: const Color(0x33FF00E6)),
                      ),
                      child: Row(
                        children: [
                          const Icon(Icons.error_outline, color: Color(0xFFFF52EC), size: 20),
                          const SizedBox(width: 10),
                          Expanded(
                            child: Text(
                              state.authError!,
                              style: const TextStyle(
                                color: Color(0xFFFF9EF6),
                                fontSize: 12,
                                height: 1.3,
                              ),
                            ),
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(height: 16),
                  ],

                  // Email
                  TextFormField(
                    controller: _emailController,
                    keyboardType: TextInputType.emailAddress,
                    style: const TextStyle(fontSize: 13, color: Colors.white),
                    decoration: _inputDecoration('EMAIL_ADDRESS', Icons.email_outlined),
                    validator: (v) => (v == null || !v.contains('@'))
                        ? 'Enter a valid email address'
                        : null,
                  ),
                  const SizedBox(height: 16),

                  // Password
                  TextFormField(
                    controller: _passwordController,
                    obscureText: true,
                    style: const TextStyle(fontSize: 13, color: Colors.white),
                    decoration: _inputDecoration('ACCESS_PASSWORD', Icons.lock_outline),
                    validator: (v) => (v == null || v.length < 6)
                        ? 'Password must be at least 6 characters'
                        : null,
                  ),
                  const SizedBox(height: 16),

                  // Register Keys section
                  if (_isSignUp) ...[
                    const Divider(color: Color(0x2200F3FF), height: 32),
                    const Text(
                      'CLOUD SECRET SYNC CONFIG',
                      style: TextStyle(
                        fontFamily: 'JetBrainsMono',
                        fontSize: 10,
                        color: Color(0x8800F3FF),
                        letterSpacing: 2,
                      ),
                    ),
                    const SizedBox(height: 16),
                    TextFormField(
                      controller: _geminiKeyController,
                      obscureText: true,
                      style: const TextStyle(fontSize: 13, color: Colors.white),
                      decoration: _inputDecoration(
                          'GEMINI_API_KEY (Required)', Icons.vpn_key_outlined),
                      validator: (v) => (v == null || v.isEmpty)
                          ? 'Gemini API key is required'
                          : null,
                    ),
                    const SizedBox(height: 16),
                    TextFormField(
                      controller: _elevenLabsKeyController,
                      obscureText: true,
                      style: const TextStyle(fontSize: 13, color: Colors.white),
                      decoration: _inputDecoration(
                          'ELEVENLABS_API_KEY (Optional)', Icons.graphic_eq_outlined),
                    ),
                    const SizedBox(height: 16),
                    TextFormField(
                      controller: _voiceIdController,
                      style: const TextStyle(fontSize: 13, color: Colors.white),
                      decoration: _inputDecoration(
                          'ELEVENLABS_VOICE_ID (Optional)', Icons.record_voice_over_outlined),
                    ),
                    const SizedBox(height: 24),
                  ],

                  // Action controls
                  if (state.isAuthLoading)
                    const Center(
                      child: Padding(
                        padding: EdgeInsets.symmetric(vertical: 8.0),
                        child: CircularProgressIndicator(
                          valueColor: AlwaysStoppedAnimation<Color>(Color(0xFF00F3FF)),
                        ),
                      ),
                    )
                  else
                    _GlassButton(
                      label: _isSignUp ? 'REGISTER_&_SYNC' : 'CONNECT_CLOUD_SESSION',
                      onPressed: _handleSubmit,
                    ),

                  const SizedBox(height: 16),

                  // Toggle Sign In / Sign Up
                  Center(
                    child: TextButton(
                      onPressed: () {
                        setState(() {
                          _isSignUp = !_isSignUp;
                        });
                      },
                      child: Text(
                        _isSignUp
                            ? 'Already registered? SIGN IN TO SESSION'
                            : 'Need to upload API keys? REGISTER & SYNC',
                        textAlign: TextAlign.center,
                        style: const TextStyle(
                          fontFamily: 'JetBrainsMono',
                          fontSize: 11,
                          color: Color(0xCC00F3FF),
                          decoration: TextDecoration.underline,
                        ),
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }

  Widget _buildBootScreen(AppState state) {
    final size = MediaQuery.of(context).size;
    final isMobile = size.width < 720;
    return Center(
      child: SingleChildScrollView(
        padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 32),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            // Orb
            NeuralOrb(
              status: state.status,
              audioLevel: state.audioLevel,
              size: isMobile ? 220 : 300,
            ),
            SizedBox(height: isMobile ? 24 : 40),

            // Title
            Text(
              'M I R A',
              style: TextStyle(
                fontFamily: 'JetBrainsMono',
                fontSize: isMobile ? 36 : 48,
                fontWeight: FontWeight.w700,
                color: const Color(0xFF00F3FF),
                letterSpacing: isMobile ? 12 : 16,
                shadows: const [
                  Shadow(color: Color(0xFF00F3FF), blurRadius: 20),
                ],
              ),
            ),
            const SizedBox(height: 8),
            Text(
              'MACHINE INTEGRATION & RESOURCE AGENT',
              textAlign: TextAlign.center,
              style: TextStyle(
                fontFamily: 'JetBrainsMono',
                fontSize: isMobile ? 8.5 : 10,
                color: const Color(0x8800F3FF),
                letterSpacing: isMobile ? 2 : 4,
              ),
            ),
            SizedBox(height: isMobile ? 32 : 48),

            // Initialize button
            _GlassButton(
              label: 'INITIALIZE_SYSTEM',
              onPressed: () => context.read<AppState>().initialize(),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildMainLayout(AppState state) {
    final size = MediaQuery.of(context).size;
    final isMobile = size.width < 720;

    if (isMobile) {
      return Padding(
        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
        child: Column(
          children: [
            // ── Top: compact orb + title + status ───────────────────────────
            const SizedBox(height: 8),
            GestureDetector(
              onTap: () => state.handleOrbTap(),
              child: MouseRegion(
                cursor: SystemMouseCursors.click,
                child: NeuralOrb(
                  status: state.status,
                  audioLevel: state.audioLevel,
                  size: 190, // Slimmer size on mobile
                ),
              ),
            ),
            const SizedBox(height: 12),
            const Text(
              'M I R A',
              style: TextStyle(
                fontFamily: 'JetBrainsMono',
                fontSize: 24,
                fontWeight: FontWeight.w700,
                color: Color(0xFF00F3FF),
                letterSpacing: 8,
                shadows: [Shadow(color: Color(0xFF00F3FF), blurRadius: 10)],
              ),
            ),
            const SizedBox(height: 6),
            
            // Pulsing Glassmorphic State Capsule
            AnimatedContainer(
              duration: const Duration(milliseconds: 350),
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 5),
              decoration: BoxDecoration(
                color: const Color(0xCC05050C),
                borderRadius: BorderRadius.circular(10),
                border: Border.all(
                  color: _fancyStatusConfig(state.status)['color'] as Color,
                  width: 1.0,
                ),
                boxShadow: [
                  BoxShadow(
                    color: _fancyStatusConfig(state.status)['glow'] as Color,
                    blurRadius: 8,
                    spreadRadius: 1,
                  ),
                ],
              ),
              child: Text(
                _fancyStatusConfig(state.status)['label'] as String,
                style: TextStyle(
                  fontFamily: 'JetBrainsMono',
                  fontSize: 8.5,
                  color: _fancyStatusConfig(state.status)['color'] as Color,
                  fontWeight: FontWeight.bold,
                  letterSpacing: 1.5,
                ),
              ),
            ),
            const SizedBox(height: 8),
            Text(
              'TAP ORB FOR MANUAL TALK',
              style: TextStyle(
                fontFamily: 'JetBrainsMono',
                fontSize: 7.5,
                color: const Color(0xFF00F3FF).withOpacity(0.35),
                letterSpacing: 1,
              ),
            ),

            // Cloud user status & Disconnect button
            if (state.isCloudSyncEnabled) ...[
              const SizedBox(height: 8),
              Row(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  Text(
                    'SESSION: ${state.userEmail}',
                    style: const TextStyle(
                      fontFamily: 'JetBrainsMono',
                      fontSize: 8,
                      color: Color(0x8800F3FF),
                    ),
                  ),
                  const SizedBox(width: 10),
                  InkWell(
                    onTap: () => state.disconnectCloud(),
                    child: const Text(
                      '[DISCONNECT]',
                      style: TextStyle(
                        fontFamily: 'JetBrainsMono',
                        fontSize: 8,
                        color: Color(0xFFFF52EC),
                        fontWeight: FontWeight.bold,
                      ),
                    ),
                  ),
                ],
              ),
            ],
            
            const SizedBox(height: 12),
            const Divider(color: Color(0x1A00F3FF), height: 1),
            const SizedBox(height: 8),

            // ── Bottom: message feed ─────────────────────────────────────────
            Expanded(
              child: MessageFeed(
                messages: state.messages,
                status: state.status,
              ),
            ),
          ],
        ),
      );
    }

    // Standard Desktop Row Layout
    return Padding(
      padding: const EdgeInsets.all(24),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.center,
        children: [
          // ── Left: orb + title ───────────────────────────────────────────
          Expanded(
            flex: 5,
            child: Column(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                GestureDetector(
                  onTap: () => state.handleOrbTap(),
                  child: MouseRegion(
                    cursor: SystemMouseCursors.click,
                    child: NeuralOrb(status: state.status, audioLevel: state.audioLevel),
                  ),
                ),
                const SizedBox(height: 20),
                const Text(
                  'M I R A',
                  style: TextStyle(
                    fontFamily: 'JetBrainsMono',
                    fontSize: 28,
                    fontWeight: FontWeight.w700,
                    color: Color(0xFF00F3FF),
                    letterSpacing: 10,
                    shadows: [Shadow(color: Color(0xFF00F3FF), blurRadius: 15)],
                  ),
                ),
                const SizedBox(height: 8),
                
                // Version badge
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                  decoration: BoxDecoration(
                    border: Border.all(color: const Color(0x3300F3FF)),
                    borderRadius: BorderRadius.circular(20),
                    color: const Color(0x0800F3FF),
                  ),
                  child: const Text(
                    'FLUTTER NATIVE // v2.0',
                    style: TextStyle(
                      fontFamily: 'JetBrainsMono',
                      fontSize: 8,
                      color: Color(0x8800F3FF),
                      letterSpacing: 2,
                    ),
                  ),
                ),
                const SizedBox(height: 16),
                
                // Pulsing Glassmorphic State Capsule
                AnimatedContainer(
                  duration: const Duration(milliseconds: 350),
                  padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
                  decoration: BoxDecoration(
                    color: const Color(0xCC05050C),
                    borderRadius: BorderRadius.circular(12),
                    border: Border.all(
                      color: _fancyStatusConfig(state.status)['color'] as Color,
                      width: 1.2,
                    ),
                    boxShadow: [
                      BoxShadow(
                        color: _fancyStatusConfig(state.status)['glow'] as Color,
                        blurRadius: 12,
                        spreadRadius: 1,
                      ),
                    ],
                  ),
                  child: Text(
                    _fancyStatusConfig(state.status)['label'] as String,
                    style: TextStyle(
                      fontFamily: 'JetBrainsMono',
                      fontSize: 9.5,
                      color: _fancyStatusConfig(state.status)['color'] as Color,
                      fontWeight: FontWeight.bold,
                      letterSpacing: 2,
                    ),
                  ),
                ),
                const SizedBox(height: 16),
                Text(
                  'TAP ORB TO MANUAL TALK // VAD ACTIVE',
                  style: TextStyle(
                    fontFamily: 'JetBrainsMono',
                    fontSize: 8,
                    color: const Color(0xFF00F3FF).withOpacity(0.4),
                    letterSpacing: 1,
                  ),
                ),

                // Cloud user status & Disconnect button
                if (state.isCloudSyncEnabled) ...[
                  const SizedBox(height: 16),
                  Text(
                    'SESSION: ${state.userEmail}',
                    style: const TextStyle(
                      fontFamily: 'JetBrainsMono',
                      fontSize: 9,
                      color: Color(0x8800F3FF),
                      letterSpacing: 1,
                    ),
                  ),
                  const SizedBox(height: 6),
                  TextButton.icon(
                    onPressed: () => state.disconnectCloud(),
                    icon: const Icon(Icons.power_settings_new, size: 13, color: Color(0xFFFF52EC)),
                    style: TextButton.styleFrom(
                      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 4),
                    ),
                    label: const Text(
                      'DISCONNECT_CLOUD',
                      style: TextStyle(
                        fontFamily: 'JetBrainsMono',
                        fontSize: 9,
                        color: Color(0xFFFF52EC),
                        letterSpacing: 1,
                        fontWeight: FontWeight.bold,
                      ),
                    ),
                  ),
                ],
              ],
            ),
          ),

          const SizedBox(width: 24),

          // ── Right: message feed ─────────────────────────────────────────
          Expanded(
            flex: 4,
            child: MessageFeed(
              messages: state.messages,
              status: state.status,
            ),
          ),
        ],
      ),
    );
  }
}

// ── Glass Button ─────────────────────────────────────────────────────────────

class _GlassButton extends StatefulWidget {
  final String label;
  final VoidCallback onPressed;

  const _GlassButton({required this.label, required this.onPressed});

  @override
  State<_GlassButton> createState() => _GlassButtonState();
}

class _GlassButtonState extends State<_GlassButton> {
  bool _hovered = false;

  @override
  Widget build(BuildContext context) {
    return MouseRegion(
      onEnter: (_) => setState(() => _hovered = true),
      onExit: (_) => setState(() => _hovered = false),
      child: GestureDetector(
        onTap: widget.onPressed,
        child: AnimatedContainer(
          duration: const Duration(milliseconds: 200),
          padding: const EdgeInsets.symmetric(horizontal: 32, vertical: 14),
          alignment: Alignment.center,
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(50),
            border: Border.all(
              color: const Color(0xFF00F3FF).withOpacity(_hovered ? 0.8 : 0.3),
              width: 1,
            ),
            color: const Color(0xFF00F3FF)
                .withOpacity(_hovered ? 0.15 : 0.05),
            boxShadow: _hovered
                ? [
                    BoxShadow(
                      color: const Color(0xFF00F3FF).withOpacity(0.3),
                      blurRadius: 20,
                    )
                  ]
                : [],
          ),
          child: Text(
            widget.label,
            style: TextStyle(
              fontFamily: 'JetBrainsMono',
              fontSize: 12,
              fontWeight: FontWeight.bold,
              color: const Color(0xFF00F3FF).withOpacity(_hovered ? 1.0 : 0.7),
              letterSpacing: 2,
            ),
          ),
        ),
      ),
    );
  }
}

// ── Background grid painter ───────────────────────────────────────────────────

class _GridPainter extends CustomPainter {
  final double t;
  _GridPainter(this.t);

  @override
  void paint(Canvas canvas, Size size) {
    final paint = Paint()
      ..color = const Color(0xFF00F3FF).withOpacity(0.03)
      ..strokeWidth = 0.5;

    const step = 60.0;
    for (double x = 0; x < size.width; x += step) {
      canvas.drawLine(Offset(x, 0), Offset(x, size.height), paint);
    }
    for (double y = 0; y < size.height; y += step) {
      canvas.drawLine(Offset(0, y), Offset(size.width, y), paint);
    }

    // Animated scan line
    final scanY = (t * size.height * 2) % (size.height * 2);
    final scanPaint = Paint()
      ..color = const Color(0xFF00F3FF).withOpacity(
          0.06 * (1 - (scanY / size.height - 1).abs().clamp(0.0, 1.0)))
      ..strokeWidth = 1.5;
    if (scanY < size.height) {
      canvas.drawLine(Offset(0, scanY), Offset(size.width, scanY), scanPaint);
    }
  }

  @override
  bool shouldRepaint(covariant _GridPainter old) => old.t != t;
}
