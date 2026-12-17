import 'package:flutter/material.dart';
import 'package:shared_preferences/shared_preferences.dart';
import '../models/kopdes_models.dart';
import '../services/api_service.dart';
import 'village_selector_screen.dart';
import 'village_workspace_screen.dart';

class VillageLoginScreen extends StatefulWidget {
  const VillageLoginScreen({super.key});

  @override
  State<VillageLoginScreen> createState() => _VillageLoginScreenState();
}

class _VillageLoginScreenState extends State<VillageLoginScreen> {
  final TextEditingController _usernameCtrl = TextEditingController();
  final TextEditingController _passwordCtrl = TextEditingController();
  final TextEditingController _serverUrlCtrl = TextEditingController(
    text: KopdesApiService.defaultBaseUrl,
  );

  List<VillageInfo> _villages = [];
  String? _selectedDesaSlug; // null = Deteksi Otomatis
  bool _obscurePassword = true;
  bool _loading = false;
  String _errorMsg = '';

  @override
  void initState() {
    super.initState();
    _init();
  }

  @override
  void dispose() {
    _usernameCtrl.dispose();
    _passwordCtrl.dispose();
    _serverUrlCtrl.dispose();
    super.dispose();
  }

  Future<void> _init() async {
    final prefs = await SharedPreferences.getInstance();
    _serverUrlCtrl.text =
        prefs.getString('kopdes_server_url') ?? KopdesApiService.defaultBaseUrl;
    final lastUser = prefs.getString('kopdes_logged_in_username') ?? '';
    if (lastUser.isNotEmpty) {
      _usernameCtrl.text = lastUser;
    }
    try {
      final api = KopdesApiService(baseUrl: _serverUrlCtrl.text.trim());
      final list = await api.fetchVillages();
      if (mounted) {
        setState(() {
          _villages = list.where((v) => !v.maintenance).toList();
        });
      }
    } catch (_) {
      // keep manual/auto login working even if village list pre-fetch fails
    }
  }

  Future<void> _handleLogin() async {
    final username = _usernameCtrl.text.trim();
    final password = _passwordCtrl.text.trim();
    if (username.isEmpty || password.isEmpty) {
      setState(() => _errorMsg = 'Masukkan username dan password desa Anda.');
      return;
    }

    FocusScope.of(context).unfocus();
    setState(() {
      _loading = true;
      _errorMsg = '';
    });

    try {
      final baseUrl = _serverUrlCtrl.text.trim().isNotEmpty
          ? _serverUrlCtrl.text.trim()
          : KopdesApiService.defaultBaseUrl;
      final api = KopdesApiService(baseUrl: baseUrl);
      final res = await api.loginVillage(
        desaSlug: _selectedDesaSlug,
        username: username,
        password: password,
      );

      final prefs = await SharedPreferences.getInstance();
      await prefs.setString('kopdes_server_url', baseUrl);
      await prefs.setString('kopdes_session_token', res.token);
      await prefs.setString('kopdes_logged_in_desa', res.village.slug);
      await prefs.setString('kopdes_logged_in_username', res.username);
      final existingPetugas = prefs.getString('kopdes_petugas') ?? '';
      final petugasName = existingPetugas.isNotEmpty ? existingPetugas : res.username;

      if (!mounted) return;
      Navigator.of(context).pushReplacement(
        MaterialPageRoute(
          builder: (_) => VillageWorkspaceScreen(
            village: res.village,
            petugasName: petugasName,
            apiService: KopdesApiService(
              baseUrl: baseUrl,
              sessionToken: res.token,
            ),
          ),
        ),
      );
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _errorMsg = e.toString().replaceFirst('Exception: ', '');
        _loading = false;
      });
    }
  }

  void _openServerSettings() {
    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.white,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(28)),
      ),
      builder: (ctx) => Padding(
        padding: EdgeInsets.fromLTRB(
          20,
          14,
          20,
          MediaQuery.of(ctx).viewInsets.bottom + 24,
        ),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Center(
              child: Container(
                width: 42,
                height: 4,
                decoration: BoxDecoration(
                  color: Colors.grey.shade300,
                  borderRadius: BorderRadius.circular(999),
                ),
              ),
            ),
            const SizedBox(height: 16),
            const Text(
              'Pengaturan Server',
              style: TextStyle(fontSize: 17, fontWeight: FontWeight.w800),
            ),
            const SizedBox(height: 12),
            TextField(
              controller: _serverUrlCtrl,
              decoration: const InputDecoration(
                labelText: 'URL Backend Server',
                prefixIcon: Icon(Icons.dns_outlined),
              ),
            ),
            const SizedBox(height: 16),
            SizedBox(
              width: double.infinity,
              child: ElevatedButton(
                style: ElevatedButton.styleFrom(
                  backgroundColor: const Color(0xFF141416),
                  foregroundColor: Colors.white,
                ),
                onPressed: () async {
                  final prefs = await SharedPreferences.getInstance();
                  await prefs.setString('kopdes_server_url', _serverUrlCtrl.text.trim());
                  if (ctx.mounted) Navigator.pop(ctx);
                  await _init();
                },
                child: const Text('Simpan Server'),
              ),
            ),
          ],
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: const Color(0xFFFAF9FB),
      body: Stack(
        children: [
          // Subtle luxury ambient glow
          Positioned(
            top: -90,
            right: -70,
            child: Container(
              width: 260,
              height: 260,
              decoration: BoxDecoration(
                shape: BoxShape.circle,
                gradient: RadialGradient(
                  colors: [
                    const Color(0xFFCC2331).withValues(alpha: 0.14),
                    const Color(0xFFCC2331).withValues(alpha: 0.0),
                  ],
                ),
              ),
            ),
          ),
          Positioned(
            bottom: -100,
            left: -80,
            child: Container(
              width: 280,
              height: 280,
              decoration: BoxDecoration(
                shape: BoxShape.circle,
                gradient: RadialGradient(
                  colors: [
                    const Color(0xFF141416).withValues(alpha: 0.07),
                    const Color(0xFF141416).withValues(alpha: 0.0),
                  ],
                ),
              ),
            ),
          ),

          SafeArea(
            child: Center(
              child: SingleChildScrollView(
                padding: const EdgeInsets.fromLTRB(22, 16, 22, 24),
                child: ConstrainedBox(
                  constraints: const BoxConstraints(maxWidth: 420),
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Align(
                        alignment: Alignment.centerRight,
                        child: IconButton(
                          onPressed: _openServerSettings,
                          icon: const Icon(Icons.dns_outlined, color: Color(0xFF6B7280)),
                          tooltip: 'Pengaturan Server',
                        ),
                      ),

                      // Brand Emblem
                      Container(
                        width: 78,
                        height: 78,
                        padding: const EdgeInsets.all(12),
                        decoration: BoxDecoration(
                          color: Colors.white,
                          shape: BoxShape.circle,
                          border: Border.all(color: const Color(0xFFF3E4E6), width: 1.5),
                          boxShadow: [
                            BoxShadow(
                              color: const Color(0xFFCC2331).withValues(alpha: 0.12),
                              blurRadius: 24,
                              offset: const Offset(0, 10),
                            ),
                          ],
                        ),
                        child: Image.asset(
                          'assets/images/logo-kdkmp.png',
                          fit: BoxFit.contain,
                        ),
                      ),
                      const SizedBox(height: 18),

                      const Text(
                        'Kopdes Merah Putih',
                        textAlign: TextAlign.center,
                        style: TextStyle(
                          fontSize: 24,
                          fontWeight: FontWeight.w900,
                          color: Color(0xFF111827),
                          letterSpacing: -0.4,
                        ),
                      ),
                      const SizedBox(height: 6),
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 5),
                        decoration: BoxDecoration(
                          color: const Color(0xFFFFF1F2),
                          borderRadius: BorderRadius.circular(999),
                          border: Border.all(color: const Color(0xFFFECDD3)),
                        ),
                        child: const Text(
                          'Waiting List Gas LPG • Multi-Device',
                          style: TextStyle(
                            fontSize: 11,
                            fontWeight: FontWeight.w800,
                            color: Color(0xFFBE123C),
                          ),
                        ),
                      ),
                      const SizedBox(height: 24),

                      // Luxury Floating Login Card
                      Container(
                        padding: const EdgeInsets.all(22),
                        decoration: BoxDecoration(
                          color: Colors.white,
                          borderRadius: BorderRadius.circular(28),
                          border: Border.all(color: const Color(0xFFECEEF3)),
                          boxShadow: [
                            BoxShadow(
                              color: Colors.black.withValues(alpha: 0.05),
                              blurRadius: 28,
                              offset: const Offset(0, 14),
                            ),
                          ],
                        ),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            const Text(
                              'Masuk Akun Desa',
                              style: TextStyle(
                                fontSize: 17,
                                fontWeight: FontWeight.w900,
                                color: Color(0xFF111827),
                              ),
                            ),
                            const SizedBox(height: 3),
                            const Text(
                              'Sistem otomatis mengarahkan ke desa sesuai akun Anda.',
                              style: TextStyle(fontSize: 12, color: Color(0xFF6B7280)),
                            ),
                            const SizedBox(height: 18),

                            // Optional Village Selector (Auto-detected by default)
                            if (_villages.isNotEmpty) ...[
                              DropdownButtonFormField<String?>(
                                value: _selectedDesaSlug,
                                decoration: const InputDecoration(
                                  labelText: 'Desa Tujuan',
                                  prefixIcon: Icon(Icons.location_on_outlined),
                                ),
                                items: [
                                  const DropdownMenuItem<String?>(
                                    value: null,
                                    child: Text('Deteksi Otomatis dari Akun'),
                                  ),
                                  ..._villages.map(
                                    (v) => DropdownMenuItem<String?>(
                                      value: v.slug,
                                      child: Text('Desa ${v.desa}'),
                                    ),
                                  ),
                                ],
                                onChanged: (val) => setState(() => _selectedDesaSlug = val),
                              ),
                              const SizedBox(height: 12),
                            ],

                            TextField(
                              controller: _usernameCtrl,
                              textInputAction: TextInputAction.next,
                              autocorrect: false,
                              decoration: const InputDecoration(
                                labelText: 'Username Desa',
                                hintText: 'Contoh: pakem / prawoto',
                                prefixIcon: Icon(Icons.person_outline_rounded),
                              ),
                            ),
                            const SizedBox(height: 12),

                            TextField(
                              controller: _passwordCtrl,
                              obscureText: _obscurePassword,
                              textInputAction: TextInputAction.done,
                              onSubmitted: (_) => _handleLogin(),
                              decoration: InputDecoration(
                                labelText: 'Password',
                                prefixIcon: const Icon(Icons.lock_outline_rounded),
                                suffixIcon: IconButton(
                                  onPressed: () =>
                                      setState(() => _obscurePassword = !_obscurePassword),
                                  icon: Icon(
                                    _obscurePassword
                                        ? Icons.visibility_off_outlined
                                        : Icons.visibility_outlined,
                                  ),
                                ),
                              ),
                            ),

                            if (_errorMsg.isNotEmpty) ...[
                              const SizedBox(height: 12),
                              Container(
                                width: double.infinity,
                                padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
                                decoration: BoxDecoration(
                                  color: const Color(0xFFFEF2F2),
                                  borderRadius: BorderRadius.circular(12),
                                  border: Border.all(color: const Color(0xFFFECACA)),
                                ),
                                child: Text(
                                  _errorMsg,
                                  style: const TextStyle(
                                    fontSize: 12,
                                    fontWeight: FontWeight.w700,
                                    color: Color(0xFFB91C1C),
                                  ),
                                ),
                              ),
                            ],

                            const SizedBox(height: 18),

                            SizedBox(
                              width: double.infinity,
                              child: ElevatedButton(
                                style: ElevatedButton.styleFrom(
                                  backgroundColor: const Color(0xFFCC2331),
                                  foregroundColor: Colors.white,
                                  padding: const EdgeInsets.symmetric(vertical: 15),
                                  shape: RoundedRectangleBorder(
                                    borderRadius: BorderRadius.circular(16),
                                  ),
                                ),
                                onPressed: _loading ? null : _handleLogin,
                                child: _loading
                                    ? const SizedBox(
                                        width: 20,
                                        height: 20,
                                        child: CircularProgressIndicator(
                                          strokeWidth: 2.2,
                                          color: Colors.white,
                                        ),
                                      )
                                    : const Text(
                                        'Masuk Sekarang',
                                        style: TextStyle(
                                          fontSize: 15,
                                          fontWeight: FontWeight.w800,
                                        ),
                                      ),
                              ),
                            ),
                          ],
                        ),
                      ),
                      const SizedBox(height: 16),

                      TextButton.icon(
                        onPressed: () {
                          Navigator.of(context).push(
                            MaterialPageRoute(
                              builder: (_) => const VillageSelectorScreen(),
                            ),
                          );
                        },
                        icon: const Icon(Icons.explore_outlined, size: 17, color: Color(0xFF6B7280)),
                        label: const Text(
                          'Pilih Desa Tanpa Login (Setup Awal)',
                          style: TextStyle(
                            fontSize: 12,
                            fontWeight: FontWeight.w700,
                            color: Color(0xFF6B7280),
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}
