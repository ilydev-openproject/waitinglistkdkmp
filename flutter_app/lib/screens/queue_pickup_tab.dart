import 'package:flutter/material.dart';
import '../models/kopdes_models.dart';
import '../services/api_service.dart';

class QueuePickupTab extends StatefulWidget {
  final VillageInfo village;
  final KopdesApiService apiService;
  final List<ApplicantRecord> items;
  final bool loading;
  final String error;
  final Future<void> Function() onRefresh;
  final VoidCallback onGoInput;

  const QueuePickupTab({
    super.key,
    required this.village,
    required this.apiService,
    required this.items,
    required this.loading,
    required this.error,
    required this.onRefresh,
    required this.onGoInput,
  });

  @override
  State<QueuePickupTab> createState() => _QueuePickupTabState();
}

class _QueuePickupTabState extends State<QueuePickupTab> {
  final TextEditingController _searchController = TextEditingController();
  String _statusFilter = 'SEMUA';
  String _searchQuery = '';
  bool _busyAction = false;

  static const _statusFilters = [
    'SEMUA',
    'MENUNGGU',
    'TERVERIFIKASI',
    'DIHUBUNGI',
    'SUDAH AMBIL',
    'DITOLAK',
  ];

  @override
  void dispose() {
    _searchController.dispose();
    super.dispose();
  }

  List<ApplicantRecord> get _filteredItems {
    final q = _searchQuery.trim().toLowerCase();
    return widget.items.where((item) {
      if (_statusFilter != 'SEMUA' && item.statusAntrean != _statusFilter) {
        return false;
      }
      if (q.isEmpty) return true;
      return item.namaLengkap.toLowerCase().contains(q) ||
          item.nik.toLowerCase().contains(q) ||
          item.noKk.toLowerCase().contains(q) ||
          item.queueCode.toLowerCase().contains(q) ||
          item.dusun.toLowerCase().contains(q) ||
          item.alamat.toLowerCase().contains(q);
    }).toList();
  }

  int _countForStatus(String st) {
    if (st == 'SEMUA') return widget.items.length;
    return widget.items.where((x) => x.statusAntrean == st).length;
  }

  Future<void> _updateStatus(
    ApplicantRecord item,
    String nextStatus, {
    bool addPickupToday = false,
  }) async {
    setState(() => _busyAction = true);
    try {
      await widget.apiService.updateApplicant(
        desaSlug: widget.village.slug,
        queueCode: item.queueCode,
        statusAntrean: nextStatus,
        addPickupToday: addPickupToday,
      );
      await widget.onRefresh();
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('${item.namaLengkap} diubah ke $nextStatus.')),
      );
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(e.toString().replaceFirst('Exception: ', ''))),
      );
    } finally {
      if (mounted) setState(() => _busyAction = false);
    }
  }

  Future<void> _deleteApplicant(ApplicantRecord item) async {
    final confirm = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(22)),
        title: const Text('Hapus Data Warga?'),
        content: Text('Yakin menghapus ${item.namaLengkap} (${item.queueCode}) dari antrean?'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Batal')),
          ElevatedButton(
            style: ElevatedButton.styleFrom(backgroundColor: Colors.red, foregroundColor: Colors.white),
            onPressed: () => Navigator.pop(ctx, true),
            child: const Text('Hapus'),
          ),
        ],
      ),
    );
    if (confirm != true) return;

    setState(() => _busyAction = true);
    try {
      await widget.apiService.deleteApplicant(
        desaSlug: widget.village.slug,
        queueCode: item.queueCode,
      );
      await widget.onRefresh();
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('${item.namaLengkap} dihapus.')),
      );
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(e.toString().replaceFirst('Exception: ', ''))),
      );
    } finally {
      if (mounted) setState(() => _busyAction = false);
    }
  }

  void _openDetailSheet(ApplicantRecord item) {
    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.white,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(28)),
      ),
      builder: (ctx) => Padding(
        padding: const EdgeInsets.fromLTRB(20, 14, 20, 28),
        child: SingleChildScrollView(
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
              Text(
                item.namaLengkap,
                style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w900),
              ),
              const SizedBox(height: 4),
              Text(
                '${item.queueCode} • ${item.statusAntrean}',
                style: const TextStyle(fontSize: 12, color: Color(0xFF6B6B75), fontWeight: FontWeight.w700),
              ),
              const Divider(height: 22),
              _DetailLine('NIK', item.nik),
              _DetailLine('No. KK', item.noKk.isEmpty ? '-' : item.noKk),
              _DetailLine('Alamat', '${item.alamat} RT ${item.rt}/RW ${item.rw}'),
              _DetailLine('Desa / Kec', '${item.desaKelurahan} • ${item.kecamatan}'),
              _DetailLine('No. HP / WA', item.noHp.isEmpty ? '-' : item.noHp),
              _DetailLine('Tabung', '${item.jenisTabung} (${item.jumlahTabung}x)'),
              _DetailLine('Desil', item.desil.isEmpty ? '-' : 'Desil ${item.desil}'),
              _DetailLine('Ambil Bulan Ini', '${item.monthlyPickups}x'),
              const SizedBox(height: 14),
              const Text('Ubah Status Cepat', style: TextStyle(fontSize: 12, fontWeight: FontWeight.w800)),
              const SizedBox(height: 8),
              Wrap(
                spacing: 8,
                runSpacing: 8,
                children: ['MENUNGGU', 'TERVERIFIKASI', 'DIHUBUNGI', 'SUDAH AMBIL', 'DITOLAK']
                    .map(
                      (st) => ChoiceChip(
                        label: Text(st, style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w700)),
                        selected: item.statusAntrean == st,
                        onSelected: (_) {
                          Navigator.pop(ctx);
                          _updateStatus(item, st, addPickupToday: st == 'SUDAH AMBIL');
                        },
                      ),
                    )
                    .toList(),
              ),
              const SizedBox(height: 16),
              SizedBox(
                width: double.infinity,
                child: OutlinedButton.icon(
                  style: OutlinedButton.styleFrom(
                    foregroundColor: Colors.red.shade700,
                    side: BorderSide(color: Colors.red.shade200),
                  ),
                  onPressed: () {
                    Navigator.pop(ctx);
                    _deleteApplicant(item);
                  },
                  icon: const Icon(Icons.delete_outline_rounded, size: 18),
                  label: const Text('Hapus Data Warga'),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final list = _filteredItems;
    final waitingCount = _countForStatus('MENUNGGU');
    final verifiedCount = _countForStatus('TERVERIFIKASI');
    final pickedCount = _countForStatus('SUDAH AMBIL');

    return Scaffold(
      backgroundColor: Colors.transparent,
      floatingActionButton: FloatingActionButton.extended(
        backgroundColor: const Color(0xFFCC2331),
        foregroundColor: Colors.white,
        onPressed: widget.onGoInput,
        icon: const Icon(Icons.person_add_alt_1_rounded),
        label: const Text('Input Warga', style: TextStyle(fontWeight: FontWeight.w800)),
      ),
      body: Column(
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 14, 16, 8),
            child: Column(
              children: [
                // Rich 2x2 KPI Summary Grid
                Row(
                  children: [
                    Expanded(
                      child: _KpiCard(
                        icon: Icons.groups_rounded,
                        label: 'Total Antrean',
                        value: '${widget.items.length}',
                        accent: const Color(0xFF141416),
                        bg: const Color(0xFFF3F4F6),
                      ),
                    ),
                    const SizedBox(width: 8),
                    Expanded(
                      child: _KpiCard(
                        icon: Icons.hourglass_top_rounded,
                        label: 'Menunggu',
                        value: '$waitingCount',
                        accent: const Color(0xFFB45309),
                        bg: const Color(0xFFFFF4E5),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 8),
                Row(
                  children: [
                    Expanded(
                      child: _KpiCard(
                        icon: Icons.verified_rounded,
                        label: 'Terverifikasi',
                        value: '$verifiedCount',
                        accent: const Color(0xFF1D4ED8),
                        bg: const Color(0xFFEFF6FF),
                      ),
                    ),
                    const SizedBox(width: 8),
                    Expanded(
                      child: _KpiCard(
                        icon: Icons.check_circle_rounded,
                        label: 'Sudah Ambil',
                        value: '$pickedCount',
                        accent: const Color(0xFF16794C),
                        bg: const Color(0xFFEAFBF0),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 12),

                // Search Field
                TextField(
                  controller: _searchController,
                  onChanged: (v) => setState(() => _searchQuery = v),
                  decoration: InputDecoration(
                    hintText: 'Cari nama, NIK, No. KK, dusun...',
                    prefixIcon: const Icon(Icons.search_rounded),
                    fillColor: Colors.white,
                    suffixIcon: _searchQuery.isNotEmpty
                        ? IconButton(
                            icon: const Icon(Icons.close),
                            onPressed: () {
                              _searchController.clear();
                              setState(() => _searchQuery = '');
                            },
                          )
                        : null,
                  ),
                ),
                const SizedBox(height: 8),

                // Filter Chips with Live Counts
                SizedBox(
                  height: 36,
                  child: ListView.separated(
                    scrollDirection: Axis.horizontal,
                    itemCount: _statusFilters.length,
                    separatorBuilder: (_, __) => const SizedBox(width: 6),
                    itemBuilder: (_, idx) {
                      final st = _statusFilters[idx];
                      final count = _countForStatus(st);
                      final selected = _statusFilter == st;
                      return ChoiceChip(
                        showCheckmark: false,
                        label: Text(
                          '$st ($count)',
                          style: TextStyle(
                            fontSize: 11,
                            fontWeight: FontWeight.w800,
                            color: selected ? Colors.white : const Color(0xFF4B5563),
                          ),
                        ),
                        selected: selected,
                        backgroundColor: Colors.white,
                        selectedColor: const Color(0xFF141416),
                        side: BorderSide(
                          color: selected ? const Color(0xFF141416) : const Color(0xFFE0E2EA),
                        ),
                        onSelected: (_) => setState(() => _statusFilter = st),
                      );
                    },
                  ),
                ),
              ],
            ),
          ),
          if (_busyAction) const LinearProgressIndicator(minHeight: 2),
          Expanded(
            child: RefreshIndicator(
              onRefresh: widget.onRefresh,
              child: widget.loading && widget.items.isEmpty
                  ? const Center(child: CircularProgressIndicator())
                  : widget.error.isNotEmpty && widget.items.isEmpty
                      ? ListView(
                          children: [
                            Padding(
                              padding: const EdgeInsets.all(24),
                              child: Text(widget.error, textAlign: TextAlign.center),
                            ),
                          ],
                        )
                      : list.isEmpty
                          ? ListView(
                              children: const [
                                Padding(
                                  padding: EdgeInsets.all(36),
                                  child: Text(
                                    'Tidak ada data antrean yang cocok.',
                                    textAlign: TextAlign.center,
                                    style: TextStyle(color: Color(0xFF6B6B75)),
                                  ),
                                ),
                              ],
                            )
                          : ListView.builder(
                              padding: const EdgeInsets.fromLTRB(16, 4, 16, 92),
                              itemCount: list.length,
                              itemBuilder: (_, idx) {
                                final item = list[idx];
                                return _ApplicantQueueCard(
                                  item: item,
                                  busy: _busyAction,
                                  onTap: () => _openDetailSheet(item),
                                  onPickup: () =>
                                      _updateStatus(item, 'SUDAH AMBIL', addPickupToday: true),
                                  onRequeue: () => _updateStatus(item, 'MENUNGGU'),
                                );
                              },
                            ),
            ),
          ),
        ],
      ),
    );
  }
}

class _ApplicantQueueCard extends StatelessWidget {
  final ApplicantRecord item;
  final bool busy;
  final VoidCallback onTap;
  final VoidCallback onPickup;
  final VoidCallback onRequeue;

  const _ApplicantQueueCard({
    required this.item,
    required this.busy,
    required this.onTap,
    required this.onPickup,
    required this.onRequeue,
  });

  @override
  Widget build(BuildContext context) {
    final isPicked = item.statusAntrean == 'SUDAH AMBIL';
    final desilNum = int.tryParse(item.desil) ?? 0;

    final initials = item.namaLengkap
        .trim()
        .split(RegExp(r'\s+'))
        .where((w) => w.isNotEmpty)
        .take(2)
        .map((w) => w[0])
        .join()
        .toUpperCase();

    Color desilBg = const Color(0xFFF3F4F6);
    Color desilFg = const Color(0xFF4B5563);
    if (desilNum >= 1 && desilNum <= 4) {
      desilBg = const Color(0xFFEAFBF0);
      desilFg = const Color(0xFF16794C);
    } else if (desilNum >= 5 && desilNum <= 6) {
      desilBg = const Color(0xFFFFF4E5);
      desilFg = const Color(0xFF9A5B00);
    } else if (desilNum >= 7) {
      desilBg = const Color(0xFFFFECEE);
      desilFg = const Color(0xFFCC2331);
    }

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
          padding: const EdgeInsets.all(15),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  CircleAvatar(
                    radius: 19,
                    backgroundColor: const Color(0xFFFFECEE),
                    child: Text(
                      initials.isEmpty ? '?' : initials,
                      style: const TextStyle(
                        fontSize: 12,
                        fontWeight: FontWeight.w900,
                        color: Color(0xFFCC2331),
                      ),
                    ),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          item.namaLengkap,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(
                            fontSize: 15,
                            fontWeight: FontWeight.w800,
                            color: Color(0xFF141416),
                          ),
                        ),
                        const SizedBox(height: 1),
                        Text(
                          '${item.queueCode} • NIK ${item.nik}',
                          style: const TextStyle(fontSize: 11, color: Color(0xFF6B6B75)),
                        ),
                      ],
                    ),
                  ),
                  Container(
                    padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                    decoration: BoxDecoration(
                      color: isPicked ? const Color(0xFFEAFBF0) : const Color(0xFFFFF4E5),
                      borderRadius: BorderRadius.circular(999),
                    ),
                    child: Text(
                      item.statusAntrean,
                      style: TextStyle(
                        fontSize: 10,
                        fontWeight: FontWeight.w800,
                        color: isPicked ? const Color(0xFF16794C) : const Color(0xFF9A5B00),
                      ),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 8),
              Text(
                'RT ${item.rt}/RW ${item.rw} • ${item.dusun.isNotEmpty ? item.dusun : item.desaKelurahan} • ${item.jenisTabung} (${item.jumlahTabung}x)',
                style: const TextStyle(fontSize: 12, color: Color(0xFF6B6B75)),
              ),
              if (item.desil.isNotEmpty || item.monthlyPickups > 0) ...[
                const SizedBox(height: 8),
                Wrap(
                  spacing: 6,
                  runSpacing: 6,
                  children: [
                    if (item.desil.isNotEmpty)
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 4),
                        decoration: BoxDecoration(
                          color: desilBg,
                          borderRadius: BorderRadius.circular(999),
                        ),
                        child: Text(
                          'Desil ${item.desil}',
                          style: TextStyle(fontSize: 11, fontWeight: FontWeight.w800, color: desilFg),
                        ),
                      ),
                    if (item.monthlyPickups > 0)
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 4),
                        decoration: BoxDecoration(
                          color: const Color(0xFFEFF6FF),
                          borderRadius: BorderRadius.circular(999),
                        ),
                        child: Text(
                          'Ambil bulan ini: ${item.monthlyPickups}x',
                          style: const TextStyle(
                            fontSize: 11,
                            fontWeight: FontWeight.w800,
                            color: Color(0xFF1D4ED8),
                          ),
                        ),
                      ),
                  ],
                ),
              ],
              const SizedBox(height: 10),
              SizedBox(
                width: double.infinity,
                child: isPicked
                    ? OutlinedButton.icon(
                        onPressed: busy ? null : onRequeue,
                        icon: const Icon(Icons.replay_rounded, size: 16),
                        label: const Text('Masukkan ke Antrean', style: TextStyle(fontSize: 12)),
                      )
                    : ElevatedButton.icon(
                        style: ElevatedButton.styleFrom(
                          backgroundColor: const Color(0xFF16794C),
                          foregroundColor: Colors.white,
                        ),
                        onPressed: busy ? null : onPickup,
                        icon: const Icon(Icons.check_rounded, size: 16),
                        label: const Text('Tandai Sudah Ambil', style: TextStyle(fontSize: 12)),
                      ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _KpiCard extends StatelessWidget {
  final IconData icon;
  final String label;
  final String value;
  final Color accent;
  final Color bg;

  const _KpiCard({
    required this.icon,
    required this.label,
    required this.value,
    required this.accent,
    required this.bg,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: const Color(0xFFE7E7EE)),
      ),
      child: Row(
        children: [
          Container(
            padding: const EdgeInsets.all(8),
            decoration: BoxDecoration(color: bg, borderRadius: BorderRadius.circular(12)),
            child: Icon(icon, size: 18, color: accent),
          ),
          const SizedBox(width: 10),
          Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(value, style: TextStyle(fontSize: 17, fontWeight: FontWeight.w900, color: accent)),
              Text(label, style: const TextStyle(fontSize: 11, color: Color(0xFF6B6B75))),
            ],
          ),
        ],
      ),
    );
  }
}

class _DetailLine extends StatelessWidget {
  final String label;
  final String value;

  const _DetailLine(this.label, this.value);

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 8),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          SizedBox(
            width: 110,
            child: Text(
              label,
              style: const TextStyle(fontSize: 12, color: Color(0xFF6B6B75), fontWeight: FontWeight.w600),
            ),
          ),
          Expanded(
            child: Text(
              value,
              style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w700, color: Color(0xFF141416)),
            ),
          ),
        ],
      ),
    );
  }
}
