import 'package:flutter/material.dart';
import 'package:shared_preferences/shared_preferences.dart';
import '../models/kopdes_models.dart';
import '../services/api_service.dart';
import '../services/app_updater_service.dart';
import 'village_workspace_screen.dart';

class VillageSelectorScreen extends StatefulWidget {
  const VillageSelectorScreen({super.key});

  @override
  State<VillageSelectorScreen> createState() => _VillageSelectorScreenState();
}

class _VillageSelectorScreenState extends State<VillageSelectorScreen> {
  final TextEditingController _petugasController = TextEditingController();
  final TextEditingController _serverUrlController = TextEditingController(
    text: KopdesApiService.defaultBaseUrl,
  );
  final TextEditingController _searchController = TextEditingController();

  List<VillageInfo> _villages = [];
  String _search = '';
  String _sessionToken = '';
  bool _loading = true;
  String _error = '';

  @override
  void initState() {
    super.initState();
    _initAndFetch();
  }

  @override
  void dispose() {
    _petugasController.dispose();
    _serverUrlController.dispose();
    _searchController.dispose();
    super.dispose();
  }

  Future<void> _initAndFetch() async {
    final prefs = await SharedPreferences.getInstance();
    _petugasController.text = prefs.getString('kopdes_petugas') ?? '';
    _serverUrlController.text =
        prefs.getString('kopdes_server_url') ?? KopdesApiService.defaultBaseUrl;
    _sessionToken = prefs.getString('kopdes_session_token') ?? '';
    await _loadVillages();
    if (mounted) {
      AppUpdaterService.checkAndPromptIfAvailable(
        context,
        _serverUrlController.text.trim(),
      );
    }
  }

  Future<void> _loadVillages() async {
    setState(() {
      _loading = true;
      _error = '';
    });
    try {
      final api = KopdesApiService(
        baseUrl: _serverUrlController.text.trim(),
        sessionToken: _sessionToken,
      );
      final list = await api.fetchVillages();
      if (!mounted) return;
      setState(() {
        _villages = list;
        _loading = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _error = e.toString().replaceFirst('Exception: ', '');
        _loading = false;
      });
    }
  }

  Future<void> _openVillage(VillageInfo village) async {
    if (village.maintenance) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('${village.kopdesName} sedang dalam pemeliharaan.')),
      );
      return;
    }

    final prefs = await SharedPreferences.getInstance();
    await prefs.setString('kopdes_petugas', _petugasController.text.trim());
    await prefs.setString('kopdes_server_url', _serverUrlController.text.trim());
    await prefs.setString('kopdes_last_desa', village.slug);

    if (!mounted) return;
    Navigator.of(context).push(
      MaterialPageRoute(
        builder: (_) => VillageWorkspaceScreen(
          village: village,
          petugasName: _petugasController.text.trim(),
          apiService: KopdesApiService(
            baseUrl: _serverUrlController.text.trim(),
            sessionToken: _sessionToken,
          ),
        ),
      ),
    );
  }

  void _openSettingsSheet() {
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
              'Pengaturan Aplikasi & Petugas',
              style: TextStyle(fontSize: 17, fontWeight: FontWeight.w800),
            ),
            const SizedBox(height: 14),
            TextField(
              controller: _petugasController,
              decoration: const InputDecoration(
                labelText: 'Nama Petugas',
                hintText: 'Contoh: Ilyas',
                prefixIcon: Icon(Icons.badge_outlined),
              ),
            ),
            const SizedBox(height: 12),
            TextField(
              controller: _serverUrlController,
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
                  backgroundColor: const Color(0xFFCC2331),
                  foregroundColor: Colors.white,
                ),
                onPressed: () async {
                  final prefs = await SharedPreferences.getInstance();
                  await prefs.setString('kopdes_petugas', _petugasController.text.trim());
                  await prefs.setString('kopdes_server_url', _serverUrlController.text.trim());
                  if (ctx.mounted) Navigator.pop(ctx);
                  await _loadVillages();
                },
                child: const Text('Simpan & Muat Ulang'),
              ),
            ),
          ],
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final q = _search.trim().toLowerCase();
    final filtered = _villages.where((v) {
      if (q.isEmpty) return true;
      return v.desa.toLowerCase().contains(q) ||
          v.kopdesName.toLowerCase().contains(q) ||
          v.kecamatan.toLowerCase().contains(q);
    }).toList();

    final activeVillages = filtered.where((v) => !v.maintenance).toList();
    final maintenanceVillages = filtered.where((v) => v.maintenance).toList();

    return Scaffold(
      body: RefreshIndicator(
        onRefresh: _loadVillages,
        child: CustomScrollView(
          slivers: [
            SliverToBoxAdapter(
              child: Container(
                padding: EdgeInsets.fromLTRB(
                  20,
                  MediaQuery.of(context).padding.top + 16,
                  20,
                  24,
                ),
                decoration: const BoxDecoration(
                  gradient: LinearGradient(
                    colors: [Color(0xFFD92636), Color(0xFF96121E)],
                    begin: Alignment.topLeft,
                    end: Alignment.bottomRight,
                  ),
                  borderRadius: BorderRadius.vertical(bottom: Radius.circular(30)),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Container(
                          width: 48,
                          height: 48,
                          padding: const EdgeInsets.all(6),
                          decoration: BoxDecoration(
                            color: Colors.white,
                            borderRadius: BorderRadius.circular(16),
                            boxShadow: [
                              BoxShadow(
                                color: Colors.black.withValues(alpha: 0.14),
                                blurRadius: 10,
                                offset: const Offset(0, 4),
                              ),
                            ],
                          ),
                          child: Image.asset(
                            'assets/images/logo-kdkmp.png',
                            fit: BoxFit.contain,
                          ),
                        ),
                        const SizedBox(width: 12),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              const Text(
                                'Kopdes Merah Putih',
                                style: TextStyle(
                                  color: Colors.white,
                                  fontSize: 20,
                                  fontWeight: FontWeight.w900,
                                  letterSpacing: -0.3,
                                ),
                              ),
                              Text(
                                'Waiting List Gas LPG • Mobile App',
                                style: TextStyle(
                                  color: Colors.white.withValues(alpha: 0.85),
                                  fontSize: 12,
                                  fontWeight: FontWeight.w500,
                                ),
                              ),
                            ],
                          ),
                        ),
                        IconButton(
                          onPressed: _openSettingsSheet,
                          icon: const Icon(Icons.tune_rounded, color: Colors.white),
                          tooltip: 'Pengaturan',
                        ),
                        IconButton(
                          onPressed: _loadVillages,
                          icon: const Icon(Icons.refresh_rounded, color: Colors.white),
                          tooltip: 'Refresh',
                        ),
                      ],
                    ),
                    const SizedBox(height: 18),
                    TextField(
                      controller: _searchController,
                      onChanged: (v) => setState(() => _search = v),
                      decoration: InputDecoration(
                        hintText: 'Cari nama desa atau kecamatan...',
                        prefixIcon: const Icon(Icons.search_rounded),
                        suffixIcon: _search.isNotEmpty
                            ? IconButton(
                                icon: const Icon(Icons.close),
                                onPressed: () {
                                  _searchController.clear();
                                  setState(() => _search = '');
                                },
                              )
                            : null,
                        fillColor: Colors.white,
                        border: OutlineInputBorder(
                          borderRadius: BorderRadius.circular(16),
                          borderSide: BorderSide.none,
                        ),
                        enabledBorder: OutlineInputBorder(
                          borderRadius: BorderRadius.circular(16),
                          borderSide: BorderSide.none,
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            ),
            SliverPadding(
              padding: const EdgeInsets.fromLTRB(16, 16, 16, 32),
              sliver: SliverList(
                delegate: SliverChildListDelegate([
                  if (_loading)
                    const Padding(
                      padding: EdgeInsets.symmetric(vertical: 48),
                      child: Center(child: CircularProgressIndicator()),
                    )
                  else if (_error.isNotEmpty)
                    Card(
                      child: Padding(
                        padding: const EdgeInsets.all(18),
                        child: Column(
                          children: [
                            Icon(Icons.wifi_off_rounded, size: 36, color: Colors.red.shade400),
                            const SizedBox(height: 8),
                            Text(_error, textAlign: TextAlign.center),
                            const SizedBox(height: 12),
                            ElevatedButton.icon(
                              onPressed: _loadVillages,
                              icon: const Icon(Icons.refresh),
                              label: const Text('Coba Lagi'),
                            ),
                          ],
                        ),
                      ),
                    )
                  else ...[
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        Text(
                          'PILIH DESA (${activeVillages.length})',
                          style: const TextStyle(
                            fontSize: 11,
                            fontWeight: FontWeight.w800,
                            color: Color(0xFF6B6B75),
                            letterSpacing: 0.9,
                          ),
                        ),
                        InkWell(
                          onTap: _openSettingsSheet,
                          borderRadius: BorderRadius.circular(999),
                          child: Container(
                            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
                            decoration: BoxDecoration(
                              color: Colors.white,
                              borderRadius: BorderRadius.circular(999),
                              border: Border.all(color: const Color(0xFFE0E2EA)),
                            ),
                            child: Row(
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                const Icon(Icons.person_outline, size: 14, color: Color(0xFFCC2331)),
                                const SizedBox(width: 4),
                                Text(
                                  _petugasController.text.trim().isNotEmpty
                                      ? _petugasController.text.trim()
                                      : 'Set Petugas',
                                  style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w700),
                                ),
                              ],
                            ),
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 10),
                    ...activeVillages.map((v) => _VillageCard(village: v, onTap: () => _openVillage(v))),
                    if (maintenanceVillages.isNotEmpty) ...[
                      const SizedBox(height: 18),
                      const Text(
                        'UNDER MAINTENANCE',
                        style: TextStyle(
                          fontSize: 11,
                          fontWeight: FontWeight.w800,
                          color: Color(0xFF8C8C96),
                          letterSpacing: 0.9,
                        ),
                      ),
                      const SizedBox(height: 10),
                      ...maintenanceVillages.map(
                        (v) => Opacity(
                          opacity: 0.55,
                          child: _VillageCard(village: v, onTap: () => _openVillage(v)),
                        ),
                      ),
                    ],
                  ],
                ]),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _VillageCard extends StatelessWidget {
  final VillageInfo village;
  final VoidCallback onTap;

  const _VillageCard({required this.village, required this.onTap});

  @override
  Widget build(BuildContext context) {
    final badgeColor = village.maintenance
        ? const Color(0xFF71717A)
        : village.sheetConfigured
            ? const Color(0xFF16794C)
            : const Color(0xFF9A5B00);
    final badgeBg = village.maintenance
        ? const Color(0xFFF4F4F5)
        : village.sheetConfigured
            ? const Color(0xFFEAFBF0)
            : const Color(0xFFFFF4E5);
    final badgeText = village.maintenance
        ? 'Maintenance'
        : village.sheetConfigured
            ? 'Aktif'
            : 'Perlu Setup';

    return Container(
      margin: const EdgeInsets.only(bottom: 10),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(20),
        border: Border.all(color: const Color(0xFFE7E7EE)),
      ),
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(20),
        child: Padding(
          padding: const EdgeInsets.all(14),
          child: Row(
            children: [
              Container(
                width: 46,
                height: 46,
                padding: const EdgeInsets.all(6),
                decoration: BoxDecoration(
                  color: village.maintenance ? const Color(0xFFF4F4F5) : const Color(0xFFFFF5F5),
                  borderRadius: BorderRadius.circular(14),
                  border: Border.all(
                    color: village.maintenance ? const Color(0xFFE5E7EB) : const Color(0xFFFEE2E2),
                  ),
                ),
                child: Image.asset(
                  'assets/images/logo-kdkmp.png',
                  fit: BoxFit.contain,
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      'Desa ${village.desa}',
                      style: const TextStyle(
                        fontSize: 15,
                        fontWeight: FontWeight.w800,
                        color: Color(0xFF141416),
                      ),
                    ),
                    const SizedBox(height: 2),
                    Text(
                      '${village.kecamatan} • ${village.kabupaten}',
                      style: const TextStyle(fontSize: 12, color: Color(0xFF6B6B75)),
                    ),
                  ],
                ),
              ),
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
                decoration: BoxDecoration(
                  color: badgeBg,
                  borderRadius: BorderRadius.circular(999),
                ),
                child: Text(
                  badgeText,
                  style: TextStyle(fontSize: 11, fontWeight: FontWeight.w800, color: badgeColor),
                ),
              ),
              const SizedBox(width: 4),
              const Icon(Icons.chevron_right_rounded, color: Color(0xFF9CA3AF)),
            ],
          ),
        ),
      ),
    );
  }
}
