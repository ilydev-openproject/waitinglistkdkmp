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
    final title = _village.desa.isNotEmpty ? _village.desa : _village.slug;

    return Scaffold(
      backgroundColor: const Color(0xFFF5F5F7),
      extendBody: true,
      bottomNavigationBar: _buildModernBottomNav(),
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
                        // Row 1: Kiri Icon Logo | Tengah Nama Desa | Kanan Logout
                        Row(
                          children: [
                            Image.asset(
                              'assets/images/logo-kdkmp.png',
                              height: 36,
                              fit: BoxFit.contain,
                            ),
                            const SizedBox(width: 10),
                            Expanded(
                              child: Text(
                                title,
                                textAlign: TextAlign.center,
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: const TextStyle(
                                  fontSize: 16,
                                  fontWeight: FontWeight.w800,
                                  color: Color(0xFF141416),
                                  letterSpacing: -0.2,
                                ),
                              ),
                            ),
                            const SizedBox(width: 10),
                            GestureDetector(
                              onTap: _confirmLogout,
                              child: Container(
                                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 7),
                                decoration: BoxDecoration(
                                  color: const Color(0xFFFEF2F2),
                                  borderRadius: BorderRadius.circular(999),
                                  border: Border.all(
                                    color: const Color(0xFFFECACA),
                                  ),
                                ),
                                child: const Row(
                                  mainAxisSize: MainAxisSize.min,
                                  children: [
                                    Icon(
                                      LucideIcons.logOut,
                                      size: 14,
                                      color: Color(0xFFCC2331),
                                    ),
                                    SizedBox(width: 4),
                                    Text(
                                      'Logout',
                                      style: TextStyle(
                                        fontSize: 11,
                                        fontWeight: FontWeight.w700,
                                        color: Color(0xFFCC2331),
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 10),
                        // Row 2: Modern Mobile Pill Search Bar
                        AnimatedContainer(
                          duration: const Duration(milliseconds: 180),
                          height: 46,
                          padding: const EdgeInsets.symmetric(horizontal: 8),
                          decoration: BoxDecoration(
                            color: _globalSearch.isNotEmpty
                                ? Colors.white
                                : const Color(0xFFF5F5F7),
                            borderRadius: BorderRadius.circular(999),
                            border: Border.all(
                              color: _globalSearch.isNotEmpty
                                  ? const Color(0xFFCC2331).withValues(alpha: 0.45)
                                  : const Color(0xFFE4E4E7),
                              width: _globalSearch.isNotEmpty ? 1.4 : 1,
                            ),
                            boxShadow: _globalSearch.isNotEmpty
                                ? [
                                    BoxShadow(
                                      color: const Color(0xFFCC2331).withValues(alpha: 0.08),
                                      blurRadius: 12,
                                      offset: const Offset(0, 4),
                                    ),
                                  ]
                                : null,
                          ),
                          child: Row(
                            children: [
                              Container(
                                width: 32,
                                height: 32,
                                decoration: BoxDecoration(
                                  color: _globalSearch.isNotEmpty
                                      ? const Color(0xFFFDF2F3)
                                      : Colors.white,
                                  shape: BoxShape.circle,
                                ),
                                child: Icon(
                                  LucideIcons.search,
                                  size: 15,
                                  color: _globalSearch.isNotEmpty
                                      ? const Color(0xFFCC2331)
                                      : const Color(0xFF71717A),
                                ),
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
                                    fontWeight: FontWeight.w600,
                                    color: Color(0xFF141416),
                                  ),
                                  decoration: const InputDecoration(
                                    isDense: true,
                                    border: InputBorder.none,
                                    hintText: 'Cari Nama, NIK, No. KK, Dusun...',
                                    hintStyle: TextStyle(
                                      fontSize: 13,
                                      fontWeight: FontWeight.w500,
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
                                    padding: const EdgeInsets.symmetric(
                                      horizontal: 10,
                                      vertical: 6,
                                    ),
                                    decoration: BoxDecoration(
                                      color: const Color(0xFFF4F4F5),
                                      borderRadius: BorderRadius.circular(999),
                                    ),
                                    child: const Row(
                                      mainAxisSize: MainAxisSize.min,
                                      children: [
                                        Icon(
                                          LucideIcons.x,
                                          size: 12,
                                          color: Color(0xFF52525B),
                                        ),
                                        SizedBox(width: 3),
                                        Text(
                                          'Hapus',
                                          style: TextStyle(
                                            fontSize: 11,
                                            fontWeight: FontWeight.w700,
                                            color: Color(0xFF52525B),
                                          ),
                                        ),
                                      ],
                                    ),
                                  ),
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

  Widget _buildModernBottomNav() {
    return SafeArea(
      top: false,
      child: Container(
        margin: const EdgeInsets.fromLTRB(16, 0, 16, 12),
        padding: const EdgeInsets.all(6),
        decoration: BoxDecoration(
          color: Colors.white,
          borderRadius: BorderRadius.circular(26),
          border: Border.all(color: Colors.black.withValues(alpha: 0.06)),
          boxShadow: [
            BoxShadow(
              color: Colors.black.withValues(alpha: 0.08),
              blurRadius: 24,
              offset: const Offset(0, 8),
            ),
          ],
        ),
        child: Row(
          children: [
            _buildBottomNavItem(
              index: 0,
              label: 'Antrean',
              icon: LucideIcons.clipboardList,
            ),
            const SizedBox(width: 4),
            _buildBottomNavItem(
              index: 1,
              label: 'Input Warga',
              icon: LucideIcons.camera,
            ),
            const SizedBox(width: 4),
            _buildBottomNavItem(
              index: 2,
              label: 'Konfigurasi',
              icon: LucideIcons.settings,
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildBottomNavItem({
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
          duration: const Duration(milliseconds: 200),
          curve: Curves.easeOutCubic,
          padding: const EdgeInsets.symmetric(vertical: 10, horizontal: 8),
          decoration: BoxDecoration(
            color: active ? const Color(0xFFFDF2F3) : Colors.transparent,
            borderRadius: BorderRadius.circular(20),
          ),
          child: Row(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              Icon(
                icon,
                size: 18,
                color: active ? const Color(0xFFCC2331) : const Color(0xFF71717A),
              ),
              const SizedBox(width: 6),
              Flexible(
                child: Text(
                  label,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(
                    fontSize: 12,
                    fontWeight: active ? FontWeight.w800 : FontWeight.w600,
                    color: active ? const Color(0xFFCC2331) : const Color(0xFF71717A),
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
