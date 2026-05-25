import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'state/app_state.dart';
import 'ui/home_screen.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  runApp(
    ChangeNotifierProvider(
      create: (_) => AppState(),
      child: const MiraApp(),
    ),
  );
}

class MiraApp extends StatelessWidget {
  const MiraApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'MIRA Core Console',
      debugShowCheckedModeBanner: false,
      theme: ThemeData(
        brightness: Brightness.dark,
        scaffoldBackgroundColor: const Color(0xFF020205),
        fontFamily: 'JetBrainsMono',
        colorScheme: ColorScheme.dark(
          primary: const Color(0xFF00F3FF),
          secondary: const Color(0xFFBC00FF),
          surface: const Color(0xFF0A0A12),
        ),
        textTheme: const TextTheme(
          bodyMedium: TextStyle(
            fontFamily: 'JetBrainsMono',
            color: Colors.white,
          ),
        ),
      ),
      home: const HomeScreen(),
    );
  }
}
