import 'package:flutter/material.dart';
import '../models/kopdes_models.dart';
import '../services/api_service.dart';
import 'applicant_input_tab.dart';
import 'queue_pickup_tab.dart';
import 'village_config_tab.dart';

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
  List<ApplicantRecord> _items = [];
  bool _loading = true;
  String _error = '';

  @override
  void initState() {
    super.initState();
    _village = widget.village;
    _petugasName = widget.petugasName;
    _apiService = widget.apiService;
    _loadApplicants();
  }

  Future<void> _loadApplicants() async {
    setState(() {
      _loading = true;
      _error = '';
    });
    try {
      final list = await _apiService.fetchApplicants(_village.slug);
      if (!mounted) return;
      setState(() {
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

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        backgroundColor: Colors.white,
        foregroundColor: const Color(0xFF111827),
        titleSpacing: 0,
        bottom: const PreferredSize(
          preferredSize: Size.fromHeight(1),
          child: Divider(height: 1, thickness: 1, color: Color(0xFFECEEF2)),
        ),
        title: Row(
          children: [
            Image.asset(
              'assets/images/logo-kdkmp.png',
              width: 30,
              height: 30,
              fit: BoxFit.contain,
            ),
            const SizedBox(width: 10),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    _village.kopdesName,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(
                      fontSize: 15,
                      fontWeight: FontWeight.w800,
                      color: Color(0xFF111827),
                    ),
                  ),
                  const SizedBox(height: 1),
                  Row(
                    children: [
                      Container(
                        width: 7,
                        height: 7,
                        decoration: BoxDecoration(
                          shape: BoxShape.circle,
                          color: _village.sheetConfigured
                              ? const Color(0xFF16A34A)
                              : const Color(0xFFD97706),
                        ),
                      ),
                      const SizedBox(width: 6),
                      Flexible(
                        child: Text(
                          _petugasName.isNotEmpty
                              ? 'Petugas: $_petugasName • /${_village.slug}'
                              : '/${_village.slug} • ${_village.sheetConfigured ? 'Sheet Aktif' : 'Belum Terhubung'}',
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(fontSize: 11, color: Color(0xFF6B7280)),
                        ),
                      ),
                    ],
                  ),
                ],
              ),
            ),
          ],
        ),
        actions: [
          IconButton(
            onPressed: _loadApplicants,
            icon: const Icon(Icons.refresh_rounded, color: Color(0xFF374151)),
            tooltip: 'Muat ulang',
          ),
        ],
      ),
      body: IndexedStack(
        index: _tabIndex,
        children: [
          QueuePickupTab(
            village: _village,
            apiService: _apiService,
            items: _items,
            loading: _loading,
            error: _error,
            onRefresh: _loadApplicants,
            onGoInput: () => setState(() => _tabIndex = 1),
            onGoConfig: () => setState(() => _tabIndex = 2),
          ),
          ApplicantInputTab(
            village: _village,
            petugasName: _petugasName,
            apiService: _apiService,
            onSaved: () async {
              await _loadApplicants();
              if (mounted) setState(() => _tabIndex = 0);
            },
          ),
          VillageConfigTab(
            village: _village,
            petugasName: _petugasName,
            apiService: _apiService,
            onVillageUpdated: (updated) {
              setState(() => _village = updated);
            },
            onPetugasUpdated: (name) {
              setState(() => _petugasName = name);
            },
            onSessionUpdated: (token) {
              setState(() {
                _apiService = _apiService.copyWith(sessionToken: token);
              });
            },
          ),
        ],
      ),
      bottomNavigationBar: Container(
        decoration: const BoxDecoration(
          border: Border(top: BorderSide(color: Color(0xFFE7E7EE))),
        ),
        child: NavigationBar(
          height: 66,
          selectedIndex: _tabIndex,
          onDestinationSelected: (idx) => setState(() => _tabIndex = idx),
          destinations: const [
            NavigationDestination(
              icon: Icon(Icons.format_list_bulleted_rounded),
              selectedIcon: Icon(Icons.list_alt_rounded),
              label: 'Antrean',
            ),
            NavigationDestination(
              icon: Icon(Icons.person_add_outlined),
              selectedIcon: Icon(Icons.person_add_rounded),
              label: 'Input Warga',
            ),
            NavigationDestination(
              icon: Icon(Icons.tune_outlined),
              selectedIcon: Icon(Icons.tune_rounded),
              label: 'Konfigurasi',
            ),
          ],
        ),
      ),
    );
  }
}
