import 'package:flutter/material.dart';
import '../models/kopdes_models.dart';
import '../services/api_service.dart';
import '../services/nfc_service.dart';

class QueuePickupTab extends StatefulWidget {
  final VillageInfo village;
  final KopdesApiService apiService;
  final List<ApplicantRecord> items;
  final bool loading;
  final String error;
  final Future<void> Function() onRefresh;

  const QueuePickupTab({
    super.key,
    required this.village,
    required this.apiService,
    required this.items,
    required this.loading,
    required this.error,
    required this.onRefresh,
  });

  @override
  State<QueuePickupTab> createState() => _QueuePickupTabState();
}

class _QueuePickupTabState extends State<QueuePickupTab> {
  final KopdesNfcService _nfcService = KopdesNfcService();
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

  Future<void> _startNfcPickupFlow() async {
    final scanFuture = _nfcService.scanCardUid();

    if (!mounted) return;
    showDialog<void>(
      context: context,
      barrierDismissible: false,
      builder: (ctx) => AlertDialog(
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
        title: const Row(
          children: [
            Icon(Icons.nfc, color: Color(0xFFCC2331)),
            SizedBox(width: 8),
            Text('Tempelkan e-KTP Warga', style: TextStyle(fontSize: 17, fontWeight: FontWeight.w800)),
          ],
        ),
        content: const Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            SizedBox(height: 8),
            Icon(Icons.contactless, size: 64, color: Color(0xFFCC2331)),
            SizedBox(height: 12),
            Text(
              'Tempelkan kartu e-KTP di bagian belakang HP Android Anda...',
              textAlign: TextAlign.center,
              style: TextStyle(fontSize: 13),
            ),
          ],
        ),
        actions: [
          TextButton(
            onPressed: () {
              _nfcService.cancelScan();
              Navigator.of(ctx).pop();
            },
            child: const Text('Batal'),
          ),
        ],
      ),
    );

    try {
      final result = await scanFuture;
      if (!mounted) return;
      Navigator.of(context, rootNavigator: true).pop();
      await _handleScannedNfcUid(result.uid);
    } catch (e) {
      if (!mounted) return;
      Navigator.of(context, rootNavigator: true).maybePop();
      final msg = e.toString().replaceFirst('Exception: ', '');
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(msg)));
    }
  }

  Future<void> _handleScannedNfcUid(String uid) async {
    final matched = widget.items.where((x) => x.nfcUid.toUpperCase() == uid.toUpperCase()).toList();
    if (matched.isNotEmpty) {
      await _showConfirmPickupDialog(matched.first, uid);
      return;
    }

    // Not linked yet -> let petugas link UID to an existing resident in the waiting list
    if (!mounted) return;
    await _showLinkNfcDialog(uid);
  }

  Future<void> _showConfirmPickupDialog(ApplicantRecord applicant, String uid) async {
    final sameKkOtherPickups = applicant.noKk.isNotEmpty
        ? widget.items
            .where((x) =>
                x.noKk == applicant.noKk &&
                x.queueCode != applicant.queueCode &&
                x.monthlyPickups > 0)
            .toList()
        : <ApplicantRecord>[];

    final confirmed = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
        title: const Text('Konfirmasi Pengambilan Gas', style: TextStyle(fontWeight: FontWeight.w800)),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Container(
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(
                color: Colors.grey.shade100,
                borderRadius: BorderRadius.circular(12),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(applicant.namaLengkap, style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 16)),
                  const SizedBox(height: 4),
                  Text('NIK: ${applicant.nik}', style: const TextStyle(fontSize: 12)),
                  Text('No. KK: ${applicant.noKk.isEmpty ? '-' : applicant.noKk}', style: const TextStyle(fontSize: 12)),
                  Text('Tabung: ${applicant.jenisTabung} (${applicant.jumlahTabung}x)', style: const TextStyle(fontSize: 12)),
                  Text('Status saat ini: ${applicant.statusAntrean}', style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w700)),
                  Text('Ambil bulan ini: ${applicant.monthlyPickups}x', style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w700)),
                  if (applicant.desil.isNotEmpty)
                    Text('Desil: ${applicant.desil}', style: const TextStyle(fontSize: 12)),
                  Text('NFC UID: $uid', style: const TextStyle(fontSize: 11, color: Colors.black54)),
                ],
              ),
            ),
            if (sameKkOtherPickups.isNotEmpty) ...[
              const SizedBox(height: 10),
              Container(
                padding: const EdgeInsets.all(10),
                decoration: BoxDecoration(
                  color: Colors.amber.shade50,
                  borderRadius: BorderRadius.circular(10),
                  border: Border.all(color: Colors.amber.shade300),
                ),
                child: Text(
                  'Perhatian: ${sameKkOtherPickups.length} anggota lain dalam 1 KK sudah mengambil bulan ini (${sameKkOtherPickups.map((e) => e.namaLengkap).join(', ')}).',
                  style: TextStyle(fontSize: 12, color: Colors.amber.shade900, fontWeight: FontWeight.w600),
                ),
              ),
            ],
          ],
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx, false),
            child: const Text('Batal'),
          ),
          ElevatedButton.icon(
            style: ElevatedButton.styleFrom(
              backgroundColor: Colors.green.shade600,
              foregroundColor: Colors.white,
            ),
            onPressed: () => Navigator.pop(ctx, true),
            icon: const Icon(Icons.check_circle),
            label: const Text('Tandai Sudah Ambil'),
          ),
        ],
      ),
    );

    if (confirmed == true) {
      await _updateStatus(applicant, 'SUDAH AMBIL', addPickupToday: true);
    }
  }

  Future<void> _showLinkNfcDialog(String uid) async {
    String query = '';
    ApplicantRecord? selected;

    await showDialog<void>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setDlgState) {
          final candidates = widget.items.where((x) {
            if (query.trim().isEmpty) return true;
            final q = query.trim().toLowerCase();
            return x.namaLengkap.toLowerCase().contains(q) ||
                x.nik.toLowerCase().contains(q) ||
                x.queueCode.toLowerCase().contains(q);
          }).take(25).toList();

          return AlertDialog(
            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
            title: const Text('Kartu NFC Belum Tertaut', style: TextStyle(fontSize: 16, fontWeight: FontWeight.w800)),
            content: SizedBox(
              width: double.maxFinite,
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text('UID Kartu: $uid', style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w700)),
                  const SizedBox(height: 8),
                  TextField(
                    decoration: const InputDecoration(
                      hintText: 'Cari nama / NIK warga untuk ditautkan...',
                      prefixIcon: Icon(Icons.search),
                      border: OutlineInputBorder(),
                      isDense: true,
                    ),
                    onChanged: (v) => setDlgState(() => query = v),
                  ),
                  const SizedBox(height: 8),
                  SizedBox(
                    height: 220,
                    child: ListView.builder(
                      itemCount: candidates.length,
                      itemBuilder: (_, idx) {
                        final item = candidates[idx];
                        final isSelected = selected?.queueCode == item.queueCode;
                        return ListTile(
                          dense: true,
                          selected: isSelected,
                          selectedTileColor: Colors.red.shade50,
                          title: Text(item.namaLengkap, style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 13)),
                          subtitle: Text('NIK: ${item.nik} • ${item.queueCode}', style: const TextStyle(fontSize: 11)),
                          onTap: () => setDlgState(() => selected = item),
                        );
                      },
                    ),
                  ),
                ],
              ),
            ),
            actions: [
              TextButton(
                onPressed: () => Navigator.pop(ctx),
                child: const Text('Tutup'),
              ),
              ElevatedButton(
                onPressed: selected == null
                    ? null
                    : () async {
                        final target = selected!;
                        Navigator.pop(ctx);
                        await _linkNfcAndMaybePickup(target, uid);
                      },
                child: const Text('Tautkan & Ambil Gas'),
              ),
            ],
          );
        },
      ),
    );
  }

  Future<void> _linkNfcAndMaybePickup(ApplicantRecord target, String uid) async {
    setState(() => _busyAction = true);
    try {
      await widget.apiService.updateApplicant(
        desaSlug: widget.village.slug,
        queueCode: target.queueCode,
        statusAntrean: 'SUDAH AMBIL',
        addPickupToday: true,
        nfcUid: uid,
      );
      await widget.onRefresh();
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('NFC ditautkan ke ${target.namaLengkap} & ditandai SUDAH AMBIL.')),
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

  Future<void> _linkNfcOnly(ApplicantRecord target) async {
    try {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Tempelkan e-KTP warga ke belakang HP...')),
      );
      final res = await _nfcService.scanCardUid();
      setState(() => _busyAction = true);
      await widget.apiService.updateApplicant(
        desaSlug: widget.village.slug,
        queueCode: target.queueCode,
        nfcUid: res.uid,
      );
      await widget.onRefresh();
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('NFC UID ${res.uid} disimpan untuk ${target.namaLengkap}.')),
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

  @override
  Widget build(BuildContext context) {
    final list = _filteredItems;
    final waitingCount = widget.items.where((x) => x.statusAntrean == 'MENUNGGU').length;
    final pickedCount = widget.items.where((x) => x.statusAntrean == 'SUDAH AMBIL').length;

    return Column(
      children: [
        // Prominent NFC Tap Pickup Banner
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 12, 16, 8),
          child: Column(
            children: [
              SizedBox(
                width: double.infinity,
                child: ElevatedButton.icon(
                  style: ElevatedButton.styleFrom(
                    backgroundColor: const Color(0xFFCC2331),
                    foregroundColor: Colors.white,
                    padding: const EdgeInsets.symmetric(vertical: 14),
                    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
                  ),
                  onPressed: _busyAction ? null : _startNfcPickupFlow,
                  icon: const Icon(Icons.nfc, size: 22),
                  label: const Text(
                    'Tap NFC e-KTP (Ambil Gas)',
                    style: TextStyle(fontSize: 15, fontWeight: FontWeight.w800),
                  ),
                ),
              ),
              const SizedBox(height: 10),
              Row(
                children: [
                  Expanded(
                    child: _StatChip(label: 'Total', value: '${widget.items.length}', color: Colors.black87),
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: _StatChip(label: 'Menunggu', value: '$waitingCount', color: Colors.amber.shade800),
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: _StatChip(label: 'Sudah Ambil', value: '$pickedCount', color: Colors.green.shade700),
                  ),
                ],
              ),
              const SizedBox(height: 10),
              TextField(
                controller: _searchController,
                onChanged: (v) => setState(() => _searchQuery = v),
                decoration: InputDecoration(
                  hintText: 'Cari nama, NIK, No. KK, dusun...',
                  prefixIcon: const Icon(Icons.search),
                  suffixIcon: _searchQuery.isNotEmpty
                      ? IconButton(
                          icon: const Icon(Icons.clear),
                          onPressed: () {
                            _searchController.clear();
                            setState(() => _searchQuery = '');
                          },
                        )
                      : null,
                  filled: true,
                  fillColor: Colors.white,
                  border: OutlineInputBorder(
                    borderRadius: BorderRadius.circular(12),
                    borderSide: BorderSide(color: Colors.grey.shade300),
                  ),
                  isDense: true,
                ),
              ),
              const SizedBox(height: 8),
              SizedBox(
                height: 36,
                child: ListView.separated(
                  scrollDirection: Axis.horizontal,
                  itemCount: _statusFilters.length,
                  separatorBuilder: (_, __) => const SizedBox(width: 6),
                  itemBuilder: (_, idx) {
                    final st = _statusFilters[idx];
                    final selected = _statusFilter == st;
                    return ChoiceChip(
                      label: Text(st, style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w700)),
                      selected: selected,
                      selectedColor: const Color(0xFF141416),
                      labelStyle: TextStyle(color: selected ? Colors.white : Colors.black87),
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
                                padding: EdgeInsets.all(32),
                                child: Text('Tidak ada data antrean yang cocok.', textAlign: TextAlign.center),
                              ),
                            ],
                          )
                        : ListView.builder(
                            padding: const EdgeInsets.fromLTRB(16, 4, 16, 24),
                            itemCount: list.length,
                            itemBuilder: (_, idx) {
                              final item = list[idx];
                              return Card(
                                margin: const EdgeInsets.only(bottom: 10),
                                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
                                child: Padding(
                                  padding: const EdgeInsets.all(14),
                                  child: Column(
                                    crossAxisAlignment: CrossAxisAlignment.start,
                                    children: [
                                      Row(
                                        mainAxisAlignment: MainAxisAlignment.spaceBetween,
                                        children: [
                                          Text(
                                            item.queueCode,
                                            style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w800, color: Colors.black54),
                                          ),
                                          Row(
                                            children: [
                                              if (item.nfcUid.isNotEmpty)
                                                const Padding(
                                                  padding: EdgeInsets.only(right: 6),
                                                  child: Icon(Icons.nfc, size: 16, color: Colors.green),
                                                ),
                                              Container(
                                                padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                                                decoration: BoxDecoration(
                                                  color: item.statusAntrean == 'SUDAH AMBIL'
                                                      ? Colors.green.shade50
                                                      : Colors.amber.shade50,
                                                  borderRadius: BorderRadius.circular(999),
                                                ),
                                                child: Text(
                                                  item.statusAntrean,
                                                  style: TextStyle(
                                                    fontSize: 10,
                                                    fontWeight: FontWeight.w800,
                                                    color: item.statusAntrean == 'SUDAH AMBIL'
                                                        ? Colors.green.shade800
                                                        : Colors.amber.shade900,
                                                  ),
                                                ),
                                              ),
                                            ],
                                          ),
                                        ],
                                      ),
                                      const SizedBox(height: 6),
                                      Text(
                                        item.namaLengkap,
                                        style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w800),
                                      ),
                                      const SizedBox(height: 2),
                                      Text('NIK: ${item.nik}', style: const TextStyle(fontSize: 12, color: Colors.black87)),
                                      if (item.noKk.isNotEmpty)
                                        Text('KK: ${item.noKk}', style: const TextStyle(fontSize: 12, color: Colors.black54)),
                                      Text(
                                        'RT ${item.rt} / RW ${item.rw} • ${item.dusun.isNotEmpty ? item.dusun : item.desaKelurahan}',
                                        style: const TextStyle(fontSize: 12, color: Colors.black54),
                                      ),
                                      const SizedBox(height: 6),
                                      Wrap(
                                        spacing: 6,
                                        runSpacing: 6,
                                        children: [
                                          if (item.monthlyPickups > 0)
                                            Chip(
                                              visualDensity: VisualDensity.compact,
                                              label: Text(
                                                'Bulan ini: ${item.monthlyPickups}x',
                                                style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w700),
                                              ),
                                            ),
                                          if (item.desil.isNotEmpty)
                                            Chip(
                                              visualDensity: VisualDensity.compact,
                                              label: Text(
                                                'Desil ${item.desil}',
                                                style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w700),
                                              ),
                                            ),
                                        ],
                                      ),
                                      const SizedBox(height: 8),
                                      Wrap(
                                        spacing: 8,
                                        runSpacing: 6,
                                        children: [
                                          if (item.statusAntrean != 'SUDAH AMBIL')
                                            ElevatedButton.icon(
                                              style: ElevatedButton.styleFrom(
                                                backgroundColor: Colors.green.shade600,
                                                foregroundColor: Colors.white,
                                                padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                                              ),
                                              onPressed: _busyAction
                                                  ? null
                                                  : () => _updateStatus(item, 'SUDAH AMBIL', addPickupToday: true),
                                              icon: const Icon(Icons.check, size: 16),
                                              label: const Text('Sudah Ambil', style: TextStyle(fontSize: 12)),
                                            )
                                          else
                                            OutlinedButton.icon(
                                              onPressed: _busyAction
                                                  ? null
                                                  : () => _updateStatus(item, 'MENUNGGU'),
                                              icon: const Icon(Icons.replay, size: 16),
                                              label: const Text('Masukkan ke Antrean', style: TextStyle(fontSize: 12)),
                                            ),
                                          OutlinedButton.icon(
                                            onPressed: _busyAction ? null : () => _linkNfcOnly(item),
                                            icon: const Icon(Icons.nfc, size: 16),
                                            label: Text(
                                              item.nfcUid.isEmpty ? 'Tautkan NFC' : 'Update NFC',
                                              style: const TextStyle(fontSize: 12),
                                            ),
                                          ),
                                        ],
                                      ),
                                    ],
                                  ),
                                ),
                              );
                            },
                          ),
          ),
        ),
      ],
    );
  }
}

class _StatChip extends StatelessWidget {
  final String label;
  final String value;
  final Color color;

  const _StatChip({required this.label, required this.value, required this.color});

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(vertical: 8, horizontal: 10),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: Colors.grey.shade200),
      ),
      child: Column(
        children: [
          Text(value, style: TextStyle(fontSize: 16, fontWeight: FontWeight.w800, color: color)),
          Text(label, style: const TextStyle(fontSize: 11, color: Colors.black54)),
        ],
      ),
    );
  }
}
