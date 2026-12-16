import 'package:flutter/material.dart';
import '../models/kopdes_models.dart';
import '../services/api_service.dart';
import 'applicant_input_tab.dart';
import 'queue_pickup_tab.dart';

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
  List<ApplicantRecord> _items = [];
  bool _loading = true;
  String _error = '';

  @override
  void initState() {
    super.initState();
    _loadApplicants();
  }

  Future<void> _loadApplicants() async {
    setState(() {
      _loading = true;
      _error = '';
    });
    try {
      final list = await widget.apiService.fetchApplicants(widget.village.slug);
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
      backgroundColor: const Color(0xFFF6F6F8),
      appBar: AppBar(
        backgroundColor: const Color(0xFF141416),
        foregroundColor: Colors.white,
        title: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              widget.village.kopdesName,
              style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w800),
            ),
            Text(
              widget.petugasName.isNotEmpty
                  ? 'Petugas: ${widget.petugasName}'
                  : '/${widget.village.slug}',
              style: const TextStyle(fontSize: 11, color: Colors.white70),
            ),
          ],
        ),
        actions: [
          IconButton(
            onPressed: _loadApplicants,
            icon: const Icon(Icons.refresh),
            tooltip: 'Muat ulang antrean',
          ),
        ],
      ),
      body: IndexedStack(
        index: _tabIndex,
        children: [
          QueuePickupTab(
            village: widget.village,
            apiService: widget.apiService,
            items: _items,
            loading: _loading,
            error: _error,
            onRefresh: _loadApplicants,
          ),
          ApplicantInputTab(
            village: widget.village,
            petugasName: widget.petugasName,
            apiService: widget.apiService,
            onSaved: () async {
              await _loadApplicants();
              if (mounted) setState(() => _tabIndex = 0);
            },
          ),
        ],
      ),
      bottomNavigationBar: NavigationBar(
        selectedIndex: _tabIndex,
        onDestinationSelected: (idx) => setState(() => _tabIndex = idx),
        destinations: const [
          NavigationDestination(
            icon: Icon(Icons.nfc),
            label: 'Antrean & NFC',
          ),
          NavigationDestination(
            icon: Icon(Icons.person_add_alt_1),
            label: 'Input Warga',
          ),
        ],
      ),
    );
  }
}
