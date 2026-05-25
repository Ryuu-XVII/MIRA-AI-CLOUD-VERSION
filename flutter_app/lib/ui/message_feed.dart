import 'dart:async';
import 'dart:ui';
import 'package:flutter/material.dart';
import '../state/app_state.dart';

class MessageFeed extends StatefulWidget {
  final List<Message> messages;
  final AppStatus status;

  const MessageFeed({super.key, required this.messages, required this.status});

  @override
  State<MessageFeed> createState() => _MessageFeedState();
}

class _MessageFeedState extends State<MessageFeed> {
  final List<Message> _activeBubbles = [];

  @override
  void initState() {
    super.initState();
    // On startup, show the most recent greeting/message if it exists
    if (widget.messages.isNotEmpty) {
      _activeBubbles.add(widget.messages.last);
    }
  }

  @override
  void didUpdateWidget(MessageFeed oldWidget) {
    super.didUpdateWidget(oldWidget);
    // When a new message is appended to the feed, add it to our active bubbles list
    if (widget.messages.length > oldWidget.messages.length) {
      final newMessagesCount = widget.messages.length - oldWidget.messages.length;
      for (int i = newMessagesCount; i > 0; i--) {
        final newMsg = widget.messages[widget.messages.length - i];
        setState(() {
          _activeBubbles.add(newMsg);
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    return Container(
      color: Colors.transparent, // Fully transparent so they float on top of the grid
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          // Minimalist glowing HUD indicator
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
            child: Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Row(
                  children: [
                    Container(
                      width: 6,
                      height: 6,
                      decoration: const BoxDecoration(
                        shape: BoxShape.circle,
                        color: Color(0xFF00F3FF),
                        boxShadow: [
                          BoxShadow(
                            color: Color(0xFF00F3FF),
                            blurRadius: 6,
                            spreadRadius: 1,
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(width: 8),
                    const Text(
                      'HUD_VOICE_STREAM // LIVE',
                      style: TextStyle(
                        fontFamily: 'JetBrainsMono',
                        fontSize: 9,
                        color: Color(0xFF00F3FF),
                        letterSpacing: 2,
                        fontWeight: FontWeight.bold,
                      ),
                    ),
                  ],
                ),
              ],
            ),
          ),

          Expanded(
            child: _activeBubbles.isEmpty
                ? const SizedBox.shrink()
                : ListView.builder(
                    padding: const EdgeInsets.symmetric(vertical: 12, horizontal: 8),
                    reverse: true, // Newer bubbles float up from the bottom
                    itemCount: _activeBubbles.length,
                    itemBuilder: (context, index) {
                      // Reversed list mapping: bottom to top
                      final msg = _activeBubbles[_activeBubbles.length - 1 - index];
                      return FloatingBubbleWidget(
                        key: ValueKey('${msg.timestamp.millisecondsSinceEpoch}_${msg.content.hashCode}'),
                        message: msg,
                        onExpired: () {
                          if (mounted) {
                            setState(() {
                              _activeBubbles.remove(msg);
                            });
                          }
                        },
                      );
                    },
                  ),
          ),
        ],
      ),
    );
  }
}

/// A premium glassmorphic speech capsule with entrance scaling, exit fading,
/// and slow floating bobbing micro-animations.
class FloatingBubbleWidget extends StatefulWidget {
  final Message message;
  final VoidCallback onExpired;

  const FloatingBubbleWidget({
    super.key,
    required this.message,
    required this.onExpired,
  });

  @override
  State<FloatingBubbleWidget> createState() => _FloatingBubbleWidgetState();
}

class _FloatingBubbleWidgetState extends State<FloatingBubbleWidget>
    with TickerProviderStateMixin {
  late AnimationController _entryExitController;
  late AnimationController _bobController;
  late Animation<double> _opacityAnimation;
  late Animation<double> _slideAnimation;
  late Animation<double> _scaleAnimation;
  late Animation<double> _bobAnimation;
  Timer? _lifetimeTimer;

  @override
  void initState() {
    super.initState();

    // 1. Entry & Exit animations (scale up, slide up, fade)
    _entryExitController = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 600),
    );

    _opacityAnimation = Tween<double>(begin: 0.0, end: 1.0).animate(
      CurvedAnimation(
        parent: _entryExitController,
        curve: const Interval(0.0, 0.6, curve: Curves.easeOut),
      ),
    );

    _scaleAnimation = Tween<double>(begin: 0.85, end: 1.0).animate(
      CurvedAnimation(
        parent: _entryExitController,
        curve: const Interval(0.0, 0.8, curve: Curves.elasticOut),
      ),
    );

    _slideAnimation = Tween<double>(begin: 40.0, end: 0.0).animate(
      CurvedAnimation(
        parent: _entryExitController,
        curve: const Interval(0.0, 0.7, curve: Curves.easeOutCubic),
      ),
    );

    // 2. Slow, continuous floating bobbing animation
    _bobController = AnimationController(
      vsync: this,
      duration: const Duration(seconds: 4),
    )..repeat(reverse: true);

    _bobAnimation = Tween<double>(begin: -4.0, end: 4.0).animate(
      CurvedAnimation(
        parent: _bobController,
        curve: Curves.easeInOutSine,
      ),
    );

    // Start entry animation
    _entryExitController.forward().then((_) {
      // Calculate dynamic reading duration: base 4.5s + 35ms per character, capped between 5s and 12s
      final textLength = widget.message.content.length;
      final readDurationMs = (4500 + (textLength * 35)).clamp(5000, 12000);

      _lifetimeTimer = Timer(Duration(milliseconds: readDurationMs), () {
        if (mounted) {
          _startExit();
        }
      });
    });
  }

  void _startExit() {
    // Override the slide animation for exit (slide upwards out of screen)
    _slideAnimation = Tween<double>(begin: 0.0, end: -40.0).animate(
      CurvedAnimation(
        parent: _entryExitController,
        curve: Curves.easeInCubic,
      ),
    );

    _entryExitController.reverse().then((_) {
      widget.onExpired();
    });
  }

  @override
  void dispose() {
    _lifetimeTimer?.cancel();
    _entryExitController.dispose();
    _bobController.dispose();
    super.dispose();
  }

  Color _roleColor(String role) {
    switch (role) {
      case 'user':
        return const Color(0xFFBC00FF); // Purple
      case 'system':
        return const Color(0xFFFF3366); // Rose
      default:
        return const Color(0xFF00F3FF); // Cyan
    }
  }

  String _roleLabel(String role) {
    switch (role) {
      case 'user':
        return '//USER';
      case 'system':
        return '//SYSTEM';
      default:
        return '//MIRA';
    }
  }

  @override
  Widget build(BuildContext context) {
    final roleColor = _roleColor(widget.message.role);

    return AnimatedBuilder(
      animation: Listenable.merge([_entryExitController, _bobController]),
      builder: (context, child) {
        return Transform.translate(
          offset: Offset(0, _slideAnimation.value + _bobAnimation.value),
          child: Transform.scale(
            scale: _scaleAnimation.value,
            child: Opacity(
              opacity: _opacityAnimation.value,
              child: child,
            ),
          ),
        );
      },
      child: Center(
        child: Container(
          margin: const EdgeInsets.symmetric(vertical: 8, horizontal: 16),
          constraints: const BoxConstraints(maxWidth: 450),
          decoration: BoxDecoration(
            color: const Color(0xDD090912), // Deep premium black
            borderRadius: BorderRadius.circular(18),
            border: Border.all(
              color: roleColor.withOpacity(0.45),
              width: 1.2,
            ),
            boxShadow: [
              BoxShadow(
                color: roleColor.withOpacity(0.18),
                blurRadius: 18,
                spreadRadius: 2,
              ),
            ],
          ),
          child: ClipRRect(
            borderRadius: BorderRadius.circular(18),
            child: BackdropFilter(
              filter: ImageFilter.blur(sigmaX: 10, sigmaY: 10),
              child: Padding(
                padding: const EdgeInsets.all(16),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        Text(
                          _roleLabel(widget.message.role),
                          style: TextStyle(
                            fontFamily: 'JetBrainsMono',
                            fontSize: 10,
                            color: roleColor,
                            fontWeight: FontWeight.bold,
                            letterSpacing: 2,
                          ),
                        ),
                        Text(
                          '${DateTime.now().hour.toString().padLeft(2, '0')}:${DateTime.now().minute.toString().padLeft(2, '0')}',
                          style: const TextStyle(
                            fontFamily: 'JetBrainsMono',
                            fontSize: 9,
                            color: Colors.white30,
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 8),
                    Text(
                      widget.message.content,
                      style: const TextStyle(
                        fontFamily: 'JetBrainsMono',
                        fontSize: 12.5,
                        color: Colors.white,
                        height: 1.45,
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
