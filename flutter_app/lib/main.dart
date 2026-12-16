import 'package:flutter/material.dart';
import 'screens/village_selector_screen.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  runApp(const KopdesLpgApp());
}

class KopdesLpgApp extends StatelessWidget {
  const KopdesLpgApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'Kopdes Merah Putih LPG',
      debugShowCheckedModeBanner: false,
      theme: ThemeData(
        useMaterial3: true,
        colorScheme: ColorScheme.fromSeed(
          seedColor: const Color(0xFFCC2331),
          primary: const Color(0xFFCC2331),
        ),
      ),
      home: const VillageSelectorScreen(),
    );
  }
}
