// This is a basic Flutter widget test.
import 'package:flutter_test/flutter_test.dart';
import 'package:provider/provider.dart';
import 'package:mira_ai/main.dart';
import 'package:mira_ai/state/app_state.dart';

void main() {
  testWidgets('Smoke test MiraApp instantiation', (WidgetTester tester) async {
    await tester.pumpWidget(
      ChangeNotifierProvider(
        create: (_) => AppState(),
        child: const MiraApp(),
      ),
    );
  });
}
