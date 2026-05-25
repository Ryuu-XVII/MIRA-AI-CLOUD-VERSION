import 'dart:math';
import 'package:flutter/material.dart';
import '../state/app_state.dart';

/// Animated neural core orb — replaces Three.js NeuralCore.
/// Renders a layered particle system with radial glow using CustomPainter.
class NeuralOrb extends StatefulWidget {
  final AppStatus status;
  final double audioLevel;
  final double size;

  const NeuralOrb({
    super.key,
    required this.status,
    required this.audioLevel,
    this.size = 300,
  });

  @override
  State<NeuralOrb> createState() => _NeuralOrbState();
}

class _NeuralOrbState extends State<NeuralOrb>
    with SingleTickerProviderStateMixin {
  late AnimationController _controller;
  final List<_Particle> _particles = [];
  final Random _rng = Random();

  @override
  void initState() {
    super.initState();
    _controller = AnimationController(
      vsync: this,
      duration: const Duration(seconds: 8),
    )..repeat();

    // Spawn particles
    for (int i = 0; i < 80; i++) {
      _particles.add(_Particle.random(_rng));
    }
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  Color get _coreColor {
    switch (widget.status) {
      case AppStatus.listening:
        return const Color(0xFF00F3FF);
      case AppStatus.transcribing:
      case AppStatus.thinking:
        return const Color(0xFFBC00FF);
      case AppStatus.speaking:
        return const Color(0xFF00FF99);
      case AppStatus.booting:
        return const Color(0xFFFFAA00);
      default:
        return const Color(0xFF334466);
    }
  }

  @override
  Widget build(BuildContext context) {
    return AnimatedBuilder(
      animation: _controller,
      builder: (_, __) {
        final t = _controller.value;
        final pulse = widget.status == AppStatus.speaking
            ? 0.3 + (widget.audioLevel > 0 ? widget.audioLevel * 0.5 : (0.1 + sin(t * 15 * pi).abs() * 0.25))
            : widget.status == AppStatus.listening
                ? 0.2 + widget.audioLevel * 0.7
                : 0.2 + sin(t * 2 * pi) * 0.06;

        return CustomPaint(
          size: Size(widget.size, widget.size),
          painter: _OrbPainter(
            particles: _particles,
            time: t,
            color: _coreColor,
            pulse: pulse,
            rng: _rng,
          ),
        );
      },
    );
  }
}

class _Particle {
  double angle;
  double radius;
  double speed;
  double size;
  double opacity;

  _Particle({
    required this.angle,
    required this.radius,
    required this.speed,
    required this.size,
    required this.opacity,
  });

  factory _Particle.random(Random rng) => _Particle(
        angle: rng.nextDouble() * 2 * pi,
        radius: 60 + rng.nextDouble() * 80,
        speed: 0.003 + rng.nextDouble() * 0.008,
        size: 1.0 + rng.nextDouble() * 2.5,
        opacity: 0.3 + rng.nextDouble() * 0.7,
      );
}

class _OrbPainter extends CustomPainter {
  final List<_Particle> particles;
  final double time;
  final Color color;
  final double pulse;
  final Random rng;

  _OrbPainter({
    required this.particles,
    required this.time,
    required this.color,
    required this.pulse,
    required this.rng,
  });

  @override
  void paint(Canvas canvas, Size size) {
    final center = Offset(size.width / 2, size.height / 2);
    final scale = size.width / 300.0;
    final baseRadius = 60.0 * scale;
    final animRadius = baseRadius * (1 + pulse);

    // ── Outer glow rings ─────────────────────────────────────────────────────
    for (int i = 3; i >= 1; i--) {
      final glowRadius = animRadius + i * 25.0 * scale;
      final glowPaint = Paint()
        ..color = color.withOpacity(0.04 * (4 - i))
        ..maskFilter = MaskFilter.blur(BlurStyle.normal, 20 * scale);
      canvas.drawCircle(center, glowRadius, glowPaint);
    }

    // ── Core sphere gradient ─────────────────────────────────────────────────
    final coreGradient = RadialGradient(
      colors: [
        color.withOpacity(0.9),
        color.withOpacity(0.3),
        color.withOpacity(0.0),
      ],
      stops: const [0.0, 0.5, 1.0],
    );
    final corePaint = Paint()
      ..shader = coreGradient.createShader(
          Rect.fromCircle(center: center, radius: animRadius));
    canvas.drawCircle(center, animRadius, corePaint);

    // ── Orbit ring ───────────────────────────────────────────────────────────
    final ringPaint = Paint()
      ..color = color.withOpacity(0.25)
      ..style = PaintingStyle.stroke
      ..strokeWidth = 0.8 * scale;
    canvas.drawCircle(center, animRadius + 12 * scale, ringPaint);

    // ── Particles ────────────────────────────────────────────────────────────
    final particlePaint = Paint();
    for (final p in particles) {
      final angle = p.angle + time * p.speed * 2 * pi * 60;
      final x = center.dx + p.radius * scale * cos(angle);
      final y = center.dy + p.radius * scale * sin(angle) * 0.35; // flatten to ellipse
      final opacity = p.opacity * (0.5 + sin(time * 2 * pi + p.angle) * 0.3);
      particlePaint.color = color.withOpacity(opacity.clamp(0.0, 1.0));
      canvas.drawCircle(Offset(x, y), p.size * scale, particlePaint);
    }

    // ── Central bright dot ───────────────────────────────────────────────────
    canvas.drawCircle(
      center,
      4.0 * scale,
      Paint()..color = Colors.white.withOpacity(0.9),
    );
  }

  @override
  bool shouldRepaint(covariant _OrbPainter old) => true;
}
