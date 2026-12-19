import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../models/kopdes_models.dart';
import '../services/api_service.dart';
import '../services/app_updater_service.dart';
import 'applicant_input_tab.dart';
import 'queue_pickup_tab.dart';
import 'village_config_tab.dart';
import 'village_login_screen.dart';

class VillageWorkspaceScreen extends StatefulWidget {
  final VillageInfo village;
  final String petugasName;
  final KopdesApiService apiService;

  const VillageWorkspaceScreen({
    super.key,
    required this.village,
    required this.petugasName,
    required this.apiService,
  });

  @override
  State<VillageWorkspaceScreen> createState() => _VillageWorkspaceScreenState();
}

class _VillageWorkspaceScreenState extends State<VillageWorkspaceScreen> {
  int _tabIndex = 0;
  late VillageInfo _village;
  late String _petugasName;
  late KopdesApiService _apiService;
  final TextEditingController _searchController = TextEditingController();
  String _globalSearch = '';
  ApplicantRecord? _editingRecord;

  List<ApplicantRecord> _items = [];
  bool _loading = true;
  String _error = '';

  @override
  void initState() {
    super.initState();
    _village = widget.village;
    _petugasName = widget.petugasName;
    _apiService = widget.apiService;
    _loadData();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) {
        AppUpdaterService.checkAndPromptIfAvailable(context, _apiService.baseUrl);
      }
    });
  }

  @override
  void dispose() {
    _searchController.dispose();
    super.dispose();
  }

  Future<void> _loadData() async {
    setState(() {
      _loading = true;
      _error = '';
    });
    try {
      final health = await _apiService.fetchVillageHealth(_village.slug);
      List<ApplicantRecord> list = [];
      if (health.sheetConfigured) {
        list = await _apiService.fetchApplicants(_village.slug);
      }
      if (!mounted) return;
      setState(() {
        _village = health;
        _items = list;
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

  Future<void> _confirmLogout() async {
    final yes = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        backgroundColor: Colors.white,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
        title: const Text(
          'Ganti Desa / Keluar?',
          style: TextStyle(fontSize: 16, fontWeight: FontWeight.w800),
        ),
        content: Text(
          'Keluar dari ${_village.kopdesName.isNotEmpty ? _village.kopdesName : _village.desa} dan kembali ke portal login?',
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
            child: const Text('Keluar'),
          ),
        ],
      ),
    );
    if (yes != true || !mounted) return;
    Navigator.of(context).pushAndRemoveUntil(
      MaterialPageRoute(builder: (_) => const VillageLoginScreen()),
      (_) => false,
    );
  }

  @override
  Widget build(BuildContext context) {
    final title = _village.kopdesName.isNotEmpty
        ? _village.kopdesName
        : 'Kopdes Merah Putih Desa ${_village.desa}';
    final systemReady = _village.sheetConfigured;

    return Scaffold(
      backgroundColor: const Color(0xFFF5F5F7),
      body: Column(
        children: [
          // 1:1 Web Header (AppWorkspace.tsx)
          Container(
            decoration: BoxDecoration(
              color: Colors.white.withValues(alpha: 0.94),
              border: Border(
                bottom: BorderSide(
                  color: Colors.black.withValues(alpha: 0.06),
                  width: 1,
                ),
              ),
            ),
            child: SafeArea(
              bottom: false,
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  // 3px Merah Putih top bar (exact AppWorkspace.tsx h-[3px])
                  Container(
                    height: 3,
                    width: double.infinity,
                    color: const Color(0xFFCC2331),
                  ),
                  Padding(
                    padding: const EdgeInsets.fromLTRB(14, 10, 14, 10),
                    child: Column(
                      children: [
                        // Row 1: Logo | Divider | Title+Slug ... Kopdes pill + Siap/Setup pill
                        Row(
                          children: [
                            GestureDetector(
                              onTap: _confirmLogout,
                              child: Image.asset(
                                'assets/images/logo-kdkmp.png',
                                height: 36,
                                fit: BoxFit.contain,
                              ),
                            ),
                            Container(
                              width: 1,
                              height: 24,
                              margin: const EdgeInsets.symmetric(horizontal: 10),
                              color: const Color(0xFFE4E4E7),
                            ),
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(
                                    title,
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis,
                                    style: const TextStyle(
                                      fontSize: 13,
                                      fontWeight: FontWeight.w800,
                                      color: Color(0xFF141416),
                                      letterSpacing: -0.2,
                                    ),
                                  ),
                                  const SizedBox(height: 1),
                                  Row(
                                    children: [
                                      const Text(
                                        'Waiting List Gas LPG • ',
                                        style: TextStyle(
                                          fontSize: 11,
                                          fontWeight: FontWeight.w500,
                                          color: Color(0xFF71717A),
                                        ),
                                      ),
                                      Flexible(
                                        child: Text(
                                          '/${_village.slug}',
                                          maxLines: 1,
                                          overflow: TextOverflow.ellipsis,
                                          style: const TextStyle(
                                            fontFamily: 'monospace',
                                            fontSize: 11,
                                            fontWeight: FontWeight.w600,
                                            color: Color(0xFF71717A),
                                          ),
                                        ),
                                      ),
                                    ],
                                  ),
                                ],
                              ),
                            ),
                            const SizedBox(width: 6),
                            // Kopdes back/portal button (LayoutGrid icon)
                            GestureDetector(
                              onTap: _confirmLogout,
                              child: Container(
                                padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 6),
                                decoration: BoxDecoration(
                                  color: Colors.white,
                                  borderRadius: BorderRadius.circular(999),
                                  border: Border.all(
                                    color: const Color(0xFFE4E4E7),
                                  ),
                                ),
                                child: const Icon(
                                  LucideIcons.layoutGrid,
                                  size: 14,
                                  color: Color(0xFF52525B),
                                ),
                              ),
                            ),
                            const SizedBox(width: 6),
                            // Siap / Setup pill (taps to Konfigurasi)
                            GestureDetector(
                              onTap: () => setState(() => _tabIndex = 2),
                              child: Container(
                                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                                decoration: BoxDecoration(
                                  color: systemReady
                                      ? const Color(0xFFECFDF5)
                                      : const Color(0xFFFFFBEB),
                                  borderRadius: BorderRadius.circular(999),
                                  border: Border.all(
                                    color: systemReady
                                        ? const Color(0xFFA7F3D0)
                                        : const Color(0xFFFDE68A),
                                  ),
                                ),
                                child: Row(
                                  mainAxisSize: MainAxisSize.min,
                                  children: [
                                    Container(
                                      width: 6,
                                      height: 6,
                                      decoration: BoxDecoration(
                                        color: systemReady
                                            ? const Color(0xFF10B981)
                                            : const Color(0xFFF59E0B),
                                        shape: BoxShape.circle,
                                      ),
                                    ),
                                    const SizedBox(width: 5),
                                    Text(
                                      systemReady ? 'Siap' : 'Setup',
                                      style: TextStyle(
                                        fontSize: 11,
                                        fontWeight: FontWeight.w700,
                                        color: systemReady
                                            ? const Color(0xFF047857)
                                            : const Color(0xFF92400E),
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 10),
                        // Row 2: Mobile Global Search Bar (exact AppWorkspace.tsx)
                        Container(
                          height: 40,
                          padding: const EdgeInsets.symmetric(horizontal: 12),
                          decoration: BoxDecoration(
                            color: const Color(0xFFF5F5F7),
                            borderRadius: BorderRadius.circular(16),
                            border: Border.all(
                              color: const Color(0xFFE4E4E7).withValues(alpha: 0.8),
                            ),
                          ),
                          child: Row(
                            children: [
                              const Icon(
                                LucideIcons.search,
                                size: 16,
                                color: Color(0xFFA1A1AA),
                              ),
                              const SizedBox(width: 8),
                              Expanded(
                                child: TextField(
                                  controller: _searchController,
                                  onChanged: (val) {
                                    setState(() {
                                      _globalSearch = val;
                                      if (val.trim().isNotEmpty && _tabIndex != 0) {
                                        _tabIndex = 0;
                                      }
                                    });
                                  },
                                  style: const TextStyle(
                                    fontSize: 13.5,
                                    fontWeight: FontWeight.w500,
                                    color: Color(0xFF141416),
                                  ),
                                  decoration: const InputDecoration(
                                    isDense: true,
                                    border: InputBorder.none,
                                    hintText: 'Cari Nama, NIK, No. KK, Dusun...',
                                    hintStyle: TextStyle(
                                      fontSize: 13,
                                      fontWeight: FontWeight.w400,
                                      color: Color(0xFFA1A1AA),
                                    ),
                                  ),
                                ),
                              ),
                              if (_globalSearch.isNotEmpty)
                                GestureDetector(
                                  onTap: () {
                                    _searchController.clear();
                                    setState(() => _globalSearch = '');
                                  },
                                  child: Container(
                                    padding: const EdgeInsets.all(4),
                                    decoration: BoxDecoration(
                                      color: const Color(0xFFE4E4E7).withValues(alpha: 0.8),
                                      shape: BoxShape.circle,
                                    ),
                                    child: const Icon(
                                      LucideIcons.x,
                                      size: 13,
                                      color: Color(0xFF52525B),
                                    ),
                                  ),
                                ),
                            ],
                          ),
                        ),
                        const SizedBox(height: 10),
                        // Row 3: 3-Tab Segmented Switcher (exact AppWorkspace.tsx)
                        Container(
                          padding: const EdgeInsets.all(4),
                          decoration: BoxDecoration(
                            color: const Color(0xFFEFEFF2),
                            borderRadius: BorderRadius.circular(16),
                          ),
                          child: Row(
                            children: [
                              _buildTabButton(
                                index: 0,
                                label: 'Antrean',
                                icon: LucideIcons.clipboardList,
                              ),
                              const SizedBox(width: 4),
                              _buildTabButton(
                                index: 1,
                                label: 'Input Warga',
                                icon: LucideIcons.camera,
                              ),
                              const SizedBox(width: 4),
                              _buildTabButton(
                                index: 2,
                                label: 'Konfigurasi',
                                icon: LucideIcons.settings,
                              ),
                            ],
                          ),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            ),
          ),

          // Main Content Area
          Expanded(
            child: IndexedStack(
              index: _tabIndex,
              children: [
                QueuePickupTab(
                  village: _village,
                  apiService: _apiService,
                  items: _items,
                  loading: _loading,
                  error: _error,
                  globalSearch: _globalSearch,
                  onClearSearch: () {
                    _searchController.clear();
                    setState(() => _globalSearch = '');
                  },
                  onRefresh: _loadData,
                  onGoInput: () => setState(() {
                    _editingRecord = null;
                    _tabIndex = 1;
                  }),
                  onEditRecord: (record) => setState(() {
                    _editingRecord = record;
                    _tabIndex = 1;
                  }),
                  onGoConfig: () => setState(() => _tabIndex = 2),
                ),
                ApplicantInputTab(
                  village: _village,
                  petugasName: _petugasName,
                  apiService: _apiService,
                  editingRecord: _editingRecord,
                  onCancelEdit: () => setState(() => _editingRecord = null),
                  onSaved: () async {
                    setState(() => _editingRecord = null);
                    await _loadData();
                    if (mounted) setState(() => _tabIndex = 0);
                  },
                ),
                VillageConfigTab(
                  village: _village,
                  petugasName: _petugasName,
                  apiService: _apiService,
                  onVillageUpdated: (updated) {
                    setState(() => _village = updated);
                    _loadData();
                  },
                  onPetugasUpdated: (name) {
                    setState(() => _petugasName = name);
                  },
                  onSessionUpdated: (newSession) {
                    setState(() {
                      _apiService = _apiService.copyWith(sessionToken: newSession);
                    });
                    _loadData();
                  },
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildTabButton({
    required int index,
    required String label,
    required IconData icon,
  }) {
    final active = _tabIndex == index;
    return Expanded(
      child: GestureDetector(
        onTap: () => setState(() => _tabIndex = index),
        behavior: HitTestBehavior.opaque,
        child: AnimatedContainer(
          duration: const Duration(milliseconds: 160),
          padding: const EdgeInsets.symmetric(vertical: 9, horizontal: 6),
          decoration: BoxDecoration(
            color: active ? Colors.white : Colors.transparent,
            borderRadius: BorderRadius.circular(12),
            boxShadow: active
                ? [
                    BoxShadow(
                      color: Colors.black.withValues(alpha: 0.06),
                      blurRadius: 4,
                      offset: const Offset(0, 1),
                    ),
                  ]
                : null,
          ),
          child: Row(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              Icon(
                icon,
                size: 14,
                color: active ? const Color(0xFFCC2331) : const Color(0xFF71717A),
              ),
              const SizedBox(width: 5),
              Flexible(
                child: Text(
                  label,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(
                    fontSize: 12,
                    fontWeight: FontWeight.w700,
                    color: active ? const Color(0xFF141416) : const Color(0xFF71717A),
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
