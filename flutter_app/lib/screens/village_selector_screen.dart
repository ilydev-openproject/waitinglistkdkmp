import 'package:flutter/material.dart';
import 'package:shared_preferences/shared_preferences.dart';
import '../models/kopdes_models.dart';
import '../services/api_service.dart';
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

  List<VillageInfo> _villages = [];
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
    super.dispose();
  }

  Future<void> _initAndFetch() async {
    final prefs = await SharedPreferences.getInstance();
    _petugasController.text = prefs.getString('kopdes_petugas') ?? '';
    _serverUrlController.text =
        prefs.getString('kopdes_server_url') ?? KopdesApiService.defaultBaseUrl;
    await _loadVillages();
  }

  Future<void> _loadVillages() async {
    setState(() {
      _loading = true;
      _error = '';
    });
    try {
      final api = KopdesApiService(baseUrl: _serverUrlController.text.trim());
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
          apiService: KopdesApiService(baseUrl: _serverUrlController.text.trim()),
        ),
      ),
    );
  }

  void _openSettingsDialog() {
    showDialog<void>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Pengaturan Server & Petugas'),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            TextField(
              controller: _petugasController,
              decoration: const InputDecoration(
                labelText: 'Nama Petugas',
                hintText: 'Contoh: Ilyas',
                border: OutlineInputBorder(),
              ),
            ),
            const SizedBox(height: 12),
            TextField(
              controller: _serverUrlController,
              decoration: const InputDecoration(
                labelText: 'URL Backend Server',
                border: OutlineInputBorder(),
              ),
            ),
          ],
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx),
            child: const Text('Batal'),
          ),
          ElevatedButton(
            onPressed: () async {
              final prefs = await SharedPreferences.getInstance();
              await prefs.setString('kopdes_petugas', _petugasController.text.trim());
              await prefs.setString('kopdes_server_url', _serverUrlController.text.trim());
              if (ctx.mounted) Navigator.pop(ctx);
              await _loadVillages();
            },
            child: const Text('Simpan & Muat Ulang'),
          ),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final activeVillages = _villages.where((v) => !v.maintenance).toList();
    final maintenanceVillages = _villages.where((v) => v.maintenance).toList();

    return Scaffold(
      backgroundColor: const Color(0xFFF6F6F8),
      appBar: AppBar(
        backgroundColor: const Color(0xFFCC2331),
        foregroundColor: Colors.white,
        title: const Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              'Kopdes Merah Putih',
              style: TextStyle(fontSize: 18, fontWeight: FontWeight.w800),
            ),
            Text(
              'Waiting List LPG • NFC & ML Kit OCR',
              style: TextStyle(fontSize: 12, color: Colors.white70),
            ),
          ],
        ),
        actions: [
          IconButton(
            onPressed: _openSettingsDialog,
            icon: const Icon(Icons.settings),
            tooltip: 'Pengaturan',
          ),
          IconButton(
            onPressed: _loadVillages,
            icon: const Icon(Icons.refresh),
            tooltip: 'Refresh',
          ),
        ],
      ),
      body: RefreshIndicator(
        onRefresh: _loadVillages,
        child: ListView(
          padding: const EdgeInsets.all(16),
          children: [
            Card(
              shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
              child: Padding(
                padding: const EdgeInsets.all(14),
                child: TextField(
                  controller: _petugasController,
                  decoration: const InputDecoration(
                    labelText: 'Nama Petugas Input / Pengambilan',
                    hintText: 'Masukkan nama Anda (opsional)',
                    prefixIcon: Icon(Icons.person_outline),
                    border: OutlineInputBorder(),
                    isDense: true,
                  ),
                ),
              ),
            ),
            const SizedBox(height: 16),
            if (_loading)
              const Padding(
                padding: EdgeInsets.symmetric(vertical: 48),
                child: Center(child: CircularProgressIndicator()),
              )
            else if (_error.isNotEmpty)
              Card(
                color: Colors.red.shade50,
                child: Padding(
                  padding: const EdgeInsets.all(16),
                  child: Column(
                    children: [
                      Text(_error, style: TextStyle(color: Colors.red.shade900)),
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
              const Text(
                'DESA AKTIF',
                style: TextStyle(
                  fontSize: 12,
                  fontWeight: FontWeight.w800,
                  color: Colors.black54,
                  letterSpacing: 0.8,
                ),
              ),
              const SizedBox(height: 8),
              ...activeVillages.map((v) => _VillageCard(village: v, onTap: () => _openVillage(v))),
              if (maintenanceVillages.isNotEmpty) ...[
                const SizedBox(height: 20),
                const Text(
                  'UNDER MAINTENANCE',
                  style: TextStyle(
                    fontSize: 12,
                    fontWeight: FontWeight.w800,
                    color: Colors.black45,
                    letterSpacing: 0.8,
                  ),
                ),
                const SizedBox(height: 8),
                ...maintenanceVillages.map(
                  (v) => Opacity(
                    opacity: 0.55,
                    child: _VillageCard(village: v, onTap: () => _openVillage(v)),
                  ),
                ),
              ],
            ],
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
    return Card(
      margin: const EdgeInsets.only(bottom: 10),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
      child: ListTile(
        onTap: onTap,
        contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
        leading: CircleAvatar(
          backgroundColor: village.maintenance ? Colors.grey.shade300 : const Color(0xFFFFECEE),
          child: Icon(
            village.maintenance ? Icons.build : Icons.storefront,
            color: village.maintenance ? Colors.grey.shade700 : const Color(0xFFCC2331),
          ),
        ),
        title: Text(
          village.kopdesName,
          style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 15),
        ),
        subtitle: Text(
          village.maintenance
              ? 'Under Maintenance'
              : '${village.kecamatan} • ${village.kabupaten}',
          style: const TextStyle(fontSize: 12),
        ),
        trailing: village.maintenance
            ? const Chip(label: Text('Maintenance', style: TextStyle(fontSize: 11)))
            : const Icon(Icons.chevron_right),
      ),
    );
  }
}
