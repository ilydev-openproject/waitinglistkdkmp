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
  final VoidCallback onGoConfig;

  const QueuePickupTab({
    super.key,
    required this.village,
    required this.apiService,
    required this.items,
    required this.loading,
    required this.error,
    required this.onRefresh,
    required this.onGoInput,
    required this.onGoConfig,
  });

  @override
  State<QueuePickupTab> createState() => _QueuePickupTabState();
}

class _QueuePickupTabState extends State<QueuePickupTab> {
  final TextEditingController _searchController = TextEditingController();
  String _statusFilter = 'SEMUA';
  String _searchQuery = '';
  bool _busyAction = false;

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
        SnackBar(content: Text('${item.namaLengkap} → $nextStatus')),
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
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(24)),
        title: const Text('Hapus Data?', style: TextStyle(fontWeight: FontWeight.w800)),
        content: Text('${item.namaLengkap} (${item.queueCode})'),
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
                style: const TextStyle(
                  fontSize: 12,
                  color: Color(0xFF6B7280),
                  fontWeight: FontWeight.w700,
                ),
              ),
              const Divider(height: 22),
              _DetailLine(Icons.badge_outlined, item.nik),
              _DetailLine(Icons.family_restroom_outlined, item.noKk.isEmpty ? '-' : item.noKk),
              _DetailLine(Icons.home_outlined, '${item.alamat} RT ${item.rt}/RW ${item.rw}'),
              _DetailLine(Icons.phone_outlined, item.noHp.isEmpty ? '-' : item.noHp),
              _DetailLine(
                Icons.propane_tank_outlined,
                '${item.jenisTabung} (${item.jumlahTabung}x) • Bulan ini ${item.monthlyPickups}x',
              ),
              if (item.desil.isNotEmpty)
                _DetailLine(Icons.analytics_outlined, 'Desil ${item.desil}'),
              const SizedBox(height: 14),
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
                  label: const Text('Hapus'),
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
    final total = widget.items.length;
    final waiting = _countForStatus('MENUNGGU');
    final verified = _countForStatus('TERVERIFIKASI');
    final picked = _countForStatus('SUDAH AMBIL');
    final ratio = total > 0 ? picked / total : 0.0;

    return RefreshIndicator(
      onRefresh: widget.onRefresh,
      child: CustomScrollView(
        slivers: [
          SliverToBoxAdapter(
            child: Padding(
              padding: const EdgeInsets.fromLTRB(16, 12, 16, 8),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  // 1. Gojek-style Search Pill + Circular Avatar Button
                  Row(
                    children: [
                      Expanded(
                        child: Container(
                          height: 46,
                          decoration: BoxDecoration(
                            color: Colors.white,
                            borderRadius: BorderRadius.circular(999),
                            border: Border.all(color: const Color(0xFFE5E7EB)),
                            boxShadow: [
                              BoxShadow(
                                color: Colors.black.withValues(alpha: 0.03),
                                blurRadius: 8,
                                offset: const Offset(0, 2),
                              ),
                            ],
                          ),
                          child: TextField(
                            controller: _searchController,
                            onChanged: (v) => setState(() => _searchQuery = v),
                            decoration: InputDecoration(
                              hintText: 'Cari warga, NIK, KK...',
                              hintStyle: const TextStyle(fontSize: 13, color: Color(0xFF9CA3AF)),
                              prefixIcon: const Icon(Icons.search_rounded, size: 20, color: Color(0xFF6B7280)),
                              suffixIcon: _searchQuery.isNotEmpty
                                  ? IconButton(
                                      icon: const Icon(Icons.close, size: 18),
                                      onPressed: () {
                                        _searchController.clear();
                                        setState(() => _searchQuery = '');
                                      },
                                    )
                                  : null,
                              filled: false,
                              border: InputBorder.none,
                              enabledBorder: InputBorder.none,
                              focusedBorder: InputBorder.none,
                              contentPadding: const EdgeInsets.symmetric(vertical: 12),
                            ),
                          ),
                        ),
                      ),
                      const SizedBox(width: 10),
                      InkWell(
                        onTap: widget.onGoConfig,
                        borderRadius: BorderRadius.circular(999),
                        child: Container(
                          width: 46,
                          height: 46,
                          padding: const EdgeInsets.all(7),
                          decoration: BoxDecoration(
                            color: Colors.white,
                            shape: BoxShape.circle,
                            border: Border.all(color: const Color(0xFFE5E7EB)),
                          ),
                          child: Image.asset('assets/images/logo-kdkmp.png', fit: BoxFit.contain),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 14),

                  // 2. GoPay-style Floating Wallet/Summary Card (Kopdes Merah Putih palette)
                  Container(
                    padding: const EdgeInsets.all(14),
                    decoration: BoxDecoration(
                      gradient: const LinearGradient(
                        colors: [Color(0xFFCC2331), Color(0xFF9E1622)],
                        begin: Alignment.topLeft,
                        end: Alignment.bottomRight,
                      ),
                      borderRadius: BorderRadius.circular(22),
                      boxShadow: [
                        BoxShadow(
                          color: const Color(0xFFCC2331).withValues(alpha: 0.28),
                          blurRadius: 16,
                          offset: const Offset(0, 6),
                        ),
                      ],
                    ),
                    child: Row(
                      children: [
                        // Left White Mini-Card (like GoPay Balance Card)
                        Expanded(
                          flex: 5,
                          child: Container(
                            padding: const EdgeInsets.all(12),
                            decoration: BoxDecoration(
                              color: Colors.white,
                              borderRadius: BorderRadius.circular(16),
                            ),
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Row(
                                  children: [
                                    Container(
                                      width: 8,
                                      height: 8,
                                      decoration: BoxDecoration(
                                        shape: BoxShape.circle,
                                        color: widget.village.sheetConfigured
                                            ? const Color(0xFF16A34A)
                                            : const Color(0xFFD97706),
                                      ),
                                    ),
                                    const SizedBox(width: 5),
                                    Text(
                                      widget.village.desa,
                                      style: const TextStyle(
                                        fontSize: 11,
                                        fontWeight: FontWeight.w800,
                                        color: Color(0xFF6B7280),
                                      ),
                                    ),
                                  ],
                                ),
                                const SizedBox(height: 6),
                                Text(
                                  '$picked / $total',
                                  style: const TextStyle(
                                    fontSize: 20,
                                    fontWeight: FontWeight.w900,
                                    color: Color(0xFF111827),
                                    letterSpacing: -0.4,
                                  ),
                                ),
                                const SizedBox(height: 6),
                                ClipRRect(
                                  borderRadius: BorderRadius.circular(999),
                                  child: LinearProgressIndicator(
                                    value: ratio,
                                    minHeight: 5,
                                    backgroundColor: const Color(0xFFF3F4F6),
                                    valueColor: const AlwaysStoppedAnimation(Color(0xFF16A34A)),
                                  ),
                                ),
                              ],
                            ),
                          ),
                        ),
                        const SizedBox(width: 10),

                        // Right 3 Quick Action Circular Buttons (like Gojek Bayar / TopUp / Eksplor)
                        Expanded(
                          flex: 6,
                          child: Row(
                            mainAxisAlignment: MainAxisAlignment.spaceEvenly,
                            children: [
                              _HeroQuickBtn(
                                icon: Icons.add_rounded,
                                label: 'Input',
                                onTap: widget.onGoInput,
                              ),
                              _HeroQuickBtn(
                                icon: Icons.sync_rounded,
                                label: 'Sync',
                                onTap: () => widget.onRefresh(),
                              ),
                              _HeroQuickBtn(
                                icon: Icons.tune_rounded,
                                label: 'Setup',
                                onTap: widget.onGoConfig,
                              ),
                            ],
                          ),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 16),

                  // 3. Gojek-style 4-Column Squircle Status Filter Tiles
                  Row(
                    children: [
                      Expanded(
                        child: _SquircleServiceTile(
                          icon: Icons.apps_rounded,
                          label: 'Semua',
                          count: total,
                          selected: _statusFilter == 'SEMUA',
                          tint: const Color(0xFF141416),
                          bg: const Color(0xFFF3F4F6),
                          onTap: () => setState(() => _statusFilter = 'SEMUA'),
                        ),
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: _SquircleServiceTile(
                          icon: Icons.schedule_rounded,
                          label: 'Tunggu',
                          count: waiting,
                          selected: _statusFilter == 'MENUNGGU',
                          tint: const Color(0xFFD97706),
                          bg: const Color(0xFFFFF4E5),
                          onTap: () => setState(() => _statusFilter = 'MENUNGGU'),
                        ),
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: _SquircleServiceTile(
                          icon: Icons.verified_rounded,
                          label: 'Verif',
                          count: verified,
                          selected: _statusFilter == 'TERVERIFIKASI',
                          tint: const Color(0xFF2563EB),
                          bg: const Color(0xFFEFF6FF),
                          onTap: () => setState(() => _statusFilter = 'TERVERIFIKASI'),
                        ),
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: _SquircleServiceTile(
                          icon: Icons.check_circle_rounded,
                          label: 'Ambil',
                          count: picked,
                          selected: _statusFilter == 'SUDAH AMBIL',
                          tint: const Color(0xFF16A34A),
                          bg: const Color(0xFFEAFBF0),
                          onTap: () => setState(() => _statusFilter = 'SUDAH AMBIL'),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 14),

                  // 4. Compact XP-style Village Progress Pill
                  Container(
                    padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
                    decoration: BoxDecoration(
                      color: Colors.white,
                      borderRadius: BorderRadius.circular(16),
                      border: Border.all(color: const Color(0xFFECEEF2)),
                    ),
                    child: Row(
                      children: [
                        Container(
                          padding: const EdgeInsets.all(6),
                          decoration: const BoxDecoration(
                            color: Color(0xFFFFF1F2),
                            shape: BoxShape.circle,
                          ),
                          child: const Icon(Icons.local_fire_department_rounded,
                              size: 16, color: Color(0xFFCC2331)),
                        ),
                        const SizedBox(width: 10),
                        Expanded(
                          child: Text(
                            '${(ratio * 100).round()}% selesai • $waiting menunggu',
                            style: const TextStyle(
                              fontSize: 12,
                              fontWeight: FontWeight.w800,
                              color: Color(0xFF111827),
                            ),
                          ),
                        ),
                        Icon(
                          Icons.chevron_right_rounded,
                          size: 18,
                          color: Colors.grey.shade400,
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            ),
          ),

          if (_busyAction)
            const SliverToBoxAdapter(child: LinearProgressIndicator(minHeight: 2)),

          if (widget.loading && widget.items.isEmpty)
            const SliverFillRemaining(child: Center(child: CircularProgressIndicator()))
          else if (widget.error.isNotEmpty && widget.items.isEmpty)
            SliverFillRemaining(
              child: Center(
                child: Padding(
                  padding: const EdgeInsets.all(24),
                  child: Text(widget.error, textAlign: TextAlign.center),
                ),
              ),
            )
          else if (list.isEmpty)
            const SliverFillRemaining(
              child: Center(
                child: Icon(Icons.inbox_outlined, size: 42, color: Colors.black26),
              ),
            )
          else
            SliverPadding(
              padding: const EdgeInsets.fromLTRB(16, 4, 16, 32),
              sliver: SliverList.builder(
                itemCount: list.length,
                itemBuilder: (_, idx) {
                  final item = list[idx];
                  return _VisualApplicantCard(
                    item: item,
                    busy: _busyAction,
                    onTap: () => _openDetailSheet(item),
                    onTogglePickup: () => item.statusAntrean == 'SUDAH AMBIL'
                        ? _updateStatus(item, 'MENUNGGU')
                        : _updateStatus(item, 'SUDAH AMBIL', addPickupToday: true),
                  );
                },
              ),
            ),
        ],
      ),
    );
  }
}

class _HeroQuickBtn extends StatelessWidget {
  final IconData icon;
  final String label;
  final VoidCallback onTap;

  const _HeroQuickBtn({
    required this.icon,
    required this.label,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(14),
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 4, vertical: 4),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Container(
              width: 38,
              height: 38,
              decoration: BoxDecoration(
                color: Colors.white,
                borderRadius: BorderRadius.circular(12),
              ),
              child: Icon(icon, size: 20, color: const Color(0xFFCC2331)),
            ),
            const SizedBox(height: 5),
            Text(
              label,
              style: const TextStyle(
                color: Colors.white,
                fontSize: 11,
                fontWeight: FontWeight.w800,
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _SquircleServiceTile extends StatelessWidget {
  final IconData icon;
  final String label;
  final int count;
  final bool selected;
  final Color tint;
  final Color bg;
  final VoidCallback onTap;

  const _SquircleServiceTile({
    required this.icon,
    required this.label,
    required this.count,
    required this.selected,
    required this.tint,
    required this.bg,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(18),
      child: Column(
        children: [
          Container(
            width: double.infinity,
            padding: const EdgeInsets.symmetric(vertical: 12),
            decoration: BoxDecoration(
              color: selected ? tint : bg,
              borderRadius: BorderRadius.circular(18),
              border: Border.all(
                color: selected ? tint : Colors.transparent,
                width: 1.5,
              ),
            ),
            child: Column(
              children: [
                Icon(icon, size: 22, color: selected ? Colors.white : tint),
                const SizedBox(height: 3),
                Text(
                  '$count',
                  style: TextStyle(
                    fontSize: 12,
                    fontWeight: FontWeight.w900,
                    color: selected ? Colors.white : tint,
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 5),
          Text(
            label,
            style: TextStyle(
              fontSize: 11,
              fontWeight: selected ? FontWeight.w800 : FontWeight.w600,
              color: selected ? const Color(0xFF111827) : const Color(0xFF6B7280),
            ),
          ),
        ],
      ),
    );
  }
}

class _VisualApplicantCard extends StatelessWidget {
  final ApplicantRecord item;
  final bool busy;
  final VoidCallback onTap;
  final VoidCallback onTogglePickup;

  const _VisualApplicantCard({
    required this.item,
    required this.busy,
    required this.onTap,
    required this.onTogglePickup,
  });

  @override
  Widget build(BuildContext context) {
    final isPicked = item.statusAntrean == 'SUDAH AMBIL';
    final isRejected = item.statusAntrean == 'DITOLAK';
    final isVerified = item.statusAntrean == 'TERVERIFIKASI';

    final statusColor = isPicked
        ? const Color(0xFF16A34A)
        : isRejected
            ? const Color(0xFFDC2626)
            : isVerified
                ? const Color(0xFF2563EB)
                : const Color(0xFFD97706);

    final desilNum = int.tryParse(item.desil) ?? 0;
    final desilColor = desilNum >= 1 && desilNum <= 4
        ? const Color(0xFF16A34A)
        : desilNum >= 5 && desilNum <= 6
            ? const Color(0xFFD97706)
            : desilNum >= 7
                ? const Color(0xFFDC2626)
                : const Color(0xFF9CA3AF);

    final initials = item.namaLengkap
        .trim()
        .split(RegExp(r'\s+'))
        .where((w) => w.isNotEmpty)
        .take(2)
        .map((w) => w[0])
        .join()
        .toUpperCase();

    return Container(
      margin: const EdgeInsets.only(bottom: 9),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(18),
        border: Border.all(color: const Color(0xFFECEEF2)),
      ),
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(18),
        child: IntrinsicHeight(
          child: Row(
            children: [
              Container(
                width: 5,
                decoration: BoxDecoration(
                  color: statusColor,
                  borderRadius: const BorderRadius.horizontal(left: Radius.circular(18)),
                ),
              ),
              Expanded(
                child: Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 12),
                  child: Row(
                    children: [
                      Stack(
                        clipBehavior: Clip.none,
                        children: [
                          Container(
                            width: 42,
                            height: 42,
                            alignment: Alignment.center,
                            decoration: BoxDecoration(
                              shape: BoxShape.circle,
                              color: desilColor.withValues(alpha: 0.12),
                              border: Border.all(color: desilColor, width: 2),
                            ),
                            child: Text(
                              initials.isEmpty ? '?' : initials,
                              style: TextStyle(
                                fontSize: 13,
                                fontWeight: FontWeight.w900,
                                color: desilColor == const Color(0xFF9CA3AF)
                                    ? const Color(0xFF374151)
                                    : desilColor,
                              ),
                            ),
                          ),
                          if (desilNum > 0)
                            Positioned(
                              right: -4,
                              bottom: -2,
                              child: Container(
                                padding: const EdgeInsets.symmetric(horizontal: 4, vertical: 1),
                                decoration: BoxDecoration(
                                  color: desilColor,
                                  borderRadius: BorderRadius.circular(6),
                                ),
                                child: Text(
                                  'D$desilNum',
                                  style: const TextStyle(
                                    color: Colors.white,
                                    fontSize: 8,
                                    fontWeight: FontWeight.w900,
                                  ),
                                ),
                              ),
                            ),
                        ],
                      ),
                      const SizedBox(width: 12),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          mainAxisAlignment: MainAxisAlignment.center,
                          children: [
                            Text(
                              item.namaLengkap,
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: const TextStyle(
                                fontSize: 14,
                                fontWeight: FontWeight.w800,
                                color: Color(0xFF111827),
                              ),
                            ),
                            const SizedBox(height: 2),
                            Text(
                              '${item.nik} • RT ${item.rt}/${item.rw}',
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: const TextStyle(fontSize: 11, color: Color(0xFF6B7280)),
                            ),
                          ],
                        ),
                      ),
                      if (item.monthlyPickups > 0)
                        Container(
                          margin: const EdgeInsets.only(right: 8),
                          padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 3),
                          decoration: BoxDecoration(
                            color: const Color(0xFFEFF6FF),
                            borderRadius: BorderRadius.circular(999),
                          ),
                          child: Text(
                            '×${item.monthlyPickups}',
                            style: const TextStyle(
                              fontSize: 11,
                              fontWeight: FontWeight.w900,
                              color: Color(0xFF1D4ED8),
                            ),
                          ),
                        ),
                      InkWell(
                        onTap: busy ? null : onTogglePickup,
                        borderRadius: BorderRadius.circular(999),
                        child: Container(
                          width: 38,
                          height: 38,
                          decoration: BoxDecoration(
                            shape: BoxShape.circle,
                            color: isPicked
                                ? const Color(0xFFF3F4F6)
                                : const Color(0xFF16A34A),
                          ),
                          child: Icon(
                            isPicked ? Icons.replay_rounded : Icons.check_rounded,
                            size: 20,
                            color: isPicked ? const Color(0xFF4B5563) : Colors.white,
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _DetailLine extends StatelessWidget {
  final IconData icon;
  final String value;

  const _DetailLine(this.icon, this.value);

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 9),
      child: Row(
        children: [
          Icon(icon, size: 17, color: const Color(0xFF6B7280)),
          const SizedBox(width: 10),
          Expanded(
            child: Text(
              value,
              style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w700, color: Color(0xFF111827)),
            ),
          ),
        ],
      ),
    );
  }
}
