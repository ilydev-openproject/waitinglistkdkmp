import 'package:flutter/material.dart';

import '../models/kopdes_models.dart';
import '../services/api_service.dart';
import '../services/app_updater_service.dart';

class QueuePickupTab extends StatefulWidget {
  final VillageInfo village;
  final KopdesApiService apiService;
  final List<ApplicantRecord> items;
  final bool loading;
  final String error;
  final String globalSearch;
  final VoidCallback onClearSearch;
  final Future<void> Function() onRefresh;
  final VoidCallback onGoInput;
  final VoidCallback onGoConfig;

  const QueuePickupTab({
    super.key,
    required this.village,
    required this.apiService,
    required this.items,
    required this.loading,
    required this.error,
    required this.globalSearch,
    required this.onClearSearch,
    required this.onRefresh,
    required this.onGoInput,
    required this.onGoConfig,
  });

  @override
  State<QueuePickupTab> createState() => _QueuePickupTabState();
}

class _QueuePickupTabState extends State<QueuePickupTab> {
  static const List<String> _statuses = [
    'MENUNGGU',
    'TERVERIFIKASI',
    'DIHUBUNGI',
    'SUDAH AMBIL',
    'DITOLAK',
  ];

  String _statusFilter = '';
  String _busyCode = '';

  String get _currentMonthKey {
    final now = DateTime.now();
    final m = now.month.toString().padLeft(2, '0');
    return '${now.year}-$m';
  }

  int _monthPickupCount(ApplicantRecord item) {
    final raw = item.riwayatAmbil.trim();
    if (raw.isEmpty) return 0;
    final key = _currentMonthKey;
    return raw
        .split(RegExp(r'[\s,;]+'))
        .map((s) => s.trim())
        .where((s) => s.startsWith(key))
        .length;
  }

  String _initials(String name) {
    final parts = name.trim().split(RegExp(r'\s+')).where((p) => p.isNotEmpty).toList();
    if (parts.isEmpty) return '?';
    if (parts.length == 1) return parts[0].substring(0, parts[0].length >= 2 ? 2 : 1).toUpperCase();
    return '${parts[0][0]}${parts[1][0]}'.toUpperCase();
  }

  List<ApplicantRecord> get _filteredItems {
    final q = widget.globalSearch.trim().toLowerCase();
    return widget.items.where((item) {
      if (_statusFilter.isNotEmpty && item.statusAntrean != _statusFilter) {
        return false;
      }
      if (q.isEmpty) return true;
      return item.namaLengkap.toLowerCase().contains(q) ||
          item.nik.toLowerCase().contains(q) ||
          item.noKk.toLowerCase().contains(q) ||
          item.queueCode.toLowerCase().contains(q) ||
          item.dusun.toLowerCase().contains(q);
    }).toList();
  }

  Future<void> _updateStatus(ApplicantRecord item, String newStatus, {bool addPickup = false}) async {
    if (item.queueCode.isEmpty || _busyCode.isNotEmpty) return;
    setState(() => _busyCode = item.queueCode);
    try {
      await widget.apiService.updateApplicant(
        desaSlug: widget.village.slug,
        queueCode: item.queueCode,
        statusAntrean: newStatus,
        addPickupToday: addPickup,
      );
      await widget.onRefresh();
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text('${item.namaLengkap} → $newStatus'),
          behavior: SnackBarBehavior.floating,
          backgroundColor: const Color(0xFF141416),
        ),
      );
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(e.toString().replaceFirst('Exception: ', '')),
          behavior: SnackBarBehavior.floating,
          backgroundColor: const Color(0xFFCC2331),
        ),
      );
    } finally {
      if (mounted) setState(() => _busyCode = '');
    }
  }

  Future<void> _updateDesil(ApplicantRecord item, String desil) async {
    if (item.queueCode.isEmpty || _busyCode.isNotEmpty) return;
    setState(() => _busyCode = item.queueCode);
    try {
      await widget.apiService.updateApplicant(
        desaSlug: widget.village.slug,
        queueCode: item.queueCode,
        desil: desil,
      );
      await widget.onRefresh();
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(e.toString().replaceFirst('Exception: ', '')),
          behavior: SnackBarBehavior.floating,
          backgroundColor: const Color(0xFFCC2331),
        ),
      );
    } finally {
      if (mounted) setState(() => _busyCode = '');
    }
  }

  Future<void> _confirmDelete(ApplicantRecord item) async {
    final yes = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        backgroundColor: Colors.white,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
        title: const Text(
          'Hapus Data Warga?',
          style: TextStyle(fontSize: 16, fontWeight: FontWeight.w800),
        ),
        content: Text(
          'Hapus ${item.namaLengkap} (${item.queueCode}) dari antrean?',
          style: const TextStyle(fontSize: 13, color: Color(0xFF52525B)),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx, false),
            child: const Text('Batal', style: TextStyle(color: Color(0xFF71717A))),
          ),
          FilledButton(
            style: FilledButton.styleFrom(
              backgroundColor: const Color(0xFFCC2331),
              shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
            ),
            onPressed: () => Navigator.pop(ctx, true),
            child: const Text('Hapus'),
          ),
        ],
      ),
    );
    if (yes != true || item.queueCode.isEmpty) return;

    setState(() => _busyCode = item.queueCode);
    try {
      await widget.apiService.deleteApplicant(
        desaSlug: widget.village.slug,
        queueCode: item.queueCode,
      );
      await widget.onRefresh();
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(e.toString().replaceFirst('Exception: ', '')),
          behavior: SnackBarBehavior.floating,
          backgroundColor: const Color(0xFFCC2331),
        ),
      );
    } finally {
      if (mounted) setState(() => _busyCode = '');
    }
  }

  void _showDetailModal(ApplicantRecord item) {
    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.white,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
      ),
      builder: (ctx) {
        return DraggableScrollableSheet(
          expand: false,
          initialChildSize: 0.72,
          maxChildSize: 0.92,
          minChildSize: 0.45,
          builder: (_, controller) {
            return ListView(
              controller: controller,
              padding: const EdgeInsets.fromLTRB(20, 14, 20, 28),
              children: [
                Center(
                  child: Container(
                    width: 40,
                    height: 4,
                    decoration: BoxDecoration(
                      color: const Color(0xFFE4E4E7),
                      borderRadius: BorderRadius.circular(999),
                    ),
                  ),
                ),
                const SizedBox(height: 16),
                Row(
                  children: [
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                      decoration: BoxDecoration(
                        color: const Color(0xFFF5F5F7),
                        borderRadius: BorderRadius.circular(8),
                      ),
                      child: Text(
                        item.queueCode,
                        style: const TextStyle(
                          fontFamily: 'monospace',
                          fontSize: 12,
                          fontWeight: FontWeight.w800,
                          color: Color(0xFF141416),
                        ),
                      ),
                    ),
                    const SizedBox(width: 8),
                    _buildStatusBadge(item.statusAntrean),
                  ],
                ),
                const SizedBox(height: 10),
                Text(
                  item.namaLengkap,
                  style: const TextStyle(
                    fontSize: 18,
                    fontWeight: FontWeight.w800,
                    color: Color(0xFF141416),
                  ),
                ),
                const SizedBox(height: 14),
                _detailRow('NIK', item.nik),
                _detailRow('No. KK', item.noKk.isNotEmpty ? item.noKk : '-'),
                _detailRow('Jenis Kelamin', item.jenisKelamin.isNotEmpty ? item.jenisKelamin : '-'),
                _detailRow(
                  'Tempat, Tgl Lahir',
                  '${item.tempatLahir.isNotEmpty ? item.tempatLahir : '-'}, ${item.tanggalLahir.isNotEmpty ? item.tanggalLahir : '-'}',
                ),
                _detailRow(
                  'Alamat',
                  '${item.dusun.isNotEmpty ? 'Dusun ${item.dusun}, ' : ''}RT ${item.rt.isNotEmpty ? item.rt : '-'} / RW ${item.rw.isNotEmpty ? item.rw : '-'}${item.alamat.isNotEmpty ? ' • ${item.alamat}' : ''}',
                ),
                _detailRow('No. HP', item.noHp.isNotEmpty ? item.noHp : '-'),
                _detailRow('Tabung', '${item.jenisTabung} (${item.jumlahTabung} tabung)'),
                _detailRow('Desil', item.desil.isNotEmpty ? 'Desil ${item.desil}' : 'Belum diisi'),
                _detailRow('Pengambilan Bulan Ini', '${_monthPickupCount(item)}x'),
                if (item.catatan.isNotEmpty) _detailRow('Catatan', item.catatan),
                const SizedBox(height: 16),
                const Text(
                  'Ubah Status Antrean',
                  style: TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: Color(0xFF71717A)),
                ),
                const SizedBox(height: 8),
                Wrap(
                  spacing: 8,
                  runSpacing: 8,
                  children: _statuses.map((st) {
                    final selected = item.statusAntrean == st;
                    return ChoiceChip(
                      label: Text(
                        st,
                        style: TextStyle(
                          fontSize: 11.5,
                          fontWeight: FontWeight.w700,
                          color: selected ? Colors.white : const Color(0xFF141416),
                        ),
                      ),
                      selected: selected,
                      selectedColor: const Color(0xFF141416),
                      backgroundColor: const Color(0xFFF5F5F7),
                      onSelected: (_) {
                        Navigator.pop(ctx);
                        _updateStatus(item, st, addPickup: st == 'SUDAH AMBIL');
                      },
                    );
                  }).toList(),
                ),
                const SizedBox(height: 16),
                const Text(
                  'Ubah Desil',
                  style: TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: Color(0xFF71717A)),
                ),
                const SizedBox(height: 8),
                Wrap(
                  spacing: 6,
                  runSpacing: 6,
                  children: List.generate(10, (i) {
                    final d = '${i + 1}';
                    final selected = item.desil == d;
                    return ChoiceChip(
                      label: Text(
                        'Desil $d',
                        style: TextStyle(
                          fontSize: 11.5,
                          fontWeight: FontWeight.w700,
                          color: selected ? Colors.white : const Color(0xFF141416),
                        ),
                      ),
                      selected: selected,
                      selectedColor: const Color(0xFFCC2331),
                      backgroundColor: const Color(0xFFF5F5F7),
                      onSelected: (_) {
                        Navigator.pop(ctx);
                        _updateDesil(item, d);
                      },
                    );
                  }),
                ),
              ],
            );
          },
        );
      },
    );
  }

  Widget _detailRow(String label, String value) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 8),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          SizedBox(
            width: 126,
            child: Text(
              label,
              style: const TextStyle(
                fontSize: 12,
                fontWeight: FontWeight.w600,
                color: Color(0xFF71717A),
              ),
            ),
          ),
          Expanded(
            child: Text(
              value,
              style: const TextStyle(
                fontSize: 12.5,
                fontWeight: FontWeight.w700,
                color: Color(0xFF141416),
              ),
            ),
          ),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    if (!widget.village.sheetConfigured && !widget.loading) {
      return ListView(
        padding: const EdgeInsets.all(16),
        children: [
          Container(
            padding: const EdgeInsets.all(24),
            decoration: BoxDecoration(
              color: Colors.white,
              borderRadius: BorderRadius.circular(20),
              border: Border.all(color: const Color(0xFFE4E4E7)),
            ),
            child: Column(
              children: [
                const Icon(Icons.table_chart_outlined, size: 42, color: Color(0xFFCC2331)),
                const SizedBox(height: 12),
                const Text(
                  'Spreadsheet Desa Belum Terhubung',
                  textAlign: TextAlign.center,
                  style: TextStyle(
                    fontSize: 16,
                    fontWeight: FontWeight.w800,
                    color: Color(0xFF141416),
                  ),
                ),
                const SizedBox(height: 6),
                const Text(
                  'Hubungkan akun Google desa di tab Konfigurasi agar data antrean dapat dimuat.',
                  textAlign: TextAlign.center,
                  style: TextStyle(fontSize: 13, color: Color(0xFF71717A)),
                ),
                const SizedBox(height: 16),
                ElevatedButton(
                  onPressed: widget.onGoConfig,
                  style: ElevatedButton.styleFrom(
                    backgroundColor: const Color(0xFFCC2331),
                    foregroundColor: Colors.white,
                    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                    padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 12),
                  ),
                  child: const Text(
                    'Buka Tab Konfigurasi',
                    style: TextStyle(fontWeight: FontWeight.w700),
                  ),
                ),
              ],
            ),
          ),
        ],
      );
    }

    final counts = <String, int>{for (final s in _statuses) s: 0};
    int monthPickupsTotal = 0;
    int monthPickedCitizens = 0;
    for (final item in widget.items) {
      counts[item.statusAntrean] = (counts[item.statusAntrean] ?? 0) + 1;
      final c = _monthPickupCount(item);
      if (c > 0) {
        monthPickupsTotal += c;
        monthPickedCitizens += 1;
      }
    }

    final filtered = _filteredItems;
    final hasSearch = widget.globalSearch.trim().isNotEmpty;

    return RefreshIndicator(
      color: const Color(0xFFCC2331),
      onRefresh: widget.onRefresh,
      child: ListView(
        padding: const EdgeInsets.fromLTRB(16, 16, 16, 28),
        children: [
          if (widget.error.isNotEmpty)
            Container(
              margin: const EdgeInsets.only(bottom: 12),
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(
                color: const Color(0xFFFEF2F2),
                borderRadius: BorderRadius.circular(14),
                border: Border.all(color: const Color(0xFFFECACA)),
              ),
              child: Text(
                widget.error,
                style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w600, color: Color(0xFFB91C1C)),
              ),
            ),

          // 2x2 KPI Stat Cards (1:1 WaitingListPanel.tsx, hidden during search)
          if (!hasSearch) ...[
            Row(
              children: [
                Expanded(
                  child: _buildStatCard(
                    label: 'Total Antrean',
                    value: widget.items.length,
                    active: _statusFilter == '',
                    icon: Icons.layers_rounded,
                    iconColor: const Color(0xFFCC2331),
                    iconBg: const Color(0xFFFDF2F3),
                    onTap: () => setState(() => _statusFilter = ''),
                  ),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: _buildStatCard(
                    label: 'Menunggu',
                    value: counts['MENUNGGU'] ?? 0,
                    active: _statusFilter == 'MENUNGGU',
                    icon: Icons.schedule_rounded,
                    iconColor: const Color(0xFFD97706),
                    iconBg: const Color(0xFFFFFBEB),
                    onTap: () => setState(
                      () => _statusFilter = _statusFilter == 'MENUNGGU' ? '' : 'MENUNGGU',
                    ),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 10),
            Row(
              children: [
                Expanded(
                  child: _buildStatCard(
                    label: 'Terverifikasi',
                    value: counts['TERVERIFIKASI'] ?? 0,
                    active: _statusFilter == 'TERVERIFIKASI',
                    icon: Icons.verified_user_rounded,
                    iconColor: const Color(0xFF2563EB),
                    iconBg: const Color(0xFFEFF6FF),
                    onTap: () => setState(
                      () => _statusFilter =
                          _statusFilter == 'TERVERIFIKASI' ? '' : 'TERVERIFIKASI',
                    ),
                  ),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: _buildStatCard(
                    label: 'Sudah Ambil',
                    value: counts['SUDAH AMBIL'] ?? 0,
                    active: _statusFilter == 'SUDAH AMBIL',
                    icon: Icons.inventory_2_rounded,
                    iconColor: const Color(0xFF059669),
                    iconBg: const Color(0xFFECFDF5),
                    onTap: () => setState(
                      () => _statusFilter = _statusFilter == 'SUDAH AMBIL' ? '' : 'SUDAH AMBIL',
                    ),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 12),
          ],

          // Filter & Actions Card (1:1 WaitingListPanel.tsx)
          Container(
            padding: const EdgeInsets.all(14),
            decoration: BoxDecoration(
              color: Colors.white,
              borderRadius: BorderRadius.circular(20),
              border: Border.all(color: const Color(0xFFE4E4E7)),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Wrap(
                  spacing: 8,
                  runSpacing: 8,
                  crossAxisAlignment: WrapCrossAlignment.center,
                  children: [
                    Text(
                      hasSearch
                          ? 'Hasil pencarian "${widget.globalSearch.trim()}" (${filtered.length} warga)'
                          : 'Menampilkan ${filtered.length} warga',
                      style: const TextStyle(
                        fontSize: 12,
                        fontWeight: FontWeight.w700,
                        color: Color(0xFF141416),
                      ),
                    ),
                    if (hasSearch)
                      GestureDetector(
                        onTap: widget.onClearSearch,
                        child: Container(
                          padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                          decoration: BoxDecoration(
                            color: const Color(0xFFF4F4F5),
                            borderRadius: BorderRadius.circular(999),
                          ),
                          child: const Text(
                            'Reset',
                            style: TextStyle(
                              fontSize: 11,
                              fontWeight: FontWeight.w700,
                              color: Color(0xFF52525B),
                            ),
                          ),
                        ),
                      ),
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                      decoration: BoxDecoration(
                        color: const Color(0xFFECFDF5),
                        borderRadius: BorderRadius.circular(999),
                        border: Border.all(color: const Color(0xFFA7F3D0)),
                      ),
                      child: Text(
                        'Diambil: ${monthPickupsTotal}x ($monthPickedCitizens warga)',
                        style: const TextStyle(
                          fontSize: 11,
                          fontWeight: FontWeight.w700,
                          color: Color(0xFF047857),
                        ),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 10),
                Wrap(
                  spacing: 8,
                  runSpacing: 8,
                  children: [
                    _actionChipButton(
                      label: 'Input Warga',
                      icon: Icons.add_rounded,
                      bg: const Color(0xFFCC2331),
                      fg: Colors.white,
                      border: const Color(0xFFCC2331),
                      onTap: widget.onGoInput,
                    ),
                    _actionChipButton(
                      label: widget.loading ? 'Memuat...' : 'Refresh',
                      icon: Icons.refresh_rounded,
                      bg: Colors.white,
                      fg: const Color(0xFF141416),
                      border: const Color(0xFFE4E4E7),
                      onTap: widget.loading ? null : widget.onRefresh,
                    ),
                    if (widget.village.spreadsheetUrl.isNotEmpty)
                      _actionChipButton(
                        label: 'Buka Sheet',
                        icon: Icons.open_in_new_rounded,
                        bg: const Color(0xFFECFDF5),
                        fg: const Color(0xFF047857),
                        border: const Color(0xFFA7F3D0),
                        onTap: () => AppUpdaterService.openExternalUrl(widget.village.spreadsheetUrl),
                      ),
                  ],
                ),
                const SizedBox(height: 10),
                const Divider(height: 1, color: Color(0xFFF4F4F5)),
                const SizedBox(height: 10),
                // Horizontal status filter pills
                SingleChildScrollView(
                  scrollDirection: Axis.horizontal,
                  child: Row(
                    children: [
                      _filterPill(
                        label: 'Semua (${widget.items.length})',
                        selected: _statusFilter == '',
                        onTap: () => setState(() => _statusFilter = ''),
                      ),
                      ..._statuses.map((st) {
                        return Padding(
                          padding: const EdgeInsets.only(left: 6),
                          child: _filterPill(
                            label: '$st (${counts[st] ?? 0})',
                            selected: _statusFilter == st,
                            onTap: () => setState(
                              () => _statusFilter = _statusFilter == st ? '' : st,
                            ),
                          ),
                        );
                      }),
                    ],
                  ),
                ),
              ],
            ),
          ),

          const SizedBox(height: 12),

          if (widget.loading && widget.items.isEmpty)
            const Padding(
              padding: EdgeInsets.symmetric(vertical: 40),
              child: Center(
                child: CircularProgressIndicator(color: Color(0xFFCC2331)),
              ),
            )
          else if (filtered.isEmpty)
            Container(
              padding: const EdgeInsets.all(32),
              decoration: BoxDecoration(
                color: Colors.white,
                borderRadius: BorderRadius.circular(20),
                border: Border.all(color: const Color(0xFFE4E4E7)),
              ),
              child: Column(
                children: [
                  const Text(
                    'Belum ada data warga yang cocok.',
                    style: TextStyle(
                      fontSize: 13.5,
                      fontWeight: FontWeight.w600,
                      color: Color(0xFF71717A),
                    ),
                  ),
                  const SizedBox(height: 12),
                  ElevatedButton.icon(
                    onPressed: widget.onGoInput,
                    style: ElevatedButton.styleFrom(
                      backgroundColor: const Color(0xFFCC2331),
                      foregroundColor: Colors.white,
                      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                    ),
                    icon: const Icon(Icons.add_rounded, size: 18),
                    label: const Text(
                      'Tambah Warga Pertama',
                      style: TextStyle(fontSize: 12.5, fontWeight: FontWeight.w700),
                    ),
                  ),
                ],
              ),
            )
          else
            ...filtered.map(_buildResidentCard),
        ],
      ),
    );
  }

  Widget _buildStatCard({
    required String label,
    required int value,
    required bool active,
    required IconData icon,
    required Color iconColor,
    required Color iconBg,
    required VoidCallback onTap,
  }) {
    return GestureDetector(
      onTap: onTap,
      child: Container(
        padding: const EdgeInsets.all(14),
        decoration: BoxDecoration(
          color: Colors.white,
          borderRadius: BorderRadius.circular(18),
          border: Border.all(
            color: active ? const Color(0xFFCC2331) : const Color(0xFFE4E4E7),
            width: active ? 1.5 : 1,
          ),
        ),
        child: Row(
          children: [
            Container(
              width: 36,
              height: 36,
              decoration: BoxDecoration(
                color: iconBg,
                borderRadius: BorderRadius.circular(11),
              ),
              child: Icon(icon, size: 18, color: iconColor),
            ),
            const SizedBox(width: 10),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    label,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(
                      fontSize: 11,
                      fontWeight: FontWeight.w600,
                      color: Color(0xFF71717A),
                    ),
                  ),
                  Text(
                    '$value',
                    style: const TextStyle(
                      fontSize: 19,
                      fontWeight: FontWeight.w800,
                      color: Color(0xFF141416),
                      height: 1.2,
                    ),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _actionChipButton({
    required String label,
    required IconData icon,
    required Color bg,
    required Color fg,
    required Color border,
    required VoidCallback? onTap,
  }) {
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(12),
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
        decoration: BoxDecoration(
          color: bg,
          borderRadius: BorderRadius.circular(12),
          border: Border.all(color: border),
        ),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(icon, size: 15, color: fg),
            const SizedBox(width: 5),
            Text(
              label,
              style: TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: fg),
            ),
          ],
        ),
      ),
    );
  }

  Widget _filterPill({
    required String label,
    required bool selected,
    required VoidCallback onTap,
  }) {
    return GestureDetector(
      onTap: onTap,
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 7),
        decoration: BoxDecoration(
          color: selected ? const Color(0xFF141416) : const Color(0xFFF5F5F7),
          borderRadius: BorderRadius.circular(999),
          border: Border.all(
            color: selected ? const Color(0xFF141416) : const Color(0xFFE4E4E7),
          ),
        ),
        child: Text(
          label,
          style: TextStyle(
            fontSize: 11.5,
            fontWeight: FontWeight.w700,
            color: selected ? Colors.white : const Color(0xFF52525B),
          ),
        ),
      ),
    );
  }

  Widget _buildResidentCard(ApplicantRecord item) {
    final isBusy = _busyCode == item.queueCode;
    final monthPickups = _monthPickupCount(item);

    return Container(
      margin: const EdgeInsets.only(bottom: 10),
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(20),
        border: Border.all(color: const Color(0xFFE4E4E7)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          // Top Header: Avatar + Badges + Name
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              GestureDetector(
                onTap: () => _showDetailModal(item),
                child: Container(
                  width: 42,
                  height: 42,
                  decoration: BoxDecoration(
                    color: const Color(0xFFFDF2F3),
                    borderRadius: BorderRadius.circular(14),
                    border: Border.all(color: const Color(0xFFCC2331).withValues(alpha: 0.15)),
                  ),
                  alignment: Alignment.center,
                  child: Text(
                    _initials(item.namaLengkap),
                    style: const TextStyle(
                      fontSize: 12,
                      fontWeight: FontWeight.w800,
                      color: Color(0xFFCC2331),
                    ),
                  ),
                ),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Wrap(
                      spacing: 6,
                      runSpacing: 4,
                      children: [
                        Container(
                          padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                          decoration: BoxDecoration(
                            color: const Color(0xFFF5F5F7),
                            borderRadius: BorderRadius.circular(8),
                          ),
                          child: Text(
                            item.queueCode,
                            style: const TextStyle(
                              fontFamily: 'monospace',
                              fontSize: 11,
                              fontWeight: FontWeight.w700,
                              color: Color(0xFF141416),
                            ),
                          ),
                        ),
                        _buildStatusBadge(item.statusAntrean),
                        if (item.desil.isNotEmpty) _buildDesilBadge(item.desil),
                        Container(
                          padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                          decoration: BoxDecoration(
                            color: monthPickups > 0
                                ? const Color(0xFFF0F9FF)
                                : const Color(0xFFF4F4F5),
                            borderRadius: BorderRadius.circular(999),
                            border: Border.all(
                              color: monthPickups > 0
                                  ? const Color(0xFFBAE6FD)
                                  : const Color(0xFFE4E4E7),
                            ),
                          ),
                          child: Text(
                            monthPickups > 0
                                ? 'Sudah ambil ${monthPickups}x bln ini'
                                : 'Belum ambil bln ini',
                            style: TextStyle(
                              fontSize: 10.5,
                              fontWeight: FontWeight.w800,
                              color: monthPickups > 0
                                  ? const Color(0xFF075985)
                                  : const Color(0xFF71717A),
                            ),
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 6),
                    Text(
                      item.namaLengkap,
                      style: const TextStyle(
                        fontSize: 15,
                        fontWeight: FontWeight.w800,
                        color: Color(0xFF141416),
                        height: 1.25,
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),

          const SizedBox(height: 10),

          // Metadata Grid (#F8F8FA box matching WaitingListPanel.tsx)
          Container(
            width: double.infinity,
            padding: const EdgeInsets.all(10),
            decoration: BoxDecoration(
              color: const Color(0xFFF8F8FA),
              borderRadius: BorderRadius.circular(14),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                _metaLine(
                  Icons.badge_outlined,
                  'NIK: ${item.nik}',
                  const Color(0xFF141416),
                  mono: true,
                ),
                if (item.noKk.isNotEmpty) ...[
                  const SizedBox(height: 5),
                  _metaLine(
                    Icons.people_outline_rounded,
                    'KK: ${item.noKk}',
                    const Color(0xFF52525B),
                    mono: true,
                  ),
                ],
                const SizedBox(height: 5),
                _metaLine(
                  Icons.location_on_outlined,
                  '${item.dusun.isNotEmpty ? 'Dusun ${item.dusun}, ' : ''}RT ${item.rt.isNotEmpty ? item.rt : '-'} / RW ${item.rw.isNotEmpty ? item.rw : '-'}',
                  const Color(0xFF52525B),
                ),
                const SizedBox(height: 5),
                _metaLine(
                  Icons.local_fire_department_rounded,
                  '${item.jenisTabung} (${item.jumlahTabung} tabung)',
                  const Color(0xFF141416),
                  iconColor: const Color(0xFFCC2331),
                ),
              ],
            ),
          ),

          const SizedBox(height: 10),
          const Divider(height: 1, color: Color(0xFFF4F4F5)),
          const SizedBox(height: 10),

          // Action Row
          Row(
            children: [
              Expanded(
                child: item.statusAntrean == 'SUDAH AMBIL'
                    ? _actionChipButton(
                        label: isBusy ? 'Proses...' : 'Masuk Antrean',
                        icon: Icons.replay_rounded,
                        bg: const Color(0xFFFFFBEB),
                        fg: const Color(0xFF92400E),
                        border: const Color(0xFFFCD34D),
                        onTap: isBusy ? null : () => _updateStatus(item, 'MENUNGGU'),
                      )
                    : _actionChipButton(
                        label: isBusy ? 'Proses...' : 'Sudah Ambil',
                        icon: Icons.check_circle_outline_rounded,
                        bg: const Color(0xFFECFDF5),
                        fg: const Color(0xFF065F46),
                        border: const Color(0xFFA7F3D0),
                        onTap: isBusy
                            ? null
                            : () => _updateStatus(item, 'SUDAH AMBIL', addPickup: true),
                      ),
              ),
              const SizedBox(width: 8),
              _actionChipButton(
                label: 'Detail',
                icon: Icons.visibility_outlined,
                bg: Colors.white,
                fg: const Color(0xFF141416),
                border: const Color(0xFFE4E4E7),
                onTap: () => _showDetailModal(item),
              ),
              const SizedBox(width: 8),
              _actionChipButton(
                label: 'Hapus',
                icon: Icons.delete_outline_rounded,
                bg: const Color(0xFFFEF2F2),
                fg: const Color(0xFFB91C1C),
                border: const Color(0xFFFECACA),
                onTap: isBusy ? null : () => _confirmDelete(item),
              ),
            ],
          ),
        ],
      ),
    );
  }

  Widget _metaLine(
    IconData icon,
    String text,
    Color textColor, {
    Color iconColor = const Color(0xFFA1A1AA),
    bool mono = false,
  }) {
    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Icon(icon, size: 15, color: iconColor),
        const SizedBox(width: 7),
        Expanded(
          child: Text(
            text,
            style: TextStyle(
              fontFamily: mono ? 'monospace' : null,
              fontSize: 12,
              fontWeight: FontWeight.w600,
              color: textColor,
            ),
          ),
        ),
      ],
    );
  }

  Widget _buildStatusBadge(String status) {
    Color bg;
    Color fg;
    Color border;
    switch (status) {
      case 'SUDAH AMBIL':
        bg = const Color(0xFFECFDF5);
        fg = const Color(0xFF047857);
        border = const Color(0xFFA7F3D0);
        break;
      case 'TERVERIFIKASI':
        bg = const Color(0xFFEFF6FF);
        fg = const Color(0xFF1D4ED8);
        border = const Color(0xFFBFDBFE);
        break;
      case 'DIHUBUNGI':
        bg = const Color(0xFFFAF5FF);
        fg = const Color(0xFF7E22CE);
        border = const Color(0xFFE9D5FF);
        break;
      case 'DITOLAK':
        bg = const Color(0xFFFEF2F2);
        fg = const Color(0xFFB91C1C);
        border = const Color(0xFFFECACA);
        break;
      default:
        bg = const Color(0xFFFFFBEB);
        fg = const Color(0xFFB45309);
        border = const Color(0xFFFDE68A);
    }

    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
      decoration: BoxDecoration(
        color: bg,
        borderRadius: BorderRadius.circular(999),
        border: Border.all(color: border),
      ),
      child: Text(
        status,
        style: TextStyle(
          fontSize: 10.5,
          fontWeight: FontWeight.w700,
          color: fg,
        ),
      ),
    );
  }

  Widget _buildDesilBadge(String desilRaw) {
    final num = int.tryParse(desilRaw.trim());
    Color bg = const Color(0xFFF4F4F5);
    Color fg = const Color(0xFF52525B);
    Color border = const Color(0xFFE4E4E7);
    if (num != null) {
      if (num <= 4) {
        bg = const Color(0xFFECFDF5);
        fg = const Color(0xFF047857);
        border = const Color(0xFFA7F3D0);
      } else if (num <= 6) {
        bg = const Color(0xFFFFFBEB);
        fg = const Color(0xFFB45309);
        border = const Color(0xFFFDE68A);
      } else {
        bg = const Color(0xFFFEF2F2);
        fg = const Color(0xFFB91C1C);
        border = const Color(0xFFFECACA);
      }
    }
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
      decoration: BoxDecoration(
        color: bg,
        borderRadius: BorderRadius.circular(999),
        border: Border.all(color: border),
      ),
      child: Text(
        'Desil $desilRaw',
        style: TextStyle(fontSize: 10.5, fontWeight: FontWeight.w800, color: fg),
      ),
    );
  }
}
