import 'dart:convert';
import 'dart:io';
import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import '../models/kopdes_models.dart';
import '../services/api_service.dart';
import '../services/mlkit_ocr_service.dart';

class ApplicantInputTab extends StatefulWidget {
  final VillageInfo village;
  final String petugasName;
  final KopdesApiService apiService;
  final Future<void> Function() onSaved;

  const ApplicantInputTab({
    super.key,
    required this.village,
    required this.petugasName,
    required this.apiService,
    required this.onSaved,
  });

  @override
  State<ApplicantInputTab> createState() => _ApplicantInputTabState();
}

class _ApplicantInputTabState extends State<ApplicantInputTab> {
  final ImagePicker _picker = ImagePicker();
  final MlKitOcrService _mlKit = MlKitOcrService();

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
  final _catatanCtrl = TextEditingController();

  String _jenisKelamin = 'LAKI-LAKI';
  String _kategori = 'Rumah Tangga';
  String _jenisTabung = 'LPG 3 Kg (Subsidi)';
  final int _jumlahTabung = 1;
  String _ocrSource = 'flutter-mlkit';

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
    _desaCtrl.text = widget.village.desa;
    _kecamatanCtrl.text = widget.village.kecamatan;
    _kabupatenCtrl.text = widget.village.kabupaten;
    _provinsiCtrl.text = widget.village.provinsi;
  }

  @override
  void dispose() {
    _mlKit.dispose();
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
    _catatanCtrl.dispose();
    super.dispose();
  }

  Future<String> _fileToDataUrl(String path) async {
    final bytes = await File(path).readAsBytes();
    return 'data:image/jpeg;base64,${base64Encode(bytes)}';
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
        _scanningKtp = true;
      } else {
        _kkImagePath = file.path;
        _kkBase64 = b64;
        _scanningKk = true;
      }
    });

    try {
      if (kind == 'ktp') {
        final ktp = await _mlKit.scanKtp(file.path);
        if (!mounted) return;
        setState(() {
          if (ktp.nik.isNotEmpty) _nikCtrl.text = ktp.nik;
          if (ktp.namaLengkap.isNotEmpty) _namaCtrl.text = ktp.namaLengkap;
          if (ktp.tempatLahir.isNotEmpty) _tempatLahirCtrl.text = ktp.tempatLahir;
          if (ktp.tanggalLahir.isNotEmpty) _tanggalLahirCtrl.text = ktp.tanggalLahir;
          if (ktp.jenisKelamin.isNotEmpty) _jenisKelamin = ktp.jenisKelamin;
          if (ktp.alamat.isNotEmpty) _alamatCtrl.text = ktp.alamat;
          if (ktp.rt.isNotEmpty) _rtCtrl.text = ktp.rt;
          if (ktp.rw.isNotEmpty) _rwCtrl.text = ktp.rw;
          if (ktp.desaKelurahan.isNotEmpty) _desaCtrl.text = ktp.desaKelurahan;
          if (ktp.kecamatan.isNotEmpty) _kecamatanCtrl.text = ktp.kecamatan;
          if (ktp.kabupatenKota.isNotEmpty) _kabupatenCtrl.text = ktp.kabupatenKota;
          if (ktp.provinsi.isNotEmpty) _provinsiCtrl.text = ktp.provinsi;
          _ocrSource = 'flutter-mlkit';
        });
        await _checkDuplicate();
      } else {
        final kk = await _mlKit.scanKk(file.path);
        if (!mounted) return;
        setState(() {
          if (kk.noKk.isNotEmpty) _noKkCtrl.text = kk.noKk;
          if (kk.namaKepalaKeluarga.isNotEmpty) _kepalaKkCtrl.text = kk.namaKepalaKeluarga;
          if (kk.alamat.isNotEmpty && _alamatCtrl.text.isEmpty) _alamatCtrl.text = kk.alamat;
          if (kk.anggota.isNotEmpty) _kkMembers = kk.anggota;
        });
        await _checkDuplicate();
      }
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('ML Kit OCR gagal: $e')),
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
              'NIK sudah terdaftar atas nama ${nikDup['nama_lengkap']} (${nikDup['queue_code']}).';
        });
      } else if (kkDups.isNotEmpty) {
        setState(() {
          _dupWarning =
              'No. KK sudah terdaftar (${kkDups.length} anggota). Centang izinkan jika tetap ingin menyimpan.';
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
        const SnackBar(content: Text('NIK wajib tepat 16 digit angka.')),
      );
      return;
    }
    if (nama.isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Nama lengkap wajib diisi.')),
      );
      return;
    }

    setState(() => _saving = true);
    try {
      final record = ApplicantRecord(
        inputBy: widget.petugasName,
        statusAntrean: 'MENUNGGU',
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
        kategoriPengguna: _kategori,
        jenisTabung: _jenisTabung,
        jumlahTabung: _jumlahTabung,
        desil: _desilCtrl.text.trim(),
        catatan: _catatanCtrl.text.trim(),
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
        SnackBar(content: Text('$nama berhasil disimpan ke antrean!')),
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
    _catatanCtrl.clear();
    setState(() {
      _ktpImagePath = null;
      _kkImagePath = null;
      _ktpBase64 = null;
      _kkBase64 = null;
      _kkMembers = [];
      _dupWarning = '';
      _allowDuplicateKk = false;
    });
  }

  @override
  Widget build(BuildContext context) {
    return ListView(
      padding: const EdgeInsets.fromLTRB(16, 16, 16, 36),
      children: [
        _PhotoCard(
          step: '1',
          title: 'Foto e-KTP (ML Kit OCR Offline)',
          imagePath: _ktpImagePath,
          scanning: _scanningKtp,
          onCamera: () => _pickAndScan('ktp', ImageSource.camera),
          onGallery: () => _pickAndScan('ktp', ImageSource.gallery),
          onAiBoost: _ktpBase64 != null ? () => _scanWithAiServer('ktp') : null,
        ),
        const SizedBox(height: 12),

        if (_dupWarning.isNotEmpty)
          Container(
            margin: const EdgeInsets.only(bottom: 12),
            padding: const EdgeInsets.all(12),
            decoration: BoxDecoration(
              color: Colors.amber.shade50,
              borderRadius: BorderRadius.circular(16),
              border: Border.all(color: Colors.amber.shade300),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  _dupWarning,
                  style: TextStyle(
                    color: Colors.amber.shade900,
                    fontSize: 12,
                    fontWeight: FontWeight.w700,
                  ),
                ),
                CheckboxListTile(
                  contentPadding: EdgeInsets.zero,
                  dense: true,
                  value: _allowDuplicateKk,
                  onChanged: (v) => setState(() => _allowDuplicateKk = v ?? false),
                  title: const Text('Izinkan simpan walau KK sama', style: TextStyle(fontSize: 12)),
                ),
              ],
            ),
          ),

        // Identitas Warga Card
        Container(
          padding: const EdgeInsets.all(16),
          decoration: BoxDecoration(
            color: Colors.white,
            borderRadius: BorderRadius.circular(20),
            border: Border.all(color: const Color(0xFFE7E7EE)),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const _StepHeader(step: '2', title: 'Identitas Warga'),
              const SizedBox(height: 12),
              _field(_nikCtrl, 'NIK (16 Digit)', keyboard: TextInputType.number),
              _field(_namaCtrl, 'Nama Lengkap'),
              Row(
                children: [
                  Expanded(child: _field(_tempatLahirCtrl, 'Tempat Lahir')),
                  const SizedBox(width: 8),
                  Expanded(child: _field(_tanggalLahirCtrl, 'Tgl Lahir (YYYY-MM-DD)')),
                ],
              ),
              DropdownButtonFormField<String>(
                value: _jenisKelamin,
                decoration: const InputDecoration(labelText: 'Jenis Kelamin'),
                items: const [
                  DropdownMenuItem(value: 'LAKI-LAKI', child: Text('LAKI-LAKI')),
                  DropdownMenuItem(value: 'PEREMPUAN', child: Text('PEREMPUAN')),
                ],
                onChanged: (v) => setState(() => _jenisKelamin = v ?? 'LAKI-LAKI'),
              ),
              const SizedBox(height: 10),
              _field(_alamatCtrl, 'Alamat'),
              Row(
                children: [
                  Expanded(child: _field(_rtCtrl, 'RT', keyboard: TextInputType.number)),
                  const SizedBox(width: 8),
                  Expanded(child: _field(_rwCtrl, 'RW', keyboard: TextInputType.number)),
                  const SizedBox(width: 8),
                  Expanded(flex: 2, child: _field(_dusunCtrl, 'Dusun')),
                ],
              ),
              Row(
                children: [
                  Expanded(child: _field(_desaCtrl, 'Desa/Kelurahan')),
                  const SizedBox(width: 8),
                  Expanded(child: _field(_kecamatanCtrl, 'Kecamatan')),
                ],
              ),
            ],
          ),
        ),
        const SizedBox(height: 12),

        // KK + LPG Card
        _PhotoCard(
          step: '3',
          title: 'Foto Kartu Keluarga (Opsional)',
          imagePath: _kkImagePath,
          scanning: _scanningKk,
          onCamera: () => _pickAndScan('kk', ImageSource.camera),
          onGallery: () => _pickAndScan('kk', ImageSource.gallery),
          onAiBoost: _kkBase64 != null ? () => _scanWithAiServer('kk') : null,
        ),
        const SizedBox(height: 12),

        Container(
          padding: const EdgeInsets.all(16),
          decoration: BoxDecoration(
            color: Colors.white,
            borderRadius: BorderRadius.circular(20),
            border: Border.all(color: const Color(0xFFE7E7EE)),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const _StepHeader(step: '4', title: 'Data KK, Desil & Tabung LPG'),
              const SizedBox(height: 12),
              _field(_noKkCtrl, 'No. KK (16 Digit)', keyboard: TextInputType.number),
              _field(_kepalaKkCtrl, 'Nama Kepala Keluarga'),
              if (_kkMembers.isNotEmpty)
                Padding(
                  padding: const EdgeInsets.only(bottom: 10),
                  child: Text(
                    'Terdeteksi ${_kkMembers.length} anggota KK',
                    style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: Colors.green),
                  ),
                ),
              Row(
                children: [
                  Expanded(child: _field(_noHpCtrl, 'No. HP / WA', keyboard: TextInputType.phone)),
                  const SizedBox(width: 8),
                  Expanded(child: _field(_desilCtrl, 'Desil (1-10)', keyboard: TextInputType.number)),
                ],
              ),
              Row(
                children: [
                  Expanded(
                    child: DropdownButtonFormField<String>(
                      value: _kategori,
                      decoration: const InputDecoration(labelText: 'Kategori'),
                      items: const [
                        DropdownMenuItem(value: 'Rumah Tangga', child: Text('Rumah Tangga')),
                        DropdownMenuItem(value: 'Usaha Mikro', child: Text('Usaha Mikro')),
                        DropdownMenuItem(value: 'Pengecer/Lainnya', child: Text('Pengecer/Lainnya')),
                      ],
                      onChanged: (v) => setState(() => _kategori = v ?? 'Rumah Tangga'),
                    ),
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: DropdownButtonFormField<String>(
                      value: _jenisTabung,
                      decoration: const InputDecoration(labelText: 'Jenis Tabung'),
                      items: const [
                        DropdownMenuItem(value: 'LPG 3 Kg (Subsidi)', child: Text('LPG 3 Kg')),
                        DropdownMenuItem(value: 'Bright Gas 5.5 Kg', child: Text('Bright Gas 5.5')),
                        DropdownMenuItem(value: 'LPG 12 Kg', child: Text('LPG 12 Kg')),
                      ],
                      onChanged: (v) => setState(() => _jenisTabung = v ?? 'LPG 3 Kg (Subsidi)'),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 10),
              _field(_catatanCtrl, 'Catatan (Opsional)'),
            ],
          ),
        ),
        const SizedBox(height: 16),

        SizedBox(
          width: double.infinity,
          child: ElevatedButton.icon(
            style: ElevatedButton.styleFrom(
              backgroundColor: const Color(0xFFCC2331),
              foregroundColor: Colors.white,
              padding: const EdgeInsets.symmetric(vertical: 16),
            ),
            onPressed: _saving ? null : _submit,
            icon: _saving
                ? const SizedBox(
                    width: 18,
                    height: 18,
                    child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white),
                  )
                : const Icon(Icons.save_rounded),
            label: Text(
              _saving ? 'Menyimpan...' : 'Simpan ke Waiting List',
              style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w800),
            ),
          ),
        ),
      ],
    );
  }

  Widget _field(TextEditingController ctrl, String label, {TextInputType? keyboard}) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 10),
      child: TextField(
        controller: ctrl,
        keyboardType: keyboard,
        decoration: InputDecoration(labelText: label),
      ),
    );
  }
}

class _StepHeader extends StatelessWidget {
  final String step;
  final String title;

  const _StepHeader({required this.step, required this.title});

  @override
  Widget build(BuildContext context) {
    return Row(
      children: [
        Container(
          width: 24,
          height: 24,
          alignment: Alignment.center,
          decoration: BoxDecoration(
            color: const Color(0xFFCC2331),
            borderRadius: BorderRadius.circular(8),
          ),
          child: Text(
            step,
            style: const TextStyle(color: Colors.white, fontSize: 12, fontWeight: FontWeight.w900),
          ),
        ),
        const SizedBox(width: 8),
        Text(
          title,
          style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w800, color: Color(0xFF141416)),
        ),
      ],
    );
  }
}

class _PhotoCard extends StatelessWidget {
  final String step;
  final String title;
  final String? imagePath;
  final bool scanning;
  final VoidCallback onCamera;
  final VoidCallback onGallery;
  final VoidCallback? onAiBoost;

  const _PhotoCard({
    required this.step,
    required this.title,
    required this.imagePath,
    required this.scanning,
    required this.onCamera,
    required this.onGallery,
    this.onAiBoost,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(20),
        border: Border.all(color: const Color(0xFFE7E7EE)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          _StepHeader(step: step, title: title),
          if (imagePath != null) ...[
            const SizedBox(height: 10),
            ClipRRect(
              borderRadius: BorderRadius.circular(14),
              child: Image.file(
                File(imagePath!),
                height: 150,
                width: double.infinity,
                fit: BoxFit.cover,
              ),
            ),
          ],
          if (scanning)
            const Padding(
              padding: EdgeInsets.only(top: 10),
              child: LinearProgressIndicator(minHeight: 3),
            ),
          const SizedBox(height: 12),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              ElevatedButton.icon(
                style: ElevatedButton.styleFrom(
                  backgroundColor: const Color(0xFF141416),
                  foregroundColor: Colors.white,
                ),
                onPressed: scanning ? null : onCamera,
                icon: const Icon(Icons.camera_alt_rounded, size: 16),
                label: const Text('Kamera', style: TextStyle(fontSize: 12)),
              ),
              OutlinedButton.icon(
                onPressed: scanning ? null : onGallery,
                icon: const Icon(Icons.photo_library_rounded, size: 16),
                label: const Text('Galeri', style: TextStyle(fontSize: 12)),
              ),
              if (onAiBoost != null)
                OutlinedButton.icon(
                  onPressed: scanning ? null : onAiBoost,
                  icon: const Icon(Icons.auto_awesome_rounded, size: 16, color: Color(0xFFCC2331)),
                  label: const Text('AI Server', style: TextStyle(fontSize: 12)),
                ),
            ],
          ),
        ],
      ),
    );
  }
}
