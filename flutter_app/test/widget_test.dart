import 'package:flutter_test/flutter_test.dart';
import 'package:kopdes_lpg_app/main.dart';

void main() {
  testWidgets('KopdesLpgApp renders village selector title', (WidgetTester tester) async {
    await tester.pumpWidget(const KopdesLpgApp());
    expect(find.text('Kopdes Merah Putih'), findsOneWidget);
  });
}
