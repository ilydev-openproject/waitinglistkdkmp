import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../models/kopdes_models.dart';
import '../services/api_service.dart';
import '../services/app_updater_service.dart';

class _RecCriterion {
  final String id;
  final String title;
  bool enabled = true;

  _RecCriterion({
    required this.id,
    required this.title,
  });
}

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
  final void Function(ApplicantRecord record) onEditRecord;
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
    required this.onEditRecord,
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
  late String _selectedMonth;
  bool _recommendActive = false;

  final List<_RecCriterion> _criteria = [
    _RecCriterion(id: 'desil', title: 'Desil Terendah (1-4 Prioritas)'),
    _RecCriterion(id: 'monthly', title: 'Pengambilan Bulan Ini Paling Sedikit'),
    _RecCriterion(id: 'kk', title: '1 KK Belum Ambil Bulan Ini'),
    _RecCriterion(id: 'age', title: 'Usia Tertua (Lansia Prioritas)'),
  ];

  @override
  void initState() {
    super.initState();
    final now = DateTime.now();
    _selectedMonth = '${now.year}-${now.month.toString().padLeft(2, '0')}';
  }

  int _monthPickupCount(ApplicantRecord item) {
    final raw = item.riwayatAmbil.trim();
    if (raw.isEmpty) return 0;
    return raw
        .split(RegExp(r'[\s,;]+'))
        .map((s) => s.trim())
        .where((s) => s.startsWith(_selectedMonth))
        .length;
  }

  Map<String, int> _buildKkPickupMap() {
    final map = <String, int>{};
    for (final item in widget.items) {
      final kk = item.noKk.trim();
      if (kk.isEmpty) continue;
      final c = _monthPickupCount(item);
      if (c > 0) {
        map[kk] = (map[kk] ?? 0) + c;
      }
    }
    return map;
  }

  int? _ageYears(ApplicantRecord item) {
    final raw = item.tanggalLahir.trim();
    if (raw.isEmpty) return null;
    final match = RegExp(r'(\d{2})[-/](\d{2})[-/](\d{4})').firstMatch(raw);
    if (match != null) {
      final year = int.tryParse(match.group(3)!);
      if (year != null && year > 1900 && year <= DateTime.now().year) {
        return DateTime.now().year - year;
      }
    }
    final iso = RegExp(r'^(\d{4})[-/](\d{2})[-/](\d{2})').firstMatch(raw);
    if (iso != null) {
      final year = int.tryParse(iso.group(1)!);
      if (year != null && year > 1900 && year <= DateTime.now().year) {
        return DateTime.now().year - year;
      }
    }
    return null;
  }

  String _initials(String name) {
    final parts = name.trim().split(RegExp(r'\s+')).where((p) => p.isNotEmpty).toList();
    if (parts.isEmpty) return '?';
    if (parts.length == 1) return parts[0].substring(0, parts[0].length >= 2 ? 2 : 1).toUpperCase();
    return '${parts[0][0]}${parts[1][0]}'.toUpperCase();
  }

  List<ApplicantRecord> _getFilteredItems(Map<String, int> kkMap) {
    final q = widget.globalSearch.trim().toLowerCase();
    final list = widget.items.where((item) {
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

    if (_recommendActive) {
      list.sort((a, b) {
        for (final c in _criteria.where((x) => x.enabled)) {
          int cmp = 0;
          if (c.id == 'desil') {
            final da = int.tryParse(a.desil.trim()) ?? 99;
            final db = int.tryParse(b.desil.trim()) ?? 99;
            cmp = da.compareTo(db);
          } else if (c.id == 'monthly') {
            cmp = _monthPickupCount(a).compareTo(_monthPickupCount(b));
          } else if (c.id == 'kk') {
            final ka = a.noKk.trim().isNotEmpty ? (kkMap[a.noKk.trim()] ?? 0) : 0;
            final kb = b.noKk.trim().isNotEmpty ? (kkMap[b.noKk.trim()] ?? 0) : 0;
            cmp = ka.compareTo(kb);
          } else if (c.id == 'age') {
            final aa = _ageYears(a) ?? -1;
            final ab = _ageYears(b) ?? -1;
            cmp = ab.compareTo(aa);
          }
          if (cmp != 0) return cmp;
        }
        return 0;
      });
    }
    return list;
  }

  Future<void> _updateStatus(
    ApplicantRecord item,
    String newStatus, {
    bool addPickup = false,
  }) async {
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

  Future<void> _addPickupToday(ApplicantRecord item) async {
    if (item.queueCode.isEmpty || _busyCode.isNotEmpty) return;
    setState(() => _busyCode = item.queueCode);
    try {
      await widget.apiService.updateApplicant(
        desaSlug: widget.village.slug,
        queueCode: item.queueCode,
        statusAntrean: 'SUDAH AMBIL',
        addPickupToday: true,
      );
      await widget.onRefresh();
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text('+1 pengambilan dicatat untuk ${item.namaLengkap}'),
          behavior: SnackBarBehavior.floating,
          backgroundColor: const Color(0xFF047857),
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

  void _pickMonth() {
    final now = DateTime.now();
    final months = List.generate(6, (i) {
      final d = DateTime(now.year, now.month - i, 1);
      return '${d.year}-${d.month.toString().padLeft(2, '0')}';
    });
    showModalBottomSheet(
      context: context,
      backgroundColor: Colors.white,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
      ),
      builder: (ctx) => Padding(
        padding: const EdgeInsets.fromLTRB(20, 16, 20, 28),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Text(
              'Pilih Bulan Pengambilan',
              style: TextStyle(fontSize: 16, fontWeight: FontWeight.w800, color: Color(0xFF141416)),
            ),
            const SizedBox(height: 12),
            ...months.map((m) {
              final selected = m == _selectedMonth;
              return ListTile(
                dense: true,
                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                tileColor: selected ? const Color(0xFFFDF2F3) : null,
                leading: Icon(
                  LucideIcons.calendar,
                  size: 18,
                  color: selected ? const Color(0xFFCC2331) : const Color(0xFF71717A),
                ),
                title: Text(
                  m,
                  style: TextStyle(
                    fontFamily: 'monospace',
                    fontWeight: FontWeight.w700,
                    color: selected ? const Color(0xFFCC2331) : const Color(0xFF141416),
                  ),
                ),
                trailing: selected
                    ? const Icon(LucideIcons.check, size: 18, color: Color(0xFFCC2331))
                    : null,
                onTap: () {
                  setState(() => _selectedMonth = m);
                  Navigator.pop(ctx);
                },
              );
            }),
          ],
        ),
      ),
    );
  }

  void _showRecommendationModal() {
    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.white,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
      ),
      builder: (ctx) {
        return StatefulBuilder(
          builder: (ctx, setModalState) {
            return Padding(
              padding: const EdgeInsets.fromLTRB(20, 16, 20, 28),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      const Icon(LucideIcons.sparkles, size: 18, color: Color(0xFFCC2331)),
                      const SizedBox(width: 8),
                      const Expanded(
                        child: Text(
                          'Rekomendasi Prioritas Otomatis',
                          style: TextStyle(
                            fontSize: 16,
                            fontWeight: FontWeight.w800,
                            color: Color(0xFF141416),
                          ),
                        ),
                      ),
                      IconButton(
                        onPressed: () => Navigator.pop(ctx),
                        icon: const Icon(LucideIcons.x, size: 18),
                      ),
                    ],
                  ),
                  const Text(
                    'Atur urutan kriteria prioritas penerima LPG subsidi:',
                    style: TextStyle(fontSize: 12.5, color: Color(0xFF71717A)),
                  ),
                  const SizedBox(height: 12),
                  ...List.generate(_criteria.length, (i) {
                    final item = _criteria[i];
                    return Container(
                      margin: const EdgeInsets.only(bottom: 8),
                      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                      decoration: BoxDecoration(
                        color: const Color(0xFFF8F8FA),
                        borderRadius: BorderRadius.circular(14),
                        border: Border.all(color: const Color(0xFFE4E4E7)),
                      ),
                      child: Row(
                        children: [
                          Checkbox(
                            value: item.enabled,
                            activeColor: const Color(0xFFCC2331),
                            onChanged: (v) {
                              setModalState(() => item.enabled = v ?? true);
                            },
                          ),
                          Expanded(
                            child: Text(
                              '${i + 1}. ${item.title}',
                              style: const TextStyle(
                                fontSize: 12.5,
                                fontWeight: FontWeight.w700,
                                color: Color(0xFF141416),
                              ),
                            ),
                          ),
                          IconButton(
                            onPressed: i == 0
                                ? null
                                : () {
                                    setModalState(() {
                                      final tmp = _criteria[i - 1];
                                      _criteria[i - 1] = _criteria[i];
                                      _criteria[i] = tmp;
                                    });
                                  },
                            icon: const Icon(LucideIcons.arrowUp, size: 16),
                          ),
                          IconButton(
                            onPressed: i == _criteria.length - 1
                                ? null
                                : () {
                                    setModalState(() {
                                      final tmp = _criteria[i + 1];
                                      _criteria[i + 1] = _criteria[i];
                                      _criteria[i] = tmp;
                                    });
                                  },
                            icon: const Icon(LucideIcons.arrowDown, size: 16),
                          ),
                        ],
                      ),
                    );
                  }),
                  const SizedBox(height: 12),
                  Row(
                    children: [
                      if (_recommendActive)
                        Expanded(
                          child: OutlinedButton(
                            onPressed: () {
                              setState(() => _recommendActive = false);
                              Navigator.pop(ctx);
                            },
                            style: OutlinedButton.styleFrom(
                              shape: RoundedRectangleBorder(
                                borderRadius: BorderRadius.circular(12),
                              ),
                              padding: const EdgeInsets.symmetric(vertical: 12),
                            ),
                            child: const Text('Matikan'),
                          ),
                        ),
                      if (_recommendActive) const SizedBox(width: 10),
                      Expanded(
                        flex: 2,
                        child: ElevatedButton.icon(
                          onPressed: () {
                            setState(() => _recommendActive = true);
                            Navigator.pop(ctx);
                          },
                          style: ElevatedButton.styleFrom(
                            backgroundColor: const Color(0xFFCC2331),
                            foregroundColor: Colors.white,
                            shape: RoundedRectangleBorder(
                              borderRadius: BorderRadius.circular(12),
                            ),
                            padding: const EdgeInsets.symmetric(vertical: 12),
                          ),
                          icon: const Icon(LucideIcons.sparkles, size: 16),
                          label: const Text(
                            'Terapkan Prioritas',
                            style: TextStyle(fontWeight: FontWeight.w700),
                          ),
                        ),
                      ),
                    ],
                  ),
                ],
              ),
            );
          },
        );
      },
    );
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
                Row(
                  children: [
                    Expanded(
                      child: OutlinedButton.icon(
                        onPressed: () {
                          Navigator.pop(ctx);
                          widget.onEditRecord(item);
                        },
                        style: OutlinedButton.styleFrom(
                          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                          padding: const EdgeInsets.symmetric(vertical: 12),
                        ),
                        icon: const Icon(LucideIcons.pencil, size: 16, color: Color(0xFFCC2331)),
                        label: const Text(
                          'Edit Data',
                          style: TextStyle(fontWeight: FontWeight.w700, color: Color(0xFF141416)),
                        ),
                      ),
                    ),
                  ],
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
              border: Border.all(color: Colors.black.withValues(alpha: 0.06)),
            ),
            child: Column(
              children: [
                const Icon(LucideIcons.fileSpreadsheet, size: 42, color: Color(0xFFCC2331)),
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

    final kkMap = _buildKkPickupMap();
    final filtered = _getFilteredItems(kkMap);
    final hasSearch = widget.globalSearch.trim().isNotEmpty;

    return RefreshIndicator(
      color: const Color(0xFFCC2331),
      onRefresh: widget.onRefresh,
      child: ListView(
        padding: const EdgeInsets.fromLTRB(14, 16, 14, 96),
        children: [
          // 2x2 KPI Stat Cards (1:1 WaitingListPanel.tsx, hidden during search)
          if (!hasSearch) ...[
            Row(
              children: [
                Expanded(
                  child: _buildStatCard(
                    label: 'Total Antrean',
                    value: widget.items.length,
                    active: _statusFilter == '',
                    icon: LucideIcons.layers,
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
                    icon: LucideIcons.clock,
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
                    icon: LucideIcons.shieldCheck,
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
                    icon: LucideIcons.packageCheck,
                    iconColor: const Color(0xFF059669),
                    iconBg: const Color(0xFFECFDF5),
                    onTap: () => setState(
                      () => _statusFilter = _statusFilter == 'SUDAH AMBIL' ? '' : 'SUDAH AMBIL',
                    ),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 14),
          ],

          // Modern Search Result Banner when searching, else full Filter & Actions Card
          if (hasSearch)
            Container(
              padding: const EdgeInsets.all(14),
              decoration: BoxDecoration(
                color: Colors.white,
                borderRadius: BorderRadius.circular(20),
                border: Border.all(
                  color: const Color(0xFFCC2331).withValues(alpha: 0.2),
                ),
                boxShadow: [
                  BoxShadow(
                    color: Colors.black.withValues(alpha: 0.03),
                    blurRadius: 12,
                    offset: const Offset(0, 4),
                  ),
                ],
              ),
              child: Row(
                children: [
                  Container(
                    width: 40,
                    height: 40,
                    decoration: BoxDecoration(
                      color: const Color(0xFFFDF2F3),
                      borderRadius: BorderRadius.circular(14),
                    ),
                    child: const Icon(
                      LucideIcons.searchCheck,
                      size: 18,
                      color: Color(0xFFCC2331),
                    ),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          'Ditemukan ${filtered.length} warga',
                          style: const TextStyle(
                            fontSize: 14,
                            fontWeight: FontWeight.w800,
                            color: Color(0xFF141416),
                          ),
                        ),
                        const SizedBox(height: 2),
                        Text(
                          'Kata kunci: "${widget.globalSearch.trim()}"',
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(
                            fontSize: 11.5,
                            fontWeight: FontWeight.w600,
                            color: Color(0xFF71717A),
                          ),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(width: 8),
                  GestureDetector(
                    onTap: widget.onClearSearch,
                    child: Container(
                      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                      decoration: BoxDecoration(
                        color: const Color(0xFFF5F5F7),
                        borderRadius: BorderRadius.circular(12),
                        border: Border.all(color: const Color(0xFFE4E4E7)),
                      ),
                      child: const Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Icon(LucideIcons.rotateCcw, size: 13, color: Color(0xFF141416)),
                          SizedBox(width: 5),
                          Text(
                            'Reset',
                            style: TextStyle(
                              fontSize: 12,
                              fontWeight: FontWeight.w700,
                              color: Color(0xFF141416),
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                ],
              ),
            )
          else
          // FILTER & ACTIONS CARD (1:1 WaitingListPanel.tsx)
          Container(
            padding: const EdgeInsets.all(14),
            decoration: BoxDecoration(
              color: Colors.white,
              borderRadius: BorderRadius.circular(20),
              border: Border.all(color: Colors.black.withValues(alpha: 0.06)),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                // Count + Bulan + Diambil + Refresh + Buka Sheet
                Wrap(
                  spacing: 8,
                  runSpacing: 8,
                  crossAxisAlignment: WrapCrossAlignment.center,
                  children: [
                    if (hasSearch)
                      Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Flexible(
                            child: Text(
                              'Hasil pencarian "${widget.globalSearch.trim()}" (${filtered.length} warga)',
                              style: const TextStyle(
                                fontSize: 12,
                                fontWeight: FontWeight.w600,
                                color: Color(0xFF52525B),
                              ),
                            ),
                          ),
                          const SizedBox(width: 6),
                          GestureDetector(
                            onTap: widget.onClearSearch,
                            child: const Text(
                              'Reset',
                              style: TextStyle(
                                fontSize: 12,
                                fontWeight: FontWeight.w700,
                                color: Color(0xFFCC2331),
                              ),
                            ),
                          ),
                        ],
                      )
                    else
                      Text(
                        'Menampilkan ${filtered.length} warga',
                        style: const TextStyle(
                          fontSize: 12,
                          fontWeight: FontWeight.w600,
                          color: Color(0xFF52525B),
                        ),
                      ),
                    GestureDetector(
                      onTap: _pickMonth,
                      child: Container(
                        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                        decoration: BoxDecoration(
                          color: const Color(0xFFF8F8FA),
                          borderRadius: BorderRadius.circular(12),
                          border: Border.all(color: const Color(0xFFE4E4E7)),
                        ),
                        child: Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            const Text(
                              'Bulan: ',
                              style: TextStyle(
                                fontSize: 11,
                                fontWeight: FontWeight.w700,
                                color: Color(0xFF52525B),
                              ),
                            ),
                            Text(
                              _selectedMonth,
                              style: const TextStyle(
                                fontFamily: 'monospace',
                                fontSize: 11,
                                fontWeight: FontWeight.w700,
                                color: Color(0xFF141416),
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                      decoration: BoxDecoration(
                        color: const Color(0xFFECFDF5),
                        borderRadius: BorderRadius.circular(12),
                        border: Border.all(color: const Color(0xFFA7F3D0)),
                      ),
                      child: Text(
                        'Diambil: ${monthPickupsTotal}x ($monthPickedCitizens warga)',
                        style: const TextStyle(
                          fontSize: 11,
                          fontWeight: FontWeight.w800,
                          color: Color(0xFF065F46),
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
                      label: widget.loading ? 'Memuat...' : 'Refresh',
                      icon: LucideIcons.refreshCw,
                      bg: Colors.white,
                      fg: const Color(0xFF141416),
                      border: const Color(0xFFE4E4E7),
                      onTap: widget.loading ? null : widget.onRefresh,
                    ),
                    if (widget.village.spreadsheetUrl.isNotEmpty)
                      _actionChipButton(
                        label: 'Buka Sheet',
                        icon: LucideIcons.externalLink,
                        bg: const Color(0xFF059669),
                        fg: Colors.white,
                        border: const Color(0xFF059669),
                        onTap: () => AppUpdaterService.openExternalUrl(widget.village.spreadsheetUrl),
                      ),
                  ],
                ),
                const SizedBox(height: 12),
                // SWIPEABLE STATUS FILTER CHIPS + PINNED REKOMENDASI BUTTON (1:1 web!)
                Row(
                  children: [
                    Expanded(
                      child: SingleChildScrollView(
                        scrollDirection: Axis.horizontal,
                        child: Row(
                          children: [
                            _filterPill(
                              label: 'Semua',
                              count: widget.items.length,
                              selected: _statusFilter == '',
                              activeBg: const Color(0xFF141416),
                              onTap: () => setState(() => _statusFilter = ''),
                            ),
                            ..._statuses.map((st) {
                              return Padding(
                                padding: const EdgeInsets.only(left: 8),
                                child: _filterPill(
                                  label: st,
                                  count: counts[st] ?? 0,
                                  selected: _statusFilter == st,
                                  activeBg: const Color(0xFFCC2331),
                                  onTap: () => setState(
                                    () => _statusFilter = _statusFilter == st ? '' : st,
                                  ),
                                ),
                              );
                            }),
                          ],
                        ),
                      ),
                    ),
                    const SizedBox(width: 8),
                    GestureDetector(
                      onTap: _showRecommendationModal,
                      child: Container(
                        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                        decoration: BoxDecoration(
                          color: _recommendActive
                              ? const Color(0xFFCC2331)
                              : const Color(0xFFFDF2F3),
                          borderRadius: BorderRadius.circular(12),
                          border: Border.all(
                            color: _recommendActive
                                ? const Color(0xFFCC2331)
                                : const Color(0xFFCC2331).withValues(alpha: 0.25),
                          ),
                        ),
                        child: Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            Icon(
                              LucideIcons.sparkles,
                              size: 14,
                              color: _recommendActive ? Colors.white : const Color(0xFFCC2331),
                            ),
                            const SizedBox(width: 5),
                            Text(
                              'Rekomendasi',
                              style: TextStyle(
                                fontSize: 12,
                                fontWeight: FontWeight.w800,
                                color: _recommendActive ? Colors.white : const Color(0xFFCC2331),
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                  ],
                ),
                if (_recommendActive) ...[
                  const SizedBox(height: 10),
                  Container(
                    width: double.infinity,
                    padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                    decoration: BoxDecoration(
                      color: const Color(0xFFFDF2F3),
                      borderRadius: BorderRadius.circular(14),
                      border: Border.all(color: const Color(0xFFCC2331).withValues(alpha: 0.2)),
                    ),
                    child: Wrap(
                      spacing: 6,
                      runSpacing: 6,
                      crossAxisAlignment: WrapCrossAlignment.center,
                      children: [
                        const Text(
                          'Urutan Prioritas:',
                          style: TextStyle(
                            fontSize: 11,
                            fontWeight: FontWeight.w800,
                            color: Color(0xFFCC2331),
                          ),
                        ),
                        ..._criteria.where((c) => c.enabled).toList().asMap().entries.map(
                              (e) => Container(
                                padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                                decoration: BoxDecoration(
                                  color: Colors.white,
                                  borderRadius: BorderRadius.circular(8),
                                  border: Border.all(color: Colors.black.withValues(alpha: 0.06)),
                                ),
                                child: Text(
                                  '${e.key + 1}. ${e.value.title.split(' (').first}',
                                  style: const TextStyle(
                                    fontSize: 11,
                                    fontWeight: FontWeight.w700,
                                    color: Color(0xFF141416),
                                  ),
                                ),
                              ),
                            ),
                        GestureDetector(
                          onTap: () => setState(() => _recommendActive = false),
                          child: const Text(
                            'Matikan',
                            style: TextStyle(
                              fontSize: 11,
                              fontWeight: FontWeight.w700,
                              color: Color(0xFF52525B),
                              decoration: TextDecoration.underline,
                            ),
                          ),
                        ),
                      ],
                    ),
                  ),
                ],
              ],
            ),
          ),

          if (widget.error.isNotEmpty) ...[
            const SizedBox(height: 12),
            Container(
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(
                color: const Color(0xFFFEF2F2),
                borderRadius: BorderRadius.circular(16),
                border: Border.all(color: const Color(0xFFFECACA)),
              ),
              child: Text(
                widget.error,
                style: const TextStyle(
                  fontSize: 13,
                  fontWeight: FontWeight.w600,
                  color: Color(0xFF991B1B),
                ),
              ),
            ),
          ],

          const SizedBox(height: 14),

          if (widget.loading && widget.items.isEmpty)
            Container(
              padding: const EdgeInsets.all(40),
              decoration: BoxDecoration(
                color: Colors.white,
                borderRadius: BorderRadius.circular(20),
                border: Border.all(color: Colors.black.withValues(alpha: 0.06)),
              ),
              child: const Row(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  SizedBox(
                    width: 18,
                    height: 18,
                    child: CircularProgressIndicator(
                      strokeWidth: 2,
                      color: Color(0xFFCC2331),
                    ),
                  ),
                  SizedBox(width: 10),
                  Text(
                    'Memuat data antrean...',
                    style: TextStyle(fontSize: 13, color: Color(0xFF71717A)),
                  ),
                ],
              ),
            )
          else if (filtered.isEmpty)
            Container(
              padding: const EdgeInsets.all(32),
              decoration: BoxDecoration(
                color: Colors.white,
                borderRadius: BorderRadius.circular(20),
                border: Border.all(color: Colors.black.withValues(alpha: 0.06)),
              ),
              child: Column(
                children: [
                  Container(
                    width: 48,
                    height: 48,
                    decoration: BoxDecoration(
                      color: const Color(0xFFF5F5F7),
                      borderRadius: BorderRadius.circular(16),
                    ),
                    child: Icon(
                      hasSearch ? LucideIcons.searchX : LucideIcons.users,
                      size: 22,
                      color: const Color(0xFF71717A),
                    ),
                  ),
                  const SizedBox(height: 12),
                  Text(
                    hasSearch
                        ? 'Tidak ada warga cocok dengan "${widget.globalSearch.trim()}".'
                        : 'Belum ada data warga yang cocok.',
                    textAlign: TextAlign.center,
                    style: const TextStyle(
                      fontSize: 13.5,
                      fontWeight: FontWeight.w700,
                      color: Color(0xFF52525B),
                    ),
                  ),
                  const SizedBox(height: 14),
                  ElevatedButton.icon(
                    onPressed: hasSearch ? widget.onClearSearch : widget.onGoInput,
                    style: ElevatedButton.styleFrom(
                      backgroundColor: const Color(0xFFCC2331),
                      foregroundColor: Colors.white,
                      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 10),
                    ),
                    icon: Icon(
                      hasSearch ? LucideIcons.rotateCcw : LucideIcons.plus,
                      size: 16,
                    ),
                    label: Text(
                      hasSearch ? 'Reset Pencarian' : 'Tambah Warga Pertama',
                      style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w700),
                    ),
                  ),
                ],
              ),
            )
          else
            ...filtered.asMap().entries.map(
                  (entry) => _buildResidentCard(entry.value, entry.key, kkMap),
                ),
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
            color: active ? const Color(0xFFCC2331) : Colors.black.withValues(alpha: 0.06),
            width: active ? 1.5 : 1,
          ),
        ),
        child: Row(
          children: [
            Container(
              width: 38,
              height: 38,
              decoration: BoxDecoration(
                color: iconBg,
                borderRadius: BorderRadius.circular(12),
              ),
              child: Icon(icon, size: 17, color: iconColor),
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
                      fontSize: 20,
                      fontWeight: FontWeight.w800,
                      color: Color(0xFF141416),
                      height: 1.15,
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
            Icon(icon, size: 14, color: fg),
            const SizedBox(width: 6),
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
    required int count,
    required bool selected,
    required Color activeBg,
    required VoidCallback onTap,
  }) {
    return GestureDetector(
      onTap: onTap,
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 13, vertical: 8),
        decoration: BoxDecoration(
          color: selected ? activeBg : const Color(0xFFF5F5F7),
          borderRadius: BorderRadius.circular(12),
        ),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Text(
              label,
              style: TextStyle(
                fontSize: 12,
                fontWeight: FontWeight.w700,
                color: selected ? Colors.white : const Color(0xFF52525B),
              ),
            ),
            const SizedBox(width: 5),
            Text(
              '$count',
              style: TextStyle(
                fontSize: 12,
                fontWeight: FontWeight.w700,
                color: (selected ? Colors.white : const Color(0xFF52525B))
                    .withValues(alpha: 0.75),
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildResidentCard(ApplicantRecord item, int idx, Map<String, int> kkMap) {
    final isBusy = _busyCode == item.queueCode;
    final monthPickups = _monthPickupCount(item);
    final kkTotal = item.noKk.trim().isNotEmpty ? (kkMap[item.noKk.trim()] ?? 0) : 0;
    final hasOtherKkPickups = kkTotal > monthPickups;
    final ageYears = _recommendActive ? _ageYears(item) : null;

    return Container(
      margin: const EdgeInsets.only(bottom: 12),
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(20),
        border: Border.all(color: Colors.black.withValues(alpha: 0.06)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          // TOP HEADER: AVATAR + BADGES + FULL NAME (1:1 WaitingListPanel.tsx)
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              GestureDetector(
                onTap: () => _showDetailModal(item),
                child: Container(
                  width: 44,
                  height: 44,
                  decoration: BoxDecoration(
                    color: const Color(0xFFFDF2F3),
                    borderRadius: BorderRadius.circular(16),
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
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Wrap(
                      spacing: 6,
                      runSpacing: 5,
                      children: [
                        if (_recommendActive)
                          Container(
                            padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                            decoration: BoxDecoration(
                              color: const Color(0xFFCC2331),
                              borderRadius: BorderRadius.circular(8),
                            ),
                            child: Row(
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                const Icon(LucideIcons.sparkles, size: 11, color: Colors.white),
                                const SizedBox(width: 3),
                                Text(
                                  '#${idx + 1}',
                                  style: const TextStyle(
                                    fontSize: 11,
                                    fontWeight: FontWeight.w800,
                                    color: Colors.white,
                                  ),
                                ),
                              ],
                            ),
                          ),
                        Container(
                          padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 3),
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
                          padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 3),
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
                              fontSize: 11,
                              fontWeight: FontWeight.w800,
                              color: monthPickups > 0
                                  ? const Color(0xFF075985)
                                  : const Color(0xFF71717A),
                            ),
                          ),
                        ),
                        if (hasOtherKkPickups)
                          Container(
                            padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 3),
                            decoration: BoxDecoration(
                              color: const Color(0xFFFFFBEB),
                              borderRadius: BorderRadius.circular(999),
                              border: Border.all(color: const Color(0xFFFCD34D)),
                            ),
                            child: Text(
                              '1 KK sudah ambil ${kkTotal}x bln ini',
                              style: const TextStyle(
                                fontSize: 11,
                                fontWeight: FontWeight.w800,
                                color: Color(0xFF78350F),
                              ),
                            ),
                          ),
                        if (ageYears != null)
                          Container(
                            padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 3),
                            decoration: BoxDecoration(
                              color: const Color(0xFFFAF5FF),
                              borderRadius: BorderRadius.circular(999),
                              border: Border.all(color: const Color(0xFFE9D5FF)),
                            ),
                            child: Text(
                              '$ageYears thn',
                              style: const TextStyle(
                                fontSize: 11,
                                fontWeight: FontWeight.w700,
                                color: Color(0xFF6B21A8),
                              ),
                            ),
                          ),
                      ],
                    ),
                    const SizedBox(height: 6),
                    Text(
                      item.namaLengkap,
                      style: const TextStyle(
                        fontSize: 15.5,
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

          const SizedBox(height: 12),

          // SPACIOUS METADATA GRID (#F8F8FA rounded-2xl, 1:1 WaitingListPanel.tsx)
          Container(
            width: double.infinity,
            padding: const EdgeInsets.all(12),
            decoration: BoxDecoration(
              color: const Color(0xFFF8F8FA),
              borderRadius: BorderRadius.circular(16),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                _metaLine(
                  LucideIcons.idCard,
                  'NIK: ${item.nik}',
                  const Color(0xFF141416),
                  mono: true,
                ),
                if (item.noKk.isNotEmpty) ...[
                  const SizedBox(height: 6),
                  _metaLine(
                    LucideIcons.users,
                    'KK: ${item.noKk}',
                    const Color(0xFF52525B),
                    mono: true,
                  ),
                ],
                const SizedBox(height: 6),
                _metaLine(
                  LucideIcons.mapPin,
                  '${item.dusun.isNotEmpty ? 'Dusun ${item.dusun}, ' : ''}RT ${item.rt.isNotEmpty ? item.rt : '-'} / RW ${item.rw.isNotEmpty ? item.rw : '-'}${item.alamat.isNotEmpty && item.dusun.isEmpty ? ' • ${item.alamat}' : ''}',
                  const Color(0xFF52525B),
                ),
                const SizedBox(height: 6),
                _metaLine(
                  LucideIcons.flame,
                  '${item.jenisTabung} (${item.jumlahTabung} tabung)',
                  const Color(0xFF141416),
                  iconColor: const Color(0xFFCC2331),
                ),
                if (item.noHp.isNotEmpty) ...[
                  const SizedBox(height: 6),
                  _metaLine(
                    LucideIcons.phone,
                    item.noHp,
                    const Color(0xFF047857),
                    iconColor: const Color(0xFF059669),
                    mono: true,
                  ),
                ],
              ],
            ),
          ),

          const SizedBox(height: 12),
          const Divider(height: 1, color: Color(0xFFF4F4F5)),
          const SizedBox(height: 12),

          // INTERACTIVE ACTION FOOTER: 2 Dropdowns + Action Buttons (1:1 WaitingListPanel.tsx)
          Row(
            children: [
              Expanded(
                child: _buildCompactDropdown(
                  value: _statuses.contains(item.statusAntrean) ? item.statusAntrean : 'MENUNGGU',
                  items: _statuses
                      .map((s) => DropdownMenuItem(value: s, child: Text(s)))
                      .toList(),
                  onChanged: isBusy
                      ? null
                      : (val) {
                          if (val != null && val != item.statusAntrean) {
                            _updateStatus(item, val, addPickup: val == 'SUDAH AMBIL');
                          }
                        },
                ),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: _buildCompactDropdown(
                  value: (int.tryParse(item.desil.trim()) != null &&
                          int.parse(item.desil.trim()) >= 1 &&
                          int.parse(item.desil.trim()) <= 10)
                      ? item.desil.trim()
                      : '',
                  items: [
                    const DropdownMenuItem(value: '', child: Text('Desil: Belum')),
                    ...List.generate(
                      10,
                      (i) => DropdownMenuItem(
                        value: '${i + 1}',
                        child: Text('Desil ${i + 1}'),
                      ),
                    ),
                  ],
                  onChanged: isBusy
                      ? null
                      : (val) {
                          if (val != null) _updateDesil(item, val);
                        },
                ),
              ),
            ],
          ),
          const SizedBox(height: 8),
          Wrap(
            spacing: 6,
            runSpacing: 6,
            children: [
              if (item.statusAntrean == 'SUDAH AMBIL')
                _actionChipButton(
                  label: isBusy ? 'Proses...' : 'Masukkan ke Antrean',
                  icon: LucideIcons.rotateCcw,
                  bg: const Color(0xFFFFFBEB),
                  fg: const Color(0xFF78350F),
                  border: const Color(0xFFFCD34D),
                  onTap: isBusy ? null : () => _updateStatus(item, 'MENUNGGU'),
                )
              else
                _actionChipButton(
                  label: isBusy ? 'Proses...' : '1 Ambil',
                  icon: LucideIcons.plus,
                  bg: const Color(0xFFECFDF5),
                  fg: const Color(0xFF065F46),
                  border: const Color(0xFFA7F3D0),
                  onTap: isBusy ? null : () => _addPickupToday(item),
                ),
              _actionChipButton(
                label: 'Detail',
                icon: LucideIcons.eye,
                bg: Colors.white,
                fg: const Color(0xFF141416),
                border: const Color(0xFFE4E4E7),
                onTap: () => _showDetailModal(item),
              ),
              _actionChipButton(
                label: 'Edit',
                icon: LucideIcons.pencil,
                bg: Colors.white,
                fg: const Color(0xFF141416),
                border: const Color(0xFFE4E4E7),
                onTap: () => widget.onEditRecord(item),
              ),
              _actionChipButton(
                label: 'Hapus',
                icon: LucideIcons.trash2,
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

  Widget _buildCompactDropdown({
    required String value,
    required List<DropdownMenuItem<String>> items,
    required ValueChanged<String?>? onChanged,
  }) {
    return Container(
      height: 40,
      padding: const EdgeInsets.symmetric(horizontal: 10),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: const Color(0xFFE4E4E7)),
      ),
      child: DropdownButtonHideUnderline(
        child: DropdownButton<String>(
          value: value,
          isExpanded: true,
          icon: const Icon(LucideIcons.chevronDown, size: 15, color: Color(0xFF71717A)),
          style: const TextStyle(
            fontSize: 12,
            fontWeight: FontWeight.w700,
            color: Color(0xFF141416),
          ),
          items: items,
          onChanged: onChanged,
        ),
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
        const SizedBox(width: 8),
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
      padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 3),
      decoration: BoxDecoration(
        color: bg,
        borderRadius: BorderRadius.circular(999),
        border: Border.all(color: border),
      ),
      child: Text(
        status,
        style: TextStyle(
          fontSize: 11,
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
    Color dot = const Color(0xFF71717A);
    if (num != null) {
      if (num <= 4) {
        bg = const Color(0xFFECFDF5);
        fg = const Color(0xFF047857);
        border = const Color(0xFFA7F3D0);
        dot = const Color(0xFF10B981);
      } else if (num <= 6) {
        bg = const Color(0xFFFFFBEB);
        fg = const Color(0xFFB45309);
        border = const Color(0xFFFDE68A);
        dot = const Color(0xFFF59E0B);
      } else {
        bg = const Color(0xFFFEF2F2);
        fg = const Color(0xFFB91C1C);
        border = const Color(0xFFFECACA);
        dot = const Color(0xFFEF4444);
      }
    }
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 3),
      decoration: BoxDecoration(
        color: bg,
        borderRadius: BorderRadius.circular(999),
        border: Border.all(color: border),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Container(
            width: 6,
            height: 6,
            decoration: BoxDecoration(color: dot, shape: BoxShape.circle),
          ),
          const SizedBox(width: 5),
          Text(
            'Desil $desilRaw',
            style: TextStyle(fontSize: 11, fontWeight: FontWeight.w800, color: fg),
          ),
        ],
      ),
    );
  }
}
