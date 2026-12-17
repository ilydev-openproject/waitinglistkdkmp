import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:shared_preferences/shared_preferences.dart';
import '../models/kopdes_models.dart';
import '../services/api_service.dart';
import '../services/app_updater_service.dart';
import 'in_app_google_auth_screen.dart';
import 'village_login_screen.dart';

class VillageConfigTab extends StatefulWidget {
  final VillageInfo village;
  final String petugasName;
  final KopdesApiService apiService;
  final ValueChanged<VillageInfo> onVillageUpdated;
  final ValueChanged<String> onPetugasUpdated;
  final ValueChanged<String> onSessionUpdated;

  const VillageConfigTab({
    super.key,
    required this.village,
    required this.petugasName,
    required this.apiService,
    required this.onVillageUpdated,
    required this.onPetugasUpdated,
    required this.onSessionUpdated,
  });

  @override
  State<VillageConfigTab> createState() => _VillageConfigTabState();
}

class _VillageConfigTabState extends State<VillageConfigTab> {
  late VillageInfo _health;
  bool _loading = true;
  bool _saving = false;
  bool _provisioning = false;

  late final TextEditingController _kopdesCtrl;
  late final TextEditingController _kecamatanCtrl;
  late final TextEditingController _kabupatenCtrl;
  late final TextEditingController _geminiModelCtrl;
  final TextEditingController _geminiKeyCtrl = TextEditingController();
  final TextEditingController _gasUrlCtrl = TextEditingController();
  final TextEditingController _gasTokenCtrl = TextEditingController();
  final TextEditingController _allowedEmailsCtrl = TextEditingController();
  late final TextEditingController _loginUsernameCtrl;
  final TextEditingController _loginPasswordCtrl = TextEditingController();
  late final TextEditingController _petugasCtrl;
  late final TextEditingController _serverUrlCtrl;
  late bool _locked;
  late bool _authRequired;

  @override
  void initState() {
    super.initState();
    _health = widget.village;
    _locked = widget.village.locked;
    _authRequired = widget.village.authRequired;
    _kopdesCtrl = TextEditingController(text: widget.village.kopdesName);
    _kecamatanCtrl = TextEditingController(text: widget.village.kecamatan);
    _kabupatenCtrl = TextEditingController(text: widget.village.kabupaten);
    _geminiModelCtrl = TextEditingController(
      text: widget.village.geminiModel.isNotEmpty
          ? widget.village.geminiModel
          : 'gemini-3.5-flash-lite',
    );
    _loginUsernameCtrl = TextEditingController(text: widget.village.loginUsername);
    _petugasCtrl = TextEditingController(text: widget.petugasName);
    _serverUrlCtrl = TextEditingController(text: widget.apiService.baseUrl);
    _loadHealth();
  }

  @override
  void dispose() {
    _kopdesCtrl.dispose();
    _kecamatanCtrl.dispose();
    _kabupatenCtrl.dispose();
    _geminiModelCtrl.dispose();
    _geminiKeyCtrl.dispose();
    _gasUrlCtrl.dispose();
    _gasTokenCtrl.dispose();
    _allowedEmailsCtrl.dispose();
    _loginUsernameCtrl.dispose();
    _loginPasswordCtrl.dispose();
    _petugasCtrl.dispose();
    _serverUrlCtrl.dispose();
    super.dispose();
  }

  Future<void> _loadHealth() async {
    setState(() => _loading = true);
    try {
      final latest = await widget.apiService.fetchVillageHealth(widget.village.slug);
      if (!mounted) return;
      setState(() {
        _health = latest;
        _locked = latest.locked;
        _authRequired = latest.authRequired;
        _kopdesCtrl.text = latest.kopdesName;
        _kecamatanCtrl.text = latest.kecamatan;
        _kabupatenCtrl.text = latest.kabupaten;
        if (latest.geminiModel.isNotEmpty) {
          _geminiModelCtrl.text = latest.geminiModel;
        }
        if (latest.loginUsername.isNotEmpty) {
          _loginUsernameCtrl.text = latest.loginUsername;
        }
        _loading = false;
      });
      widget.onVillageUpdated(latest);
    } catch (_) {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _saveVillageConfig() async {
    setState(() => _saving = true);
    try {
      final updated = await widget.apiService.updateVillageConfig(
        desaSlug: widget.village.slug,
        kopdesName: _kopdesCtrl.text.trim(),
        kecamatan: _kecamatanCtrl.text.trim(),
        kabupaten: _kabupatenCtrl.text.trim(),
        locked: _locked,
        authRequired: _authRequired,
        allowedEmails: _allowedEmailsCtrl.text.trim().isNotEmpty
            ? _allowedEmailsCtrl.text.trim()
            : null,
        geminiModel: _geminiModelCtrl.text.trim(),
        geminiApiKey: _geminiKeyCtrl.text.trim(),
        gasWebappUrl: _gasUrlCtrl.text.trim().isNotEmpty ? _gasUrlCtrl.text.trim() : null,
        gasSecretToken:
            _gasTokenCtrl.text.trim().isNotEmpty ? _gasTokenCtrl.text.trim() : null,
        loginUsername: _loginUsernameCtrl.text.trim(),
        loginPassword: _loginPasswordCtrl.text.trim(),
      );
      if (!mounted) return;
      _geminiKeyCtrl.clear();
      _loginPasswordCtrl.clear();
      if (updated != null) {
        setState(() => _health = updated);
        widget.onVillageUpdated(updated);
      }
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Konfigurasi desa berhasil disimpan.')),
      );
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(e.toString().replaceFirst('Exception: ', ''))),
      );
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  Future<void> _logout() async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.remove('kopdes_logged_in_desa');
    await prefs.remove('kopdes_session_token');
    if (!mounted) return;
    Navigator.of(context).pushAndRemoveUntil(
      MaterialPageRoute(builder: (_) => const VillageLoginScreen()),
      (route) => false,
    );
  }

  Future<void> _saveLocalAppPrefs() async {
    final prefs = await SharedPreferences.getInstance();
    final petugas = _petugasCtrl.text.trim();
    final url = _serverUrlCtrl.text.trim();
    await prefs.setString('kopdes_petugas', petugas);
    if (url.isNotEmpty) {
      await prefs.setString('kopdes_server_url', url);
    }
    widget.onPetugasUpdated(petugas);
    if (!mounted) return;
    ScaffoldMessenger.of(context).showSnackBar(
      const SnackBar(content: Text('Pengaturan petugas & aplikasi HP disimpan.')),
    );
  }

  Future<void> _provisionWorkspace() async {
    setState(() => _provisioning = true);
    try {
      await widget.apiService.provisionVillage(widget.village.slug);
      await _loadHealth();
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Spreadsheet & Folder Drive berhasil dibuat otomatis!')),
      );
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(e.toString().replaceFirst('Exception: ', ''))),
      );
    } finally {
      if (mounted) setState(() => _provisioning = false);
    }
  }

  Future<void> _connectGoogleInApp() async {
    final res = await Navigator.of(context).push<GoogleAuthResult>(
      MaterialPageRoute(
        builder: (_) => InAppGoogleAuthScreen(
          baseUrl: widget.apiService.baseUrl,
          desaSlug: widget.village.slug,
        ),
      ),
    );
    if (res != null && res.token.isNotEmpty) {
      widget.onSessionUpdated(res.token);
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            res.email.isNotEmpty
                ? 'Akun Google terhubung (${res.email})!'
                : 'Akun Google berhasil terhubung!',
          ),
        ),
      );
      await _loadHealth();
    }
  }

  Future<void> _openExternal(String label, String url) async {
    if (url.trim().isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('$label belum tersedia.')),
      );
      return;
    }
    try {
      await AppUpdaterService.openExternalUrl(url);
    } catch (_) {
      _copyLink(label, url);
    }
  }

  void _copyLink(String label, String url) {
    if (url.trim().isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('$label belum tersedia.')),
      );
      return;
    }
    Clipboard.setData(ClipboardData(text: url));
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(content: Text('Link $label disalin ke clipboard.')),
    );
  }

  @override
  Widget build(BuildContext context) {
    final webUrl = '${widget.apiService.baseUrl}/${widget.village.slug}';

    return RefreshIndicator(
      onRefresh: _loadHealth,
      child: ListView(
        padding: const EdgeInsets.fromLTRB(16, 16, 16, 32),
        children: [
          // Status Integrasi Card
          _SectionCard(
            title: 'Status Koneksi & Layanan',
            trailing: _loading
                ? const SizedBox(
                    width: 16,
                    height: 16,
                    child: CircularProgressIndicator(strokeWidth: 2),
                  )
                : IconButton(
                    icon: const Icon(Icons.refresh, size: 20),
                    onPressed: _loadHealth,
                    visualDensity: VisualDensity.compact,
                  ),
            child: Column(
              children: [
                _StatusRow(
                  icon: Icons.table_chart_outlined,
                  label: 'Google Spreadsheet',
                  value: _health.sheetConfigured ? 'Terhubung' : 'Belum Terhubung',
                  ok: _health.sheetConfigured,
                ),
                const Divider(height: 18),
                _StatusRow(
                  icon: Icons.folder_outlined,
                  label: 'Arsip Foto Google Drive',
                  value: _health.driveEnabled ? 'Aktif' : 'Belum Aktif',
                  ok: _health.driveEnabled,
                ),
                const Divider(height: 18),
                _StatusRow(
                  icon: Icons.auto_awesome_outlined,
                  label: 'AI Vision OCR',
                  value: _health.aiConfigured
                      ? 'Aktif (${_health.geminiModel.isNotEmpty ? _health.geminiModel : 'Gemini'})'
                      : 'Fallback Lokal',
                  ok: _health.aiConfigured,
                ),
                const Divider(height: 18),
                _StatusRow(
                  icon: Icons.lock_outline,
                  label: 'Status Pendataan',
                  value: _health.locked ? 'Dikunci Admin' : 'Terbuka',
                  ok: !_health.locked,
                ),
                if (_health.ownerEmail.isNotEmpty) ...[
                  const Divider(height: 18),
                  _StatusRow(
                    icon: Icons.verified_user_outlined,
                    label: 'Akun Pemilik',
                    value: _health.ownerEmail,
                    ok: true,
                  ),
                ],
              ],
            ),
          ),
          const SizedBox(height: 14),

          // Tautan & Setup Google Card
          _SectionCard(
            title: 'Koneksi Google & Tautan Cepat',
            child: Column(
              children: [
                Row(
                  children: [
                    Expanded(
                      child: ElevatedButton.icon(
                        style: ElevatedButton.styleFrom(
                          backgroundColor: const Color(0xFFCC2331),
                          foregroundColor: Colors.white,
                        ),
                        onPressed: _connectGoogleInApp,
                        icon: const Icon(Icons.login_rounded, size: 17),
                        label: const Text('Hubungkan Google', style: TextStyle(fontSize: 12)),
                      ),
                    ),
                    const SizedBox(width: 8),
                    Expanded(
                      child: OutlinedButton.icon(
                        onPressed: _provisioning ? null : _provisionWorkspace,
                        icon: _provisioning
                            ? const SizedBox(
                                width: 15,
                                height: 15,
                                child: CircularProgressIndicator(strokeWidth: 2),
                              )
                            : const Icon(Icons.add_to_drive_rounded, size: 17),
                        label: Text(
                          _provisioning ? 'Membuat...' : 'Buat Sheet & Drive',
                          style: const TextStyle(fontSize: 12),
                        ),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 12),
                _CopyTile(
                  icon: Icons.table_view,
                  title: 'Buka Google Spreadsheet',
                  subtitle: _health.spreadsheetUrl.isNotEmpty
                      ? _health.spreadsheetUrl
                      : 'Belum terhubung',
                  onTap: () => _openExternal('Spreadsheet', _health.spreadsheetUrl),
                ),
                const Divider(height: 12),
                _CopyTile(
                  icon: Icons.cloud_outlined,
                  title: 'Buka Folder Google Drive',
                  subtitle: _health.driveFolderUrl.isNotEmpty
                      ? _health.driveFolderUrl
                      : 'Folder Drive belum tersedia',
                  onTap: () => _openExternal('Folder Drive', _health.driveFolderUrl),
                ),
                const Divider(height: 12),
                _CopyTile(
                  icon: Icons.public,
                  title: 'Buka Portal Web Desa',
                  subtitle: webUrl,
                  onTap: () => _openExternal('Portal Web', webUrl),
                ),
              ],
            ),
          ),
          const SizedBox(height: 14),

          // Pengaturan Desa Card
          _SectionCard(
            title: 'Konfigurasi Desa (${widget.village.desa})',
            child: Column(
              children: [
                TextField(
                  controller: _kopdesCtrl,
                  decoration: const InputDecoration(labelText: 'Nama Koperasi / Desa'),
                ),
                const SizedBox(height: 10),
                Row(
                  children: [
                    Expanded(
                      child: TextField(
                        controller: _kecamatanCtrl,
                        decoration: const InputDecoration(labelText: 'Kecamatan'),
                      ),
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      child: TextField(
                        controller: _kabupatenCtrl,
                        decoration: const InputDecoration(labelText: 'Kabupaten'),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 10),
                TextField(
                  controller: _geminiModelCtrl,
                  decoration: const InputDecoration(
                    labelText: 'Model AI Gemini',
                    hintText: 'gemini-3.5-flash-lite',
                  ),
                ),
                const SizedBox(height: 10),
                TextField(
                  controller: _geminiKeyCtrl,
                  obscureText: true,
                  decoration: const InputDecoration(
                    labelText: 'Ganti Gemini API Key (Opsional)',
                    hintText: 'Kosongkan jika tidak diubah',
                  ),
                ),
                const SizedBox(height: 10),
                TextField(
                  controller: _gasUrlCtrl,
                  decoration: const InputDecoration(
                    labelText: 'GAS Web App URL (Opsional)',
                    hintText: 'https://script.google.com/macros/s/.../exec',
                  ),
                ),
                const SizedBox(height: 10),
                TextField(
                  controller: _gasTokenCtrl,
                  decoration: const InputDecoration(
                    labelText: 'GAS Secret Token (Opsional)',
                  ),
                ),
                const SizedBox(height: 10),
                TextField(
                  controller: _allowedEmailsCtrl,
                  decoration: const InputDecoration(
                    labelText: 'Email Petugas Diizinkan (Opsional)',
                    hintText: 'Pisahkan dengan koma',
                  ),
                ),
                const SizedBox(height: 12),
                Container(
                  padding: const EdgeInsets.all(12),
                  decoration: BoxDecoration(
                    color: const Color(0xFFF8F9FB),
                    borderRadius: BorderRadius.circular(14),
                    border: Border.all(color: const Color(0xFFE5E7EB)),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const Text(
                        'Akun Login Desa (Multi-Device)',
                        style: TextStyle(fontSize: 12, fontWeight: FontWeight.w800),
                      ),
                      const SizedBox(height: 8),
                      TextField(
                        controller: _loginUsernameCtrl,
                        decoration: InputDecoration(
                          labelText: 'Username Login Desa',
                          hintText: 'Contoh: ${widget.village.slug}',
                          fillColor: Colors.white,
                        ),
                      ),
                      const SizedBox(height: 8),
                      TextField(
                        controller: _loginPasswordCtrl,
                        obscureText: true,
                        decoration: InputDecoration(
                          labelText: _health.loginConfigured
                              ? 'Password Baru (kosongkan jika tetap)'
                              : 'Buat Password Login Desa',
                          fillColor: Colors.white,
                        ),
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 6),
                SwitchListTile(
                  contentPadding: EdgeInsets.zero,
                  value: _authRequired,
                  onChanged: (v) => setState(() => _authRequired = v),
                  title: const Text(
                    'Wajib Login Google',
                    style: TextStyle(fontSize: 14, fontWeight: FontWeight.w700),
                  ),
                  subtitle: const Text(
                    'Batasi akses hanya untuk email terdaftar',
                    style: TextStyle(fontSize: 12),
                  ),
                ),
                SwitchListTile(
                  contentPadding: EdgeInsets.zero,
                  value: _locked,
                  onChanged: (v) => setState(() => _locked = v),
                  title: const Text(
                    'Kunci Pendataan Warga',
                    style: TextStyle(fontSize: 14, fontWeight: FontWeight.w700),
                  ),
                  subtitle: const Text(
                    'Mencegah input/edit baru sementara',
                    style: TextStyle(fontSize: 12),
                  ),
                ),
                const SizedBox(height: 8),
                SizedBox(
                  width: double.infinity,
                  child: ElevatedButton.icon(
                    style: ElevatedButton.styleFrom(
                      backgroundColor: const Color(0xFF141416),
                      foregroundColor: Colors.white,
                    ),
                    onPressed: _saving ? null : _saveVillageConfig,
                    icon: _saving
                        ? const SizedBox(
                            width: 16,
                            height: 16,
                            child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white),
                          )
                        : const Icon(Icons.save_outlined, size: 18),
                    label: Text(_saving ? 'Menyimpan...' : 'Simpan Konfigurasi Desa'),
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 14),

          // Pengaturan HP Petugas
          _SectionCard(
            title: 'Perangkat & Petugas HP Ini',
            child: Column(
              children: [
                TextField(
                  controller: _petugasCtrl,
                  decoration: const InputDecoration(
                    labelText: 'Nama Petugas',
                    prefixIcon: Icon(Icons.badge_outlined),
                  ),
                ),
                const SizedBox(height: 10),
                TextField(
                  controller: _serverUrlCtrl,
                  decoration: const InputDecoration(
                    labelText: 'URL Server Backend',
                    prefixIcon: Icon(Icons.dns_outlined),
                  ),
                ),
                const SizedBox(height: 12),
                SizedBox(
                  width: double.infinity,
                  child: OutlinedButton.icon(
                    onPressed: _saveLocalAppPrefs,
                    icon: const Icon(Icons.check_circle_outline, size: 18),
                    label: const Text('Simpan Pengaturan HP'),
                  ),
                ),
                const SizedBox(height: 8),
                SizedBox(
                  width: double.infinity,
                  child: OutlinedButton.icon(
                    onPressed: () => AppUpdaterService.checkAndPromptIfAvailable(
                      context,
                      _serverUrlCtrl.text.trim(),
                      notifyIfUpToDate: true,
                    ),
                    icon: const Icon(Icons.system_update_rounded, size: 18),
                    label: const Text(
                      'Cek Update Aplikasi (v${AppUpdaterService.currentVersion})',
                    ),
                  ),
                ),
                const SizedBox(height: 8),
                SizedBox(
                  width: double.infinity,
                  child: OutlinedButton.icon(
                    style: OutlinedButton.styleFrom(
                      foregroundColor: Colors.red.shade700,
                      side: BorderSide(color: Colors.red.shade200),
                    ),
                    onPressed: _logout,
                    icon: const Icon(Icons.logout_rounded, size: 18),
                    label: const Text('Keluar / Ganti Akun Desa'),
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _SectionCard extends StatelessWidget {
  final String title;
  final Widget child;
  final Widget? trailing;

  const _SectionCard({
    required this.title,
    required this.child,
    this.trailing,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(20),
        border: Border.all(color: const Color(0xFFE7E7EE)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(
                child: Text(
                  title,
                  style: const TextStyle(
                    fontSize: 14,
                    fontWeight: FontWeight.w800,
                    color: Color(0xFF141416),
                  ),
                ),
              ),
              if (trailing != null) trailing!,
            ],
          ),
          const SizedBox(height: 12),
          child,
        ],
      ),
    );
  }
}

class _StatusRow extends StatelessWidget {
  final IconData icon;
  final String label;
  final String value;
  final bool ok;

  const _StatusRow({
    required this.icon,
    required this.label,
    required this.value,
    required this.ok,
  });

  @override
  Widget build(BuildContext context) {
    return Row(
      children: [
        Icon(icon, size: 18, color: const Color(0xFF6B6B75)),
        const SizedBox(width: 10),
        Expanded(
          child: Text(
            label,
            style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600),
          ),
        ),
        Container(
          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
          decoration: BoxDecoration(
            color: ok ? const Color(0xFFEAFBF0) : const Color(0xFFFFF4E5),
            borderRadius: BorderRadius.circular(999),
          ),
          child: Text(
            value,
            style: TextStyle(
              fontSize: 11,
              fontWeight: FontWeight.w800,
              color: ok ? const Color(0xFF16794C) : const Color(0xFF9A5B00),
            ),
          ),
        ),
      ],
    );
  }
}

class _CopyTile extends StatelessWidget {
  final IconData icon;
  final String title;
  final String subtitle;
  final VoidCallback onTap;

  const _CopyTile({
    required this.icon,
    required this.title,
    required this.subtitle,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(12),
      child: Padding(
        padding: const EdgeInsets.symmetric(vertical: 4),
        child: Row(
          children: [
            Container(
              padding: const EdgeInsets.all(8),
              decoration: BoxDecoration(
                color: const Color(0xFFF4F5F7),
                borderRadius: BorderRadius.circular(10),
              ),
              child: Icon(icon, size: 18, color: const Color(0xFFCC2331)),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(title, style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w700)),
                  Text(
                    subtitle,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(fontSize: 11, color: Color(0xFF6B6B75)),
                  ),
                ],
              ),
            ),
            const Icon(Icons.copy_rounded, size: 16, color: Color(0xFF6B6B75)),
          ],
        ),
      ),
    );
  }
}
