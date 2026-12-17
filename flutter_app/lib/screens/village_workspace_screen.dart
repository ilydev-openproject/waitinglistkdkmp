import 'package:flutter/material.dart';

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
          'Keluar dari Desa?',
          style: TextStyle(fontSize: 16, fontWeight: FontWeight.w800),
        ),
        content: Text(
          'Anda akan keluar dari ${_village.kopdesName.isNotEmpty ? _village.kopdesName : _village.desa} dan kembali ke halaman login.',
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

    return Scaffold(
      backgroundColor: const Color(0xFFF5F5F7),
      body: Column(
        children: [
          // 1:1 Web Header (AppWorkspace.tsx)
          Container(
            decoration: const BoxDecoration(
              color: Colors.white,
              border: Border(
                bottom: BorderSide(color: Color(0xFFE4E4E7), width: 1),
              ),
            ),
            child: SafeArea(
              bottom: false,
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  // 4px Merah Putih top bar
                  Container(
                    height: 4,
                    width: double.infinity,
                    color: const Color(0xFFCC2331),
                  ),
                  Padding(
                    padding: const EdgeInsets.fromLTRB(16, 12, 16, 12),
                    child: Column(
                      children: [
                        // Row 1: Logo + Title + Status Pill + Logout
                        Row(
                          children: [
                            ClipRRect(
                              borderRadius: BorderRadius.circular(12),
                              child: Image.asset(
                                'assets/images/logo-kdkmp.png',
                                width: 40,
                                height: 40,
                                fit: BoxFit.cover,
                              ),
                            ),
                            const SizedBox(width: 10),
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(
                                    title,
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis,
                                    style: const TextStyle(
                                      fontSize: 15,
                                      fontWeight: FontWeight.w800,
                                      color: Color(0xFF141416),
                                      letterSpacing: -0.2,
                                    ),
                                  ),
                                  const SizedBox(height: 1),
                                  Text(
                                    'Waiting List Gas LPG • /${_village.slug}',
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis,
                                    style: const TextStyle(
                                      fontSize: 11,
                                      fontWeight: FontWeight.w600,
                                      color: Color(0xFF71717A),
                                    ),
                                  ),
                                ],
                              ),
                            ),
                            const SizedBox(width: 8),
                            _buildStatusPill(),
                            const SizedBox(width: 4),
                            IconButton(
                              onPressed: _confirmLogout,
                              tooltip: 'Keluar / Ganti Desa',
                              visualDensity: VisualDensity.compact,
                              style: IconButton.styleFrom(
                                foregroundColor: const Color(0xFF71717A),
                                padding: const EdgeInsets.all(6),
                              ),
                              icon: const Icon(Icons.logout_rounded, size: 19),
                            ),
                          ],
                        ),
                        const SizedBox(height: 12),
                        // Row 2: Global Search Bar (1:1 web header)
                        Container(
                          height: 40,
                          decoration: BoxDecoration(
                            color: const Color(0xFFF5F5F7),
                            borderRadius: BorderRadius.circular(12),
                            border: Border.all(color: const Color(0xFFE4E4E7)),
                          ),
                          child: Row(
                            children: [
                              const SizedBox(width: 12),
                              const Icon(
                                Icons.search_rounded,
                                size: 18,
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
                                    fontSize: 13,
                                    color: Color(0xFF141416),
                                  ),
                                  decoration: const InputDecoration(
                                    isDense: true,
                                    border: InputBorder.none,
                                    hintText: 'Cari nama warga, NIK, KK, atau kode antrean...',
                                    hintStyle: TextStyle(
                                      fontSize: 12.5,
                                      color: Color(0xFFA1A1AA),
                                    ),
                                  ),
                                ),
                              ),
                              if (_globalSearch.isNotEmpty)
                                IconButton(
                                  onPressed: () {
                                    _searchController.clear();
                                    setState(() => _globalSearch = '');
                                  },
                                  visualDensity: VisualDensity.compact,
                                  icon: const Icon(
                                    Icons.close_rounded,
                                    size: 16,
                                    color: Color(0xFF71717A),
                                  ),
                                ),
                            ],
                          ),
                        ),
                        const SizedBox(height: 12),
                        // Row 3: 3-Tab Segmented Switcher (1:1 web AppWorkspace.tsx)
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
                                icon: Icons.list_alt_rounded,
                              ),
                              _buildTabButton(
                                index: 1,
                                label: 'Input Warga',
                                icon: Icons.person_add_alt_1_rounded,
                              ),
                              _buildTabButton(
                                index: 2,
                                label: 'Konfigurasi',
                                icon: Icons.settings_rounded,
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
                  onGoInput: () => setState(() => _tabIndex = 1),
                  onGoConfig: () => setState(() => _tabIndex = 2),
                ),
                ApplicantInputTab(
                  village: _village,
                  petugasName: _petugasName,
                  apiService: _apiService,
                  onSaved: () async {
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

  Widget _buildStatusPill() {
    final bool aiAndSheet = _village.sheetConfigured && _village.aiConfigured;
    final bool sheetOnly = _village.sheetConfigured && !_village.aiConfigured;

    final Color bg = aiAndSheet
        ? const Color(0xFFECFDF5)
        : sheetOnly
            ? const Color(0xFFEFF6FF)
            : const Color(0xFFFFFBEB);
    final Color border = aiAndSheet
        ? const Color(0xFFA7F3D0)
        : sheetOnly
            ? const Color(0xFFBFDBFE)
            : const Color(0xFFFDE68A);
    final Color text = aiAndSheet
        ? const Color(0xFF047857)
        : sheetOnly
            ? const Color(0xFF1D4ED8)
            : const Color(0xFFB45309);
    final Color dot = aiAndSheet
        ? const Color(0xFF10B981)
        : sheetOnly
            ? const Color(0xFF3B82F6)
            : const Color(0xFFF59E0B);
    final String label = aiAndSheet
        ? 'AI & Sheet Aktif'
        : sheetOnly
            ? 'Sheet Aktif'
            : 'Belum Setup';

    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 5),
      decoration: BoxDecoration(
        color: bg,
        borderRadius: BorderRadius.circular(999),
        border: Border.all(color: border),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Container(
            width: 7,
            height: 7,
            decoration: BoxDecoration(color: dot, shape: BoxShape.circle),
          ),
          const SizedBox(width: 5),
          Text(
            label,
            style: TextStyle(
              fontSize: 10.5,
              fontWeight: FontWeight.w700,
              color: text,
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
                size: 16,
                color: active ? const Color(0xFFCC2331) : const Color(0xFF71717A),
              ),
              const SizedBox(width: 5),
              Flexible(
                child: Text(
                  label,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(
                    fontSize: 12.5,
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
