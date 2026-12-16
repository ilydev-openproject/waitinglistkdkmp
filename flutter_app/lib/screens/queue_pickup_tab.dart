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
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(24)),
        title: const Row(
          children: [
            Icon(Icons.nfc_rounded, color: Color(0xFFCC2331)),
            SizedBox(width: 8),
            Text(
              'Tempelkan e-KTP Warga',
              style: TextStyle(fontSize: 17, fontWeight: FontWeight.w800),
            ),
          ],
        ),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Container(
              padding: const EdgeInsets.all(20),
              decoration: const BoxDecoration(
                color: Color(0xFFFFECEE),
                shape: BoxShape.circle,
              ),
              child: const Icon(Icons.contactless_rounded, size: 54, color: Color(0xFFCC2331)),
            ),
            const SizedBox(height: 14),
            const Text(
              'Tempelkan kartu e-KTP di bagian belakang HP Android Anda...',
              textAlign: TextAlign.center,
              style: TextStyle(fontSize: 13, color: Color(0xFF4B5563)),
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
    final matched =
        widget.items.where((x) => x.nfcUid.toUpperCase() == uid.toUpperCase()).toList();
    if (matched.isNotEmpty) {
      await _showConfirmPickupDialog(matched.first, uid);
      return;
    }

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
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(24)),
        title: const Text(
          'Konfirmasi Pengambilan Gas',
          style: TextStyle(fontWeight: FontWeight.w800),
        ),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Container(
              width: double.infinity,
              padding: const EdgeInsets.all(14),
              decoration: BoxDecoration(
                color: const Color(0xFFF6F7FA),
                borderRadius: BorderRadius.circular(14),
                border: Border.all(color: const Color(0xFFE5E7EB)),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    applicant.namaLengkap,
                    style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 16),
                  ),
                  const SizedBox(height: 6),
                  Text('NIK: ${applicant.nik}', style: const TextStyle(fontSize: 12)),
                  Text(
                    'No. KK: ${applicant.noKk.isEmpty ? '-' : applicant.noKk}',
                    style: const TextStyle(fontSize: 12),
                  ),
                  Text(
                    'Tabung: ${applicant.jenisTabung} (${applicant.jumlahTabung}x)',
                    style: const TextStyle(fontSize: 12),
                  ),
                  Text(
                    'Ambil bulan ini: ${applicant.monthlyPickups}x',
                    style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w700),
                  ),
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
                  borderRadius: BorderRadius.circular(12),
                  border: Border.all(color: Colors.amber.shade300),
                ),
                child: Text(
                  'Perhatian: ${sameKkOtherPickups.length} anggota lain dalam 1 KK sudah mengambil bulan ini (${sameKkOtherPickups.map((e) => e.namaLengkap).join(', ')}).',
                  style: TextStyle(
                    fontSize: 12,
                    color: Colors.amber.shade900,
                    fontWeight: FontWeight.w600,
                  ),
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
              backgroundColor: const Color(0xFF16794C),
              foregroundColor: Colors.white,
            ),
            onPressed: () => Navigator.pop(ctx, true),
            icon: const Icon(Icons.check_circle_rounded, size: 18),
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
            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(24)),
            title: const Text(
              'Kartu NFC Belum Tertaut',
              style: TextStyle(fontSize: 16, fontWeight: FontWeight.w800),
            ),
            content: SizedBox(
              width: double.maxFinite,
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Container(
                    padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                    decoration: BoxDecoration(
                      color: const Color(0xFFF3F4F6),
                      borderRadius: BorderRadius.circular(8),
                    ),
                    child: Text(
                      'UID: $uid',
                      style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w700),
                    ),
                  ),
                  const SizedBox(height: 10),
                  TextField(
                    decoration: const InputDecoration(
                      hintText: 'Cari nama / NIK warga...',
                      prefixIcon: Icon(Icons.search),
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
                          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
                          selected: isSelected,
                          selectedTileColor: const Color(0xFFFFECEE),
                          title: Text(
                            item.namaLengkap,
                            style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 13),
                          ),
                          subtitle: Text(
                            'NIK: ${item.nik} • ${item.queueCode}',
                            style: const TextStyle(fontSize: 11),
                          ),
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
                style: ElevatedButton.styleFrom(
                  backgroundColor: const Color(0xFFCC2331),
                  foregroundColor: Colors.white,
                ),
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

  Future<void> _deleteApplicant(ApplicantRecord item) async {
    final confirm = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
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
        borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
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
                  width: 40,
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
              _DetailLine('NFC UID', item.nfcUid.isEmpty ? 'Belum ditautkan' : item.nfcUid),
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
              Row(
                children: [
                  Expanded(
                    child: OutlinedButton.icon(
                      onPressed: () {
                        Navigator.pop(ctx);
                        _linkNfcOnly(item);
                      },
                      icon: const Icon(Icons.nfc_rounded, size: 18),
                      label: Text(item.nfcUid.isEmpty ? 'Tautkan NFC' : 'Ubah NFC'),
                    ),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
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
                      label: const Text('Hapus'),
                    ),
                  ),
                ],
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
    final waitingCount = widget.items.where((x) => x.statusAntrean == 'MENUNGGU').length;
    final pickedCount = widget.items.where((x) => x.statusAntrean == 'SUDAH AMBIL').length;

    return Column(
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 14, 16, 8),
          child: Column(
            children: [
              // Modern Gradient NFC Hero Banner
              Material(
                color: Colors.transparent,
                child: InkWell(
                  onTap: _busyAction ? null : _startNfcPickupFlow,
                  borderRadius: BorderRadius.circular(20),
                  child: Ink(
                    padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 15),
                    decoration: BoxDecoration(
                      gradient: const LinearGradient(
                        colors: [Color(0xFFD92636), Color(0xFFA61724)],
                        begin: Alignment.topLeft,
                        end: Alignment.bottomRight,
                      ),
                      borderRadius: BorderRadius.circular(20),
                      boxShadow: [
                        BoxShadow(
                          color: const Color(0xFFCC2331).withValues(alpha: 0.25),
                          blurRadius: 14,
                          offset: const Offset(0, 6),
                        ),
                      ],
                    ),
                    child: Row(
                      children: [
                        Container(
                          padding: const EdgeInsets.all(10),
                          decoration: BoxDecoration(
                            color: Colors.white.withValues(alpha: 0.2),
                            borderRadius: BorderRadius.circular(14),
                          ),
                          child: const Icon(Icons.nfc_rounded, color: Colors.white, size: 26),
                        ),
                        const SizedBox(width: 14),
                        const Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                'Tap NFC e-KTP (Ambil Gas)',
                                style: TextStyle(
                                  color: Colors.white,
                                  fontSize: 15,
                                  fontWeight: FontWeight.w800,
                                ),
                              ),
                              SizedBox(height: 2),
                              Text(
                                'Tempel kartu e-KTP warga untuk konfirmasi instan',
                                style: TextStyle(color: Colors.white70, fontSize: 11),
                              ),
                            ],
                          ),
                        ),
                        const Icon(Icons.arrow_forward_ios_rounded, color: Colors.white70, size: 16),
                      ],
                    ),
                  ),
                ),
              ),
              const SizedBox(height: 12),

              // Stats Strip
              Row(
                children: [
                  Expanded(
                    child: _StatChip(
                      label: 'Total',
                      value: '${widget.items.length}',
                      color: const Color(0xFF141416),
                    ),
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: _StatChip(
                      label: 'Menunggu',
                      value: '$waitingCount',
                      color: const Color(0xFFB45309),
                    ),
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: _StatChip(
                      label: 'Sudah Ambil',
                      value: '$pickedCount',
                      color: const Color(0xFF16794C),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 10),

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

              // Filter Chips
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
                      showCheckmark: false,
                      label: Text(
                        st,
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
                            padding: const EdgeInsets.fromLTRB(16, 4, 16, 28),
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
                                onLinkNfc: () => _linkNfcOnly(item),
                              );
                            },
                          ),
          ),
        ),
      ],
    );
  }
}

class _ApplicantQueueCard extends StatelessWidget {
  final ApplicantRecord item;
  final bool busy;
  final VoidCallback onTap;
  final VoidCallback onPickup;
  final VoidCallback onRequeue;
  final VoidCallback onLinkNfc;

  const _ApplicantQueueCard({
    required this.item,
    required this.busy,
    required this.onTap,
    required this.onPickup,
    required this.onRequeue,
    required this.onLinkNfc,
  });

  @override
  Widget build(BuildContext context) {
    final isPicked = item.statusAntrean == 'SUDAH AMBIL';
    final desilNum = int.tryParse(item.desil) ?? 0;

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
                  Container(
                    padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                    decoration: BoxDecoration(
                      color: const Color(0xFFF3F4F6),
                      borderRadius: BorderRadius.circular(8),
                    ),
                    child: Text(
                      item.queueCode,
                      style: const TextStyle(
                        fontSize: 10,
                        fontWeight: FontWeight.w800,
                        color: Color(0xFF4B5563),
                      ),
                    ),
                  ),
                  const SizedBox(width: 6),
                  if (item.nfcUid.isNotEmpty)
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 3),
                      decoration: BoxDecoration(
                        color: const Color(0xFFEAFBF0),
                        borderRadius: BorderRadius.circular(8),
                      ),
                      child: const Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Icon(Icons.nfc_rounded, size: 12, color: Color(0xFF16794C)),
                          SizedBox(width: 3),
                          Text(
                            'NFC',
                            style: TextStyle(
                              fontSize: 10,
                              fontWeight: FontWeight.w800,
                              color: Color(0xFF16794C),
                            ),
                          ),
                        ],
                      ),
                    ),
                  const Spacer(),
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
                item.namaLengkap,
                style: const TextStyle(
                  fontSize: 16,
                  fontWeight: FontWeight.w800,
                  color: Color(0xFF141416),
                ),
              ),
              const SizedBox(height: 3),
              Text(
                'NIK ${item.nik} • RT ${item.rt}/RW ${item.rw}',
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
                          'Bulan ini: ${item.monthlyPickups}x',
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
              Row(
                children: [
                  Expanded(
                    child: isPicked
                        ? OutlinedButton.icon(
                            onPressed: busy ? null : onRequeue,
                            icon: const Icon(Icons.replay_rounded, size: 16),
                            label: const Text('Masuk Antrean', style: TextStyle(fontSize: 12)),
                          )
                        : ElevatedButton.icon(
                            style: ElevatedButton.styleFrom(
                              backgroundColor: const Color(0xFF16794C),
                              foregroundColor: Colors.white,
                            ),
                            onPressed: busy ? null : onPickup,
                            icon: const Icon(Icons.check_rounded, size: 16),
                            label: const Text('Sudah Ambil', style: TextStyle(fontSize: 12)),
                          ),
                  ),
                  const SizedBox(width: 8),
                  OutlinedButton.icon(
                    onPressed: busy ? null : onLinkNfc,
                    icon: const Icon(Icons.nfc_rounded, size: 16),
                    label: Text(
                      item.nfcUid.isEmpty ? 'Tautkan' : 'Ubah NFC',
                      style: const TextStyle(fontSize: 12),
                    ),
                  ),
                ],
              ),
            ],
          ),
        ),
      ),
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
      padding: const EdgeInsets.symmetric(vertical: 10, horizontal: 10),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: const Color(0xFFE7E7EE)),
      ),
      child: Column(
        children: [
          Text(value, style: TextStyle(fontSize: 17, fontWeight: FontWeight.w900, color: color)),
          const SizedBox(height: 2),
          Text(label, style: const TextStyle(fontSize: 11, color: Color(0xFF6B6B75))),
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
