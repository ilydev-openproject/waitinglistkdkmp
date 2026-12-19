import 'dart:convert';
import 'dart:io';
import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import '../models/kopdes_models.dart';
import '../services/api_service.dart';

class ApplicantInputTab extends StatefulWidget {
  final VillageInfo village;
  final String petugasName;
  final KopdesApiService apiService;
  final ApplicantRecord? editingRecord;
  final VoidCallback? onCancelEdit;
  final Future<void> Function() onSaved;

  const ApplicantInputTab({
    super.key,
    required this.village,
    required this.petugasName,
    required this.apiService,
    this.editingRecord,
    this.onCancelEdit,
    required this.onSaved,
  });

  @override
  State<ApplicantInputTab> createState() => _ApplicantInputTabState();
}

class _ApplicantInputTabState extends State<ApplicantInputTab> {
  final ImagePicker _picker = ImagePicker();

  final _nikCtrl = TextEditingController();
  final _namaCtrl = TextEditingController();
  final _tempatLahirCtrl = TextEditingController();
  final _tanggalLahirCtrl = TextEditingController();
  final _alamatCtrl = TextEditingController();
  final _rtCtrl = TextEditingController();
  final _rwCtrl = TextEditingController();
  final _dusunCtrl = TextEditingController();
  final _desaCtrl = TextEditingController();
  final _kecamatanCtrl = TextEditingController();
  final _kabupatenCtrl = TextEditingController();
  final _provinsiCtrl = TextEditingController();
  final _noKkCtrl = TextEditingController();
  final _kepalaKkCtrl = TextEditingController();
  final _noHpCtrl = TextEditingController();
  final _desilCtrl = TextEditingController();

  String _jenisKelamin = 'LAKI-LAKI';
  String _jenisTabung = 'LPG 3 Kg (Subsidi)';
  int _jumlahTabung = 1;
  String _ocrSource = 'ai-ocr';

  String? _ktpImagePath;
  String? _kkImagePath;
  String? _ktpBase64;
  String? _kkBase64;
  List<KkMember> _kkMembers = [];

  bool _scanningKtp = false;
  bool _scanningKk = false;
  bool _saving = false;
  bool _allowDuplicateKk = false;
  String _dupWarning = '';

  @override
  void initState() {
    super.initState();
    _applyInitialOrEditing();
  }

  @override
  void didUpdateWidget(covariant ApplicantInputTab oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.editingRecord?.queueCode != widget.editingRecord?.queueCode ||
        (oldWidget.editingRecord == null) != (widget.editingRecord == null)) {
      _applyInitialOrEditing();
    }
  }

  void _applyInitialOrEditing() {
    final rec = widget.editingRecord;
    if (rec == null) {
      _desaCtrl.text = widget.village.desa;
      _kecamatanCtrl.text = widget.village.kecamatan;
      _kabupatenCtrl.text = widget.village.kabupaten;
      _provinsiCtrl.text = widget.village.provinsi;
      return;
    }
    _nikCtrl.text = rec.nik;
    _namaCtrl.text = rec.namaLengkap;
    _tempatLahirCtrl.text = rec.tempatLahir;
    _tanggalLahirCtrl.text = rec.tanggalLahir;
    _alamatCtrl.text = rec.alamat;
    _rtCtrl.text = rec.rt;
    _rwCtrl.text = rec.rw;
    _dusunCtrl.text = rec.dusun;
    _desaCtrl.text = rec.desaKelurahan.isNotEmpty ? rec.desaKelurahan : widget.village.desa;
    _kecamatanCtrl.text = rec.kecamatan.isNotEmpty ? rec.kecamatan : widget.village.kecamatan;
    _kabupatenCtrl.text = rec.kabupatenKota.isNotEmpty ? rec.kabupatenKota : widget.village.kabupaten;
    _provinsiCtrl.text = rec.provinsi.isNotEmpty ? rec.provinsi : widget.village.provinsi;
    _noKkCtrl.text = rec.noKk;
    _kepalaKkCtrl.text = rec.namaKepalaKeluarga;
    _noHpCtrl.text = rec.noHp;
    _desilCtrl.text = rec.desil;
    _jenisKelamin = rec.jenisKelamin.isNotEmpty ? rec.jenisKelamin : 'LAKI-LAKI';
    _jenisTabung = rec.jenisTabung.isNotEmpty ? rec.jenisTabung : 'LPG 3 Kg (Subsidi)';
    _jumlahTabung = rec.jumlahTabung > 0 ? rec.jumlahTabung : 1;
    _kkMembers = rec.anggotaKeluarga;
  }

  @override
  void dispose() {
    _nikCtrl.dispose();
    _namaCtrl.dispose();
    _tempatLahirCtrl.dispose();
    _tanggalLahirCtrl.dispose();
    _alamatCtrl.dispose();
    _rtCtrl.dispose();
    _rwCtrl.dispose();
    _dusunCtrl.dispose();
    _desaCtrl.dispose();
    _kecamatanCtrl.dispose();
    _kabupatenCtrl.dispose();
    _provinsiCtrl.dispose();
    _noKkCtrl.dispose();
    _kepalaKkCtrl.dispose();
    _noHpCtrl.dispose();
    _desilCtrl.dispose();
    super.dispose();
  }

  Future<String> _fileToDataUrl(String path) async {
    final bytes = await File(path).readAsBytes();
    return 'data:image/jpeg;base64,${base64Encode(bytes)}';
  }

  Future<void> _showSourceChooser(String kind) async {
    final source = await showModalBottomSheet<ImageSource>(
      context: context,
      backgroundColor: Colors.white,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
      ),
      builder: (ctx) => Padding(
        padding: const EdgeInsets.fromLTRB(20, 14, 20, 28),
        child: Row(
          children: [
            Expanded(
              child: _SourceTile(
                icon: Icons.camera_alt_rounded,
                label: 'Kamera',
                onTap: () => Navigator.pop(ctx, ImageSource.camera),
              ),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: _SourceTile(
                icon: Icons.photo_library_rounded,
                label: 'Galeri',
                onTap: () => Navigator.pop(ctx, ImageSource.gallery),
              ),
            ),
          ],
        ),
      ),
    );
    if (source != null) {
      await _pickAndScan(kind, source);
    }
  }

  Future<void> _pickAndScan(String kind, ImageSource source) async {
    final file = await _picker.pickImage(
      source: source,
      maxWidth: kind == 'ktp' ? 1400 : 1700,
      imageQuality: 85,
    );
    if (file == null) return;

    final b64 = await _fileToDataUrl(file.path);
    if (!mounted) return;

    setState(() {
      if (kind == 'ktp') {
        _ktpImagePath = file.path;
        _ktpBase64 = b64;
      } else {
        _kkImagePath = file.path;
        _kkBase64 = b64;
      }
    });

    await _scanWithAiServer(kind);
  }

  Future<void> _scanWithAiServer(String kind) async {
    final b64 = kind == 'ktp' ? _ktpBase64 : _kkBase64;
    if (b64 == null || b64.isEmpty) return;

    setState(() {
      if (kind == 'ktp') {
        _scanningKtp = true;
      } else {
        _scanningKk = true;
      }
    });

    try {
      final res = await widget.apiService.scanWithAiServer(
        desaSlug: widget.village.slug,
        ktpBase64: kind == 'ktp' ? b64 : null,
        kkBase64: kind == 'kk' ? b64 : null,
      );
      if (!mounted) return;

      if (kind == 'ktp') {
        final ktp = OcrKtpResult.fromApiJson(res);
        setState(() {
          if (ktp.nik.isNotEmpty) _nikCtrl.text = ktp.nik;
          if (ktp.namaLengkap.isNotEmpty) _namaCtrl.text = ktp.namaLengkap;
          if (ktp.tempatLahir.isNotEmpty) _tempatLahirCtrl.text = ktp.tempatLahir;
          if (ktp.tanggalLahir.isNotEmpty) _tanggalLahirCtrl.text = ktp.tanggalLahir;
          if (ktp.jenisKelamin.isNotEmpty) _jenisKelamin = ktp.jenisKelamin;
          if (ktp.alamat.isNotEmpty) _alamatCtrl.text = ktp.alamat;
          if (ktp.rt.isNotEmpty) _rtCtrl.text = ktp.rt;
          if (ktp.rw.isNotEmpty) _rwCtrl.text = ktp.rw;
          if (ktp.dusun.isNotEmpty) _dusunCtrl.text = ktp.dusun;
          if (ktp.desaKelurahan.isNotEmpty) _desaCtrl.text = ktp.desaKelurahan;
          if (ktp.kecamatan.isNotEmpty) _kecamatanCtrl.text = ktp.kecamatan;
          if (ktp.kabupatenKota.isNotEmpty) _kabupatenCtrl.text = ktp.kabupatenKota;
          if (ktp.provinsi.isNotEmpty) _provinsiCtrl.text = ktp.provinsi;
          _ocrSource = ktp.source;
        });
      } else {
        final kk = OcrKkResult.fromApiJson(res);
        setState(() {
          if (kk.noKk.isNotEmpty) _noKkCtrl.text = kk.noKk;
          if (kk.namaKepalaKeluarga.isNotEmpty) _kepalaKkCtrl.text = kk.namaKepalaKeluarga;
          if (kk.anggota.isNotEmpty) _kkMembers = kk.anggota;
          _ocrSource = kk.source;
        });
      }
      await _checkDuplicate();
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(e.toString().replaceFirst('Exception: ', ''))),
      );
    } finally {
      if (mounted) {
        setState(() {
          if (kind == 'ktp') {
            _scanningKtp = false;
          } else {
            _scanningKk = false;
          }
        });
      }
    }
  }

  Future<void> _checkDuplicate() async {
    final nik = _nikCtrl.text.trim();
    final noKk = _noKkCtrl.text.trim();
    if (nik.length != 16 && noKk.length != 16) {
      setState(() => _dupWarning = '');
      return;
    }
    try {
      final res = await widget.apiService.checkDuplicate(
        desaSlug: widget.village.slug,
        nik: nik.length == 16 ? nik : '',
        noKk: noKk.length == 16 ? noKk : '',
      );
      if (!mounted) return;
      final nikDup = res['nik_duplicate'];
      final kkDups = (res['kk_duplicates'] as List?) ?? const [];
      if (nikDup != null) {
        setState(() {
          _dupWarning =
              'NIK terdaftar: ${nikDup['nama_lengkap']} (${nikDup['queue_code']})';
        });
      } else if (kkDups.isNotEmpty) {
        setState(() {
          _dupWarning = 'KK sama (${kkDups.length} anggota terdaftar)';
        });
      } else {
        setState(() => _dupWarning = '');
      }
    } catch (_) {
      // ignore
    }
  }

  Future<void> _submit() async {
    final nik = _nikCtrl.text.replaceAll(RegExp(r'\D+'), '');
    final nama = _namaCtrl.text.trim().toUpperCase();
    if (nik.length != 16) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('NIK wajib 16 digit.')),
      );
      return;
    }
    if (nama.isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Nama wajib diisi.')),
      );
      return;
    }

    setState(() => _saving = true);
    try {
      final record = ApplicantRecord(
        queueCode: widget.editingRecord?.queueCode ?? '',
        inputBy: widget.petugasName,
        statusAntrean: widget.editingRecord?.statusAntrean ?? 'MENUNGGU',
        nik: nik,
        namaLengkap: nama,
        tempatLahir: _tempatLahirCtrl.text.trim().toUpperCase(),
        tanggalLahir: _tanggalLahirCtrl.text.trim(),
        jenisKelamin: _jenisKelamin,
        alamat: _alamatCtrl.text.trim().toUpperCase(),
        rt: _rtCtrl.text.trim(),
        rw: _rwCtrl.text.trim(),
        dusun: _dusunCtrl.text.trim().toUpperCase(),
        desaKelurahan: _desaCtrl.text.trim().toUpperCase(),
        kecamatan: _kecamatanCtrl.text.trim().toUpperCase(),
        kabupatenKota: _kabupatenCtrl.text.trim().toUpperCase(),
        provinsi: _provinsiCtrl.text.trim().toUpperCase(),
        noKk: _noKkCtrl.text.replaceAll(RegExp(r'\D+'), ''),
        namaKepalaKeluarga: _kepalaKkCtrl.text.trim().toUpperCase(),
        noHp: _noHpCtrl.text.trim(),
        kategoriPengguna: 'Rumah Tangga',
        jenisTabung: _jenisTabung,
        jumlahTabung: _jumlahTabung,
        desil: _desilCtrl.text.trim(),
        ocrSource: _ocrSource,
        anggotaKeluarga: _kkMembers,
      );

      await widget.apiService.saveApplicant(
        desaSlug: widget.village.slug,
        applicant: record,
        ktpBase64: _ktpBase64,
        kkBase64: _kkBase64,
        allowDuplicateKk: _allowDuplicateKk,
      );

      if (!mounted) return;
      _resetForm();
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('$nama tersimpan!')),
      );
      await widget.onSaved();
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(e.toString().replaceFirst('Exception: ', ''))),
      );
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  void _resetForm() {
    _nikCtrl.clear();
    _namaCtrl.clear();
    _tempatLahirCtrl.clear();
    _tanggalLahirCtrl.clear();
    _alamatCtrl.clear();
    _rtCtrl.clear();
    _rwCtrl.clear();
    _dusunCtrl.clear();
    _noKkCtrl.clear();
    _kepalaKkCtrl.clear();
    _noHpCtrl.clear();
    _desilCtrl.clear();
    setState(() {
      _ktpImagePath = null;
      _kkImagePath = null;
      _ktpBase64 = null;
      _kkBase64 = null;
      _kkMembers = [];
      _dupWarning = '';
      _allowDuplicateKk = false;
      _jumlahTabung = 1;
    });
  }

  @override
  Widget build(BuildContext context) {
    return ListView(
      padding: const EdgeInsets.fromLTRB(16, 14, 16, 96),
      children: [
        if (widget.editingRecord != null)
          Container(
            margin: const EdgeInsets.only(bottom: 12),
            padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
            decoration: BoxDecoration(
              color: const Color(0xFFFFFBEB),
              borderRadius: BorderRadius.circular(14),
              border: Border.all(color: const Color(0xFFFCD34D)),
            ),
            child: Row(
              children: [
                Expanded(
                  child: Text(
                    'Mode Edit: ${widget.editingRecord!.namaLengkap} (${widget.editingRecord!.queueCode})',
                    style: const TextStyle(
                      fontSize: 12,
                      fontWeight: FontWeight.w700,
                      color: Color(0xFF78350F),
                    ),
                  ),
                ),
                TextButton(
                  onPressed: () {
                    _resetForm();
                    widget.onCancelEdit?.call();
                  },
                  child: const Text(
                    'Batal',
                    style: TextStyle(fontSize: 12, fontWeight: FontWeight.w800),
                  ),
                ),
              ],
            ),
          ),
        // Visual 2-Card Camera Scanner Row (Tap directly to scan)
        Row(
          children: [
            Expanded(
              child: _VisualScanDropzone(
                icon: Icons.credit_card_rounded,
                title: 'Scan e-KTP',
                imagePath: _ktpImagePath,
                scanning: _scanningKtp,
                onTap: () => _showSourceChooser('ktp'),
              ),
            ),
            const SizedBox(width: 10),
            Expanded(
              child: _VisualScanDropzone(
                icon: Icons.article_outlined,
                title: 'Scan KK',
                imagePath: _kkImagePath,
                scanning: _scanningKk,
                onTap: () => _showSourceChooser('kk'),
              ),
            ),
          ],
        ),
        const SizedBox(height: 12),

        if (_dupWarning.isNotEmpty)
          Container(
            margin: const EdgeInsets.only(bottom: 12),
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
            decoration: BoxDecoration(
              color: Colors.amber.shade50,
              borderRadius: BorderRadius.circular(14),
              border: Border.all(color: Colors.amber.shade300),
            ),
            child: Row(
              children: [
                Icon(Icons.warning_amber_rounded, color: Colors.amber.shade900, size: 18),
                const SizedBox(width: 8),
                Expanded(
                  child: Text(
                    _dupWarning,
                    style: TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: Colors.amber.shade900),
                  ),
                ),
                Switch(
                  value: _allowDuplicateKk,
                  onChanged: (v) => setState(() => _allowDuplicateKk = v),
                ),
              ],
            ),
          ),

        // Core Identity Card
        Container(
          padding: const EdgeInsets.all(16),
          decoration: BoxDecoration(
            color: Colors.white,
            borderRadius: BorderRadius.circular(22),
            border: Border.all(color: const Color(0xFFECEEF2)),
          ),
          child: Column(
            children: [
              _field(_nikCtrl, 'NIK', Icons.badge_outlined, keyboard: TextInputType.number),
              _field(_namaCtrl, 'Nama', Icons.person_outline_rounded),
              Row(
                children: [
                  Expanded(child: _field(_noKkCtrl, 'No. KK', Icons.family_restroom_outlined, keyboard: TextInputType.number)),
                  const SizedBox(width: 8),
                  Expanded(child: _field(_noHpCtrl, 'No. HP', Icons.phone_outlined, keyboard: TextInputType.phone)),
                ],
              ),
              _field(_alamatCtrl, 'Alamat', Icons.home_outlined),
              Row(
                children: [
                  Expanded(child: _field(_rtCtrl, 'RT', Icons.pin_drop_outlined, keyboard: TextInputType.number)),
                  const SizedBox(width: 8),
                  Expanded(child: _field(_rwCtrl, 'RW', Icons.pin_drop_outlined, keyboard: TextInputType.number)),
                  const SizedBox(width: 8),
                  Expanded(child: _field(_desilCtrl, 'Desil', Icons.analytics_outlined, keyboard: TextInputType.number)),
                ],
              ),
              const SizedBox(height: 6),

              // Visual Gender + Tabung Selector Row
              Row(
                children: [
                  _VisualTogglePill(
                    selected: _jenisKelamin == 'LAKI-LAKI',
                    icon: Icons.male_rounded,
                    label: 'L',
                    onTap: () => setState(() => _jenisKelamin = 'LAKI-LAKI'),
                  ),
                  const SizedBox(width: 6),
                  _VisualTogglePill(
                    selected: _jenisKelamin == 'PEREMPUAN',
                    icon: Icons.female_rounded,
                    label: 'P',
                    onTap: () => setState(() => _jenisKelamin = 'PEREMPUAN'),
                  ),
                  const Spacer(),
                  // Visual Tabung Stepper
                  Container(
                    decoration: BoxDecoration(
                      color: const Color(0xFFF3F4F6),
                      borderRadius: BorderRadius.circular(999),
                    ),
                    child: Row(
                      children: [
                        IconButton(
                          visualDensity: VisualDensity.compact,
                          onPressed: _jumlahTabung > 1 ? () => setState(() => _jumlahTabung--) : null,
                          icon: const Icon(Icons.remove_rounded, size: 18),
                        ),
                        Text(
                          '$_jumlahTabung×',
                          style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w900),
                        ),
                        IconButton(
                          visualDensity: VisualDensity.compact,
                          onPressed: _jumlahTabung < 5 ? () => setState(() => _jumlahTabung++) : null,
                          icon: const Icon(Icons.add_rounded, size: 18),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 10),
              Row(
                children: [
                  Expanded(
                    child: _VisualTogglePill(
                      selected: _jenisTabung == 'LPG 3 Kg (Subsidi)',
                      icon: Icons.propane_tank_rounded,
                      label: '3 Kg',
                      onTap: () => setState(() => _jenisTabung = 'LPG 3 Kg (Subsidi)'),
                    ),
                  ),
                  const SizedBox(width: 6),
                  Expanded(
                    child: _VisualTogglePill(
                      selected: _jenisTabung == 'Bright Gas 5.5 Kg',
                      icon: Icons.propane_tank_outlined,
                      label: '5.5 Kg',
                      onTap: () => setState(() => _jenisTabung = 'Bright Gas 5.5 Kg'),
                    ),
                  ),
                  const SizedBox(width: 6),
                  Expanded(
                    child: _VisualTogglePill(
                      selected: _jenisTabung == 'LPG 12 Kg',
                      icon: Icons.propane_tank_outlined,
                      label: '12 Kg',
                      onTap: () => setState(() => _jenisTabung = 'LPG 12 Kg'),
                    ),
                  ),
                ],
              ),
            ],
          ),
        ),
        const SizedBox(height: 14),

        SizedBox(
          width: double.infinity,
          child: ElevatedButton.icon(
            style: ElevatedButton.styleFrom(
              backgroundColor: const Color(0xFFCC2331),
              foregroundColor: Colors.white,
              padding: const EdgeInsets.symmetric(vertical: 16),
              shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(18)),
            ),
            onPressed: _saving ? null : _submit,
            icon: _saving
                ? const SizedBox(
                    width: 18,
                    height: 18,
                    child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white),
                  )
                : const Icon(Icons.check_circle_rounded),
            label: Text(
              _saving ? 'Menyimpan...' : 'Simpan Antrean',
              style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w800),
            ),
          ),
        ),
      ],
    );
  }

  Widget _field(
    TextEditingController ctrl,
    String hint,
    IconData icon, {
    TextInputType? keyboard,
  }) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 10),
      child: TextField(
        controller: ctrl,
        keyboardType: keyboard,
        decoration: InputDecoration(
          hintText: hint,
          prefixIcon: Icon(icon, size: 18),
        ),
      ),
    );
  }
}

class _VisualScanDropzone extends StatelessWidget {
  final IconData icon;
  final String title;
  final String? imagePath;
  final bool scanning;
  final VoidCallback onTap;

  const _VisualScanDropzone({
    required this.icon,
    required this.title,
    required this.imagePath,
    required this.scanning,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    final hasImg = imagePath != null;

    return InkWell(
      onTap: scanning ? null : onTap,
      borderRadius: BorderRadius.circular(20),
      child: Container(
        height: 112,
        decoration: BoxDecoration(
          color: Colors.white,
          borderRadius: BorderRadius.circular(20),
          border: Border.all(
            color: hasImg ? const Color(0xFF16A34A) : const Color(0xFFE2E4EC),
            width: hasImg ? 1.8 : 1.2,
          ),
        ),
        child: ClipRRect(
          borderRadius: BorderRadius.circular(19),
          child: Stack(
            fit: StackFit.expand,
            children: [
              if (hasImg)
                Image.file(File(imagePath!), fit: BoxFit.cover)
              else
                Column(
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    Container(
                      padding: const EdgeInsets.all(10),
                      decoration: const BoxDecoration(
                        color: Color(0xFFFFF1F2),
                        shape: BoxShape.circle,
                      ),
                      child: Icon(icon, color: const Color(0xFFCC2331), size: 22),
                    ),
                    const SizedBox(height: 6),
                    Text(
                      title,
                      style: const TextStyle(
                        fontSize: 12,
                        fontWeight: FontWeight.w800,
                        color: Color(0xFF111827),
                      ),
                    ),
                  ],
                ),
              if (hasImg && !scanning)
                Positioned(
                  right: 8,
                  top: 8,
                  child: Container(
                    padding: const EdgeInsets.all(4),
                    decoration: const BoxDecoration(
                      color: Color(0xFF16A34A),
                      shape: BoxShape.circle,
                    ),
                    child: const Icon(Icons.check, size: 14, color: Colors.white),
                  ),
                ),
              if (scanning)
                Container(
                  color: Colors.black.withValues(alpha: 0.45),
                  child: const Center(
                    child: CircularProgressIndicator(color: Colors.white, strokeWidth: 2.5),
                  ),
                ),
            ],
          ),
        ),
      ),
    );
  }
}

class _SourceTile extends StatelessWidget {
  final IconData icon;
  final String label;
  final VoidCallback onTap;

  const _SourceTile({required this.icon, required this.label, required this.onTap});

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(18),
      child: Container(
        padding: const EdgeInsets.symmetric(vertical: 18),
        decoration: BoxDecoration(
          color: const Color(0xFFF8F9FB),
          borderRadius: BorderRadius.circular(18),
          border: Border.all(color: const Color(0xFFE5E7EB)),
        ),
        child: Column(
          children: [
            Icon(icon, size: 28, color: const Color(0xFFCC2331)),
            const SizedBox(height: 6),
            Text(label, style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w800)),
          ],
        ),
      ),
    );
  }
}

class _VisualTogglePill extends StatelessWidget {
  final bool selected;
  final IconData icon;
  final String label;
  final VoidCallback onTap;

  const _VisualTogglePill({
    required this.selected,
    required this.icon,
    required this.label,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(999),
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 9),
        decoration: BoxDecoration(
          color: selected ? const Color(0xFF141416) : const Color(0xFFF3F4F6),
          borderRadius: BorderRadius.circular(999),
        ),
        child: Row(
          mainAxisAlignment: MainAxisAlignment.center,
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(icon, size: 15, color: selected ? Colors.white : const Color(0xFF4B5563)),
            const SizedBox(width: 4),
            Text(
              label,
              style: TextStyle(
                fontSize: 12,
                fontWeight: FontWeight.w800,
                color: selected ? Colors.white : const Color(0xFF374151),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
