import 'package:flutter/material.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'screens/village_login_screen.dart';
import 'screens/village_workspace_screen.dart';
import 'services/api_service.dart';
import 'services/app_updater_service.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  runApp(const KopdesLpgApp());
}

class KopdesLpgApp extends StatefulWidget {
  const KopdesLpgApp({super.key});

  @override
  State<KopdesLpgApp> createState() => _KopdesLpgAppState();
}

class _KopdesLpgAppState extends State<KopdesLpgApp> with WidgetsBindingObserver {
  final GlobalKey<NavigatorState> _navigatorKey = GlobalKey<NavigatorState>();

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    WidgetsBinding.instance.addPostFrameCallback((_) {
      _autoCheckUpdate();
    });
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) {
      _autoCheckUpdate();
    }
  }

  Future<void> _autoCheckUpdate() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      final baseUrl = prefs.getString('kopdes_server_url') ?? KopdesApiService.defaultBaseUrl;
      final ctx = _navigatorKey.currentContext;
      if (ctx != null && ctx.mounted) {
        await AppUpdaterService.checkAndPromptIfAvailable(ctx, baseUrl);
      }
    } catch (_) {
      // ignore startup/test binding issues
    }
  }

  @override
  Widget build(BuildContext context) {
    const primaryRed = Color(0xFFCC2331);
    const inkDark = Color(0xFF141416);

    return MaterialApp(
      navigatorKey: _navigatorKey,
      title: 'Kopdes Merah Putih LPG',
      debugShowCheckedModeBanner: false,
      theme: ThemeData(
        useMaterial3: true,
        scaffoldBackgroundColor: const Color(0xFFF4F5F7),
        colorScheme: ColorScheme.fromSeed(
          seedColor: primaryRed,
          primary: primaryRed,
          surface: Colors.white,
        ),
        appBarTheme: const AppBarTheme(
          elevation: 0,
          scrolledUnderElevation: 0,
          centerTitle: false,
        ),
        cardTheme: CardThemeData(
          elevation: 0,
          color: Colors.white,
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(20),
            side: const BorderSide(color: Color(0xFFE7E7EE)),
          ),
        ),
        inputDecorationTheme: InputDecorationTheme(
          filled: true,
          fillColor: const Color(0xFFF8F9FB),
          isDense: true,
          contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 13),
          border: OutlineInputBorder(
            borderRadius: BorderRadius.circular(14),
            borderSide: const BorderSide(color: Color(0xFFE0E2EA)),
          ),
          enabledBorder: OutlineInputBorder(
            borderRadius: BorderRadius.circular(14),
            borderSide: const BorderSide(color: Color(0xFFE0E2EA)),
          ),
          focusedBorder: OutlineInputBorder(
            borderRadius: BorderRadius.circular(14),
            borderSide: const BorderSide(color: primaryRed, width: 1.6),
          ),
        ),
        elevatedButtonTheme: ElevatedButtonThemeData(
          style: ElevatedButton.styleFrom(
            elevation: 0,
            padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 13),
            shape: RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(14),
            ),
            textStyle: const TextStyle(fontWeight: FontWeight.w800, fontSize: 13),
          ),
        ),
        outlinedButtonTheme: OutlinedButtonThemeData(
          style: OutlinedButton.styleFrom(
            padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
            side: const BorderSide(color: Color(0xFFDADCE4)),
            shape: RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(14),
            ),
            textStyle: const TextStyle(fontWeight: FontWeight.w700, fontSize: 13),
          ),
        ),
        navigationBarTheme: NavigationBarThemeData(
          backgroundColor: Colors.white,
          indicatorColor: const Color(0xFFFFE5E8),
          labelTextStyle: WidgetStateProperty.resolveWith((states) {
            final selected = states.contains(WidgetState.selected);
            return TextStyle(
              fontSize: 12,
              fontWeight: selected ? FontWeight.w800 : FontWeight.w600,
              color: selected ? primaryRed : inkDark.withValues(alpha: 0.65),
            );
          }),
          iconTheme: WidgetStateProperty.resolveWith((states) {
            final selected = states.contains(WidgetState.selected);
            return IconThemeData(
              color: selected ? primaryRed : inkDark.withValues(alpha: 0.6),
            );
          }),
        ),
      ),
      home: const _AuthGateScreen(),
    );
  }
}

class _AuthGateScreen extends StatefulWidget {
  const _AuthGateScreen();

  @override
  State<_AuthGateScreen> createState() => _AuthGateScreenState();
}

class _AuthGateScreenState extends State<_AuthGateScreen> {
  @override
  void initState() {
    super.initState();
    _resolveSession();
  }

  Future<void> _resolveSession() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      final savedDesa = prefs.getString('kopdes_logged_in_desa') ?? '';
      final token = prefs.getString('kopdes_session_token') ?? '';
      final baseUrl = prefs.getString('kopdes_server_url') ?? KopdesApiService.defaultBaseUrl;
      final petugas = prefs.getString('kopdes_petugas') ??
          prefs.getString('kopdes_logged_in_username') ??
          '';

      if (savedDesa.isNotEmpty && token.isNotEmpty) {
        final api = KopdesApiService(baseUrl: baseUrl, sessionToken: token);
        final village = await api.fetchVillageHealth(savedDesa);
        if (!mounted) return;
        Navigator.of(context).pushReplacement(
          MaterialPageRoute(
            builder: (_) => VillageWorkspaceScreen(
              village: village,
              petugasName: petugas,
              apiService: api,
            ),
          ),
        );
        return;
      }
    } catch (_) {
      // fall through to login screen
    }

    if (!mounted) return;
    Navigator.of(context).pushReplacement(
      MaterialPageRoute(builder: (_) => const VillageLoginScreen()),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: const Color(0xFFFAF9FB),
      body: Center(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Image.asset('assets/images/logo-kdkmp.png', width: 64, height: 64),
            const SizedBox(height: 16),
            const SizedBox(
              width: 24,
              height: 24,
              child: CircularProgressIndicator(strokeWidth: 2.4),
            ),
          ],
        ),
      ),
    );
  }
}
