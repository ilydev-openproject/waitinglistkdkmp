class VillageInfo {
  final String slug;
  final String desa;
  final String kopdesName;
  final String kecamatan;
  final String kabupaten;
  final String provinsi;
  final bool sheetConfigured;
  final bool driveEnabled;
  final bool maintenance;
  final bool locked;
  final bool authRequired;
  final bool aiConfigured;
  final String geminiModel;
  final String spreadsheetUrl;
  final String driveFolderUrl;
  final String ownerEmail;
  final String loginUsername;
  final bool loginConfigured;

  const VillageInfo({
    required this.slug,
    required this.desa,
    required this.kopdesName,
    required this.kecamatan,
    required this.kabupaten,
    required this.provinsi,
    required this.sheetConfigured,
    required this.driveEnabled,
    required this.maintenance,
    required this.locked,
    required this.authRequired,
    this.aiConfigured = false,
    this.geminiModel = '',
    this.spreadsheetUrl = '',
    this.driveFolderUrl = '',
    this.ownerEmail = '',
    this.loginUsername = '',
    this.loginConfigured = false,
  });

  factory VillageInfo.fromJson(Map<String, dynamic> json) {
    final defaults = (json['defaults'] as Map<String, dynamic>?) ?? const {};
    return VillageInfo(
      slug: (json['slug'] ?? '').toString(),
      desa: (json['desa'] ?? defaults['desa'] ?? '').toString(),
      kopdesName: (json['kopdes_name'] ?? json['desa'] ?? '').toString(),
      kecamatan: (defaults['kecamatan'] ?? '').toString(),
      kabupaten: (defaults['kabupaten'] ?? '').toString(),
      provinsi: (defaults['provinsi'] ?? '').toString(),
      sheetConfigured: json['sheet_configured'] == true,
      driveEnabled: json['drive_enabled'] == true,
      maintenance: json['maintenance'] == true,
      locked: json['locked'] == true,
      authRequired: json['auth_required'] == true,
      aiConfigured: json['ai_configured'] == true,
      geminiModel: (json['gemini_model'] ?? '').toString(),
      spreadsheetUrl: (json['spreadsheet_url'] ?? '').toString(),
      driveFolderUrl: (json['drive_folder_url'] ?? '').toString(),
      ownerEmail: (json['owner_email'] ?? '').toString(),
      loginUsername: (json['login_username'] ?? '').toString(),
      loginConfigured: json['login_configured'] == true,
    );
  }
}

class KkMember {
  final int noUrut;
  final String nik;
  final String namaLengkap;
  final String jenisKelamin;
  final String tempatLahir;
  final String tanggalLahir;
  final String agama;
  final String pendidikan;
  final String jenisPekerjaan;
  final String statusPerkawinan;
  final String hubunganKeluarga;
  final String kewarganegaraan;
  final String namaAyah;
  final String namaIbu;

  const KkMember({
    required this.noUrut,
    required this.nik,
    required this.namaLengkap,
    this.jenisKelamin = '',
    this.tempatLahir = '',
    this.tanggalLahir = '',
    this.agama = '',
    this.pendidikan = '',
    this.jenisPekerjaan = '',
    this.statusPerkawinan = '',
    this.hubunganKeluarga = '',
    this.kewarganegaraan = 'WNI',
    this.namaAyah = '',
    this.namaIbu = '',
  });

  factory KkMember.fromJson(Map<String, dynamic> json) {
    return KkMember(
      noUrut: int.tryParse((json['no_urut'] ?? '1').toString()) ?? 1,
      nik: (json['nik'] ?? '').toString(),
      namaLengkap: (json['nama_lengkap'] ?? '').toString(),
      jenisKelamin: (json['jenis_kelamin'] ?? '').toString(),
      tempatLahir: (json['tempat_lahir'] ?? '').toString(),
      tanggalLahir: (json['tanggal_lahir'] ?? '').toString(),
      agama: (json['agama'] ?? '').toString(),
      pendidikan: (json['pendidikan'] ?? '').toString(),
      jenisPekerjaan: (json['jenis_pekerjaan'] ?? '').toString(),
      statusPerkawinan: (json['status_perkawinan'] ?? '').toString(),
      hubunganKeluarga: (json['hubungan_keluarga'] ?? '').toString(),
      kewarganegaraan: (json['kewarganegaraan'] ?? 'WNI').toString(),
      namaAyah: (json['nama_ayah'] ?? '').toString(),
      namaIbu: (json['nama_ibu'] ?? '').toString(),
    );
  }

  Map<String, dynamic> toJson() => {
        'no_urut': noUrut,
        'nik': nik,
        'nama_lengkap': namaLengkap,
        'jenis_kelamin': jenisKelamin,
        'tempat_lahir': tempatLahir,
        'tanggal_lahir': tanggalLahir,
        'agama': agama,
        'pendidikan': pendidikan,
        'jenis_pekerjaan': jenisPekerjaan,
        'status_perkawinan': statusPerkawinan,
        'hubungan_keluarga': hubunganKeluarga,
        'kewarganegaraan': kewarganegaraan,
        'nama_ayah': namaAyah,
        'nama_ibu': namaIbu,
      };
}

class ApplicantRecord {
  final String queueCode;
  final String registeredAt;
  final String updatedAt;
  final String inputBy;
  final String statusAntrean;
  final String nik;
  final String namaLengkap;
  final String tempatLahir;
  final String tanggalLahir;
  final String jenisKelamin;
  final String golonganDarah;
  final String alamat;
  final String rt;
  final String rw;
  final String dusun;
  final String desaKelurahan;
  final String kecamatan;
  final String kabupatenKota;
  final String provinsi;
  final String agama;
  final String statusPerkawinan;
  final String pekerjaan;
  final String kewarganegaraan;
  final String berlakuHingga;
  final String noKk;
  final String namaKepalaKeluarga;
  final String hubunganPendaftarKk;
  final int jumlahAnggotaKk;
  final String noHp;
  final String kategoriPengguna;
  final String jenisTabung;
  final int jumlahTabung;
  final String linkFotoKtp;
  final String linkFotoKk;
  final String ocrSource;
  final String catatan;
  final String desil;
  final String riwayatAmbil;
  final String nfcUid;
  final List<KkMember> anggotaKeluarga;

  const ApplicantRecord({
    this.queueCode = '',
    this.registeredAt = '',
    this.updatedAt = '',
    this.inputBy = '',
    this.statusAntrean = 'MENUNGGU',
    this.nik = '',
    this.namaLengkap = '',
    this.tempatLahir = '',
    this.tanggalLahir = '',
    this.jenisKelamin = '',
    this.golonganDarah = '',
    this.alamat = '',
    this.rt = '',
    this.rw = '',
    this.dusun = '',
    this.desaKelurahan = '',
    this.kecamatan = '',
    this.kabupatenKota = '',
    this.provinsi = '',
    this.agama = '',
    this.statusPerkawinan = '',
    this.pekerjaan = '',
    this.kewarganegaraan = 'WNI',
    this.berlakuHingga = 'SEUMUR HIDUP',
    this.noKk = '',
    this.namaKepalaKeluarga = '',
    this.hubunganPendaftarKk = '',
    this.jumlahAnggotaKk = 0,
    this.noHp = '',
    this.kategoriPengguna = 'Rumah Tangga',
    this.jenisTabung = 'LPG 3 Kg (Subsidi)',
    this.jumlahTabung = 1,
    this.linkFotoKtp = '',
    this.linkFotoKk = '',
    this.ocrSource = 'flutter-mlkit',
    this.catatan = '',
    this.desil = '',
    this.riwayatAmbil = '',
    this.nfcUid = '',
    this.anggotaKeluarga = const [],
  });

  factory ApplicantRecord.fromJson(Map<String, dynamic> json) {
    final rawMembers = (json['anggota_keluarga'] as List?) ?? const [];
    return ApplicantRecord(
      queueCode: (json['queue_code'] ?? '').toString(),
      registeredAt: (json['registered_at'] ?? '').toString(),
      updatedAt: (json['updated_at'] ?? '').toString(),
      inputBy: (json['input_by'] ?? '').toString(),
      statusAntrean: (json['status_antrean'] ?? 'MENUNGGU').toString(),
      nik: (json['nik'] ?? '').toString(),
      namaLengkap: (json['nama_lengkap'] ?? '').toString(),
      tempatLahir: (json['tempat_lahir'] ?? '').toString(),
      tanggalLahir: (json['tanggal_lahir'] ?? '').toString(),
      jenisKelamin: (json['jenis_kelamin'] ?? '').toString(),
      golonganDarah: (json['golongan_darah'] ?? '').toString(),
      alamat: (json['alamat'] ?? '').toString(),
      rt: (json['rt'] ?? '').toString(),
      rw: (json['rw'] ?? '').toString(),
      dusun: (json['dusun'] ?? '').toString(),
      desaKelurahan: (json['desa_kelurahan'] ?? '').toString(),
      kecamatan: (json['kecamatan'] ?? '').toString(),
      kabupatenKota: (json['kabupaten_kota'] ?? '').toString(),
      provinsi: (json['provinsi'] ?? '').toString(),
      agama: (json['agama'] ?? '').toString(),
      statusPerkawinan: (json['status_perkawinan'] ?? '').toString(),
      pekerjaan: (json['pekerjaan'] ?? '').toString(),
      kewarganegaraan: (json['kewarganegaraan'] ?? 'WNI').toString(),
      berlakuHingga: (json['berlaku_hingga'] ?? 'SEUMUR HIDUP').toString(),
      noKk: (json['no_kk'] ?? '').toString(),
      namaKepalaKeluarga: (json['nama_kepala_keluarga'] ?? '').toString(),
      hubunganPendaftarKk: (json['hubungan_pendaftar_kk'] ?? '').toString(),
      jumlahAnggotaKk: int.tryParse((json['jumlah_anggota_kk'] ?? '0').toString()) ?? 0,
      noHp: (json['no_hp'] ?? '').toString(),
      kategoriPengguna: (json['kategori_pengguna'] ?? 'Rumah Tangga').toString(),
      jenisTabung: (json['jenis_tabung'] ?? 'LPG 3 Kg (Subsidi)').toString(),
      jumlahTabung: int.tryParse((json['jumlah_tabung'] ?? '1').toString()) ?? 1,
      linkFotoKtp: (json['link_foto_ktp'] ?? '').toString(),
      linkFotoKk: (json['link_foto_kk'] ?? '').toString(),
      ocrSource: (json['ocr_source'] ?? '').toString(),
      catatan: (json['catatan'] ?? '').toString(),
      desil: (json['desil'] ?? '').toString(),
      riwayatAmbil: (json['riwayat_ambil'] ?? '').toString(),
      nfcUid: (json['nfc_uid'] ?? '').toString().trim().toUpperCase(),
      anggotaKeluarga: rawMembers
          .whereType<Map<String, dynamic>>()
          .map(KkMember.fromJson)
          .toList(),
    );
  }

  Map<String, dynamic> toJson() => {
        if (queueCode.isNotEmpty) 'queue_code': queueCode,
        'input_by': inputBy,
        'status_antrean': statusAntrean,
        'nik': nik,
        'nama_lengkap': namaLengkap,
        'tempat_lahir': tempatLahir,
        'tanggal_lahir': tanggalLahir,
        'jenis_kelamin': jenisKelamin,
        'golongan_darah': golonganDarah,
        'alamat': alamat,
        'rt': rt,
        'rw': rw,
        'dusun': dusun,
        'desa_kelurahan': desaKelurahan,
        'kecamatan': kecamatan,
        'kabupaten_kota': kabupatenKota,
        'provinsi': provinsi,
        'agama': agama,
        'status_perkawinan': statusPerkawinan,
        'pekerjaan': pekerjaan,
        'kewarganegaraan': kewarganegaraan,
        'berlaku_hingga': berlakuHingga,
        'no_kk': noKk,
        'nama_kepala_keluarga': namaKepalaKeluarga,
        'hubungan_pendaftar_kk': hubunganPendaftarKk,
        'jumlah_anggota_kk': anggotaKeluarga.length,
        'no_hp': noHp,
        'kategori_pengguna': kategoriPengguna,
        'jenis_tabung': jenisTabung,
        'jumlah_tabung': jumlahTabung,
        'ocr_source': ocrSource,
        'catatan': catatan,
        'desil': desil,
        if (nfcUid.isNotEmpty) 'nfc_uid': nfcUid,
        'anggota_keluarga': anggotaKeluarga.map((m) => m.toJson()).toList(),
      };

  List<String> get pickupDates => riwayatAmbil
      .split(',')
      .map((s) => s.trim())
      .where((s) => RegExp(r'^\d{4}-\d{2}-\d{2}$').hasMatch(s))
      .toList();

  int get monthlyPickups {
    final now = DateTime.now();
    final prefix = '${now.year.toString().padLeft(4, '0')}-${now.month.toString().padLeft(2, '0')}';
    final dates = pickupDates;
    if (dates.isEmpty && statusAntrean == 'SUDAH AMBIL') return 1;
    return dates.where((d) => d.startsWith(prefix)).length;
  }
}

class OcrKtpResult {
  String nik = '';
  String namaLengkap = '';
  String tempatLahir = '';
  String tanggalLahir = '';
  String jenisKelamin = '';
  String golonganDarah = '';
  String alamat = '';
  String rt = '';
  String rw = '';
  String dusun = '';
  String desaKelurahan = '';
  String kecamatan = '';
  String kabupatenKota = '';
  String provinsi = '';
  String agama = '';
  String statusPerkawinan = '';
  String pekerjaan = '';
  String source = 'flutter-mlkit';

  OcrKtpResult();

  factory OcrKtpResult.fromApiJson(Map<String, dynamic> json) {
    final ktp = (json['ktp'] as Map<String, dynamic>?) ?? const {};
    final r = OcrKtpResult();
    r.nik = (ktp['nik'] ?? '').toString();
    r.namaLengkap = (ktp['nama_lengkap'] ?? '').toString();
    r.tempatLahir = (ktp['tempat_lahir'] ?? '').toString();
    r.tanggalLahir = (ktp['tanggal_lahir'] ?? '').toString();
    r.jenisKelamin = (ktp['jenis_kelamin'] ?? '').toString();
    r.golonganDarah = (ktp['golongan_darah'] ?? '').toString();
    r.alamat = (ktp['alamat'] ?? '').toString();
    r.rt = (ktp['rt'] ?? '').toString();
    r.rw = (ktp['rw'] ?? '').toString();
    r.dusun = (ktp['dusun'] ?? '').toString();
    r.desaKelurahan = (ktp['desa_kelurahan'] ?? '').toString();
    r.kecamatan = (ktp['kecamatan'] ?? '').toString();
    r.kabupatenKota = (ktp['kabupaten_kota'] ?? '').toString();
    r.provinsi = (ktp['provinsi'] ?? '').toString();
    r.agama = (ktp['agama'] ?? '').toString();
    r.statusPerkawinan = (ktp['status_perkawinan'] ?? '').toString();
    r.pekerjaan = (ktp['pekerjaan'] ?? '').toString();
    r.source = (json['source'] ?? 'gemini-ai').toString();
    return r;
  }
}

class OcrKkResult {
  String noKk = '';
  String namaKepalaKeluarga = '';
  String alamat = '';
  String rt = '';
  String rw = '';
  String desaKelurahan = '';
  String kecamatan = '';
  String kabupatenKota = '';
  String provinsi = '';
  List<KkMember> anggota = [];
  String source = 'flutter-mlkit';

  OcrKkResult();

  factory OcrKkResult.fromApiJson(Map<String, dynamic> json) {
    final kk = (json['kk'] as Map<String, dynamic>?) ?? const {};
    final members = (json['anggota_keluarga'] as List?) ?? const [];
    final r = OcrKkResult();
    r.noKk = (kk['no_kk'] ?? '').toString();
    r.namaKepalaKeluarga = (kk['nama_kepala_keluarga'] ?? '').toString();
    r.alamat = (kk['alamat'] ?? '').toString();
    r.rt = (kk['rt'] ?? '').toString();
    r.rw = (kk['rw'] ?? '').toString();
    r.desaKelurahan = (kk['desa_kelurahan'] ?? '').toString();
    r.kecamatan = (kk['kecamatan'] ?? '').toString();
    r.kabupatenKota = (kk['kabupaten_kota'] ?? '').toString();
    r.provinsi = (kk['provinsi'] ?? '').toString();
    r.anggota = members.whereType<Map<String, dynamic>>().map(KkMember.fromJson).toList();
    r.source = (json['source'] ?? 'gemini-ai').toString();
    return r;
  }
}
