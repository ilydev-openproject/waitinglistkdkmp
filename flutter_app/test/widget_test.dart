import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:kopdes_lpg_app/screens/village_login_screen.dart';

void main() {
  testWidgets('VillageLoginScreen renders Kopdes login UI', (WidgetTester tester) async {
    await tester.pumpWidget(const MaterialApp(home: VillageLoginScreen()));
    expect(find.text('Kopdes Merah Putih'), findsOneWidget);
    expect(find.text('Masuk Sekarang'), findsOneWidget);
  });
}
