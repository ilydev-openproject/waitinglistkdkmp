import 'dart:convert';
import 'package:http/http.dart' as http;
import '../models/kopdes_models.dart';

class KopdesApiService {
  static const String defaultBaseUrl = 'https://waitinglistkdkmp-eight.vercel.app';
  final String baseUrl;
  final String sessionToken;

  const KopdesApiService({
    this.baseUrl = defaultBaseUrl,
    this.sessionToken = '',
  });

  KopdesApiService copyWith({String? baseUrl, String? sessionToken}) {
    return KopdesApiService(
      baseUrl: baseUrl ?? this.baseUrl,
      sessionToken: sessionToken ?? this.sessionToken,
    );
  }

  Map<String, String> _headers({bool json = false}) {
    return {
      if (json) 'Content-Type': 'application/json',
      if (sessionToken.isNotEmpty) 'x-kdkmp-session': sessionToken,
    };
  }

  Uri _uri(String path, [Map<String, String>? query]) {
    final cleanBase = baseUrl.endsWith('/') ? baseUrl.substring(0, baseUrl.length - 1) : baseUrl;
    return Uri.parse('$cleanBase$path').replace(queryParameters: query);
  }

  Future<({String token, String username, VillageInfo village})> loginVillage({
    String? desaSlug,
    required String username,
    required String password,
  }) async {
    final res = await http
        .post(
          _uri('/api/auth/village-login'),
          headers: _headers(json: true),
          body: jsonEncode({
            if (desaSlug != null && desaSlug.isNotEmpty) 'desa': desaSlug,
            'username': username.trim(),
            'password': password.trim(),
          }),
        )
        .timeout(const Duration(seconds: 20));
    final body = jsonDecode(res.body) as Map<String, dynamic>;
    if (res.statusCode < 200 || res.statusCode >= 300 || body['ok'] != true) {
      throw Exception(body['error'] ?? 'Username atau password salah.');
    }
    return (
      token: (body['token'] ?? '').toString(),
      username: (body['username'] ?? username).toString(),
      village: VillageInfo.fromJson(body['village'] as Map<String, dynamic>),
    );
  }

  Future<List<VillageInfo>> fetchVillages() async {
    final res = await http
        .get(_uri('/api/villages'), headers: _headers())
        .timeout(const Duration(seconds: 20));
    final body = jsonDecode(res.body) as Map<String, dynamic>;
    if (res.statusCode != 200 || body['ok'] != true) {
      throw Exception(body['error'] ?? 'Gagal memuat daftar desa.');
    }
    final list = (body['villages'] as List?) ?? const [];
    return list
        .whereType<Map<String, dynamic>>()
        .map(VillageInfo.fromJson)
        .toList();
  }

  Future<List<ApplicantRecord>> fetchApplicants(String desaSlug) async {
    final res = await http
        .get(_uri('/api/applicants', {'desa': desaSlug}), headers: _headers())
        .timeout(const Duration(seconds: 30));
    final body = jsonDecode(res.body) as Map<String, dynamic>;
    if (res.statusCode != 200 || body['ok'] != true) {
      throw Exception(body['error'] ?? 'Gagal memuat data antrean.');
    }
    final items = (body['items'] as List?) ?? const [];
    return items
        .whereType<Map<String, dynamic>>()
        .map(ApplicantRecord.fromJson)
        .toList();
  }

  Future<Map<String, dynamic>> checkDuplicate({
    required String desaSlug,
    String nik = '',
    String noKk = '',
  }) async {
    final res = await http
        .get(
          _uri('/api/applicants', {
            'desa': desaSlug,
            'mode': 'check_duplicate',
            'nik': nik,
            'no_kk': noKk,
          }),
          headers: _headers(),
        )
        .timeout(const Duration(seconds: 15));
    return jsonDecode(res.body) as Map<String, dynamic>;
  }

  Future<Map<String, dynamic>> saveApplicant({
    required String desaSlug,
    required ApplicantRecord applicant,
    String? ktpBase64,
    String? kkBase64,
    bool allowDuplicateKk = false,
  }) async {
    final res = await http
        .post(
          _uri('/api/applicants'),
          headers: _headers(json: true),
          body: jsonEncode({
            'desa': desaSlug,
            'applicant': applicant.toJson(),
            if (ktpBase64 != null && ktpBase64.isNotEmpty) 'ktp_base64': ktpBase64,
            if (kkBase64 != null && kkBase64.isNotEmpty) 'kk_base64': kkBase64,
            'allow_duplicate_kk': allowDuplicateKk,
          }),
        )
        .timeout(const Duration(seconds: 45));
    final body = jsonDecode(res.body) as Map<String, dynamic>;
    if (res.statusCode < 200 || res.statusCode >= 300 || body['ok'] != true) {
      throw Exception(body['error'] ?? 'Gagal menyimpan data warga.');
    }
    return body;
  }

  Future<Map<String, dynamic>> updateApplicant({
    required String desaSlug,
    required String queueCode,
    String? statusAntrean,
    String? desil,
    String? riwayatAmbil,
    bool addPickupToday = false,
    String? nfcUid,
  }) async {
    final encodedCode = Uri.encodeComponent(queueCode);
    final res = await http
        .patch(
          _uri('/api/applicants/$encodedCode'),
          headers: _headers(json: true),
          body: jsonEncode({
            'desa': desaSlug,
            if (statusAntrean != null) 'status_antrean': statusAntrean,
            if (desil != null) 'desil': desil,
            if (riwayatAmbil != null) 'riwayat_ambil': riwayatAmbil,
            if (addPickupToday) 'add_pickup_today': true,
            if (nfcUid != null) 'nfc_uid': nfcUid,
          }),
        )
        .timeout(const Duration(seconds: 25));
    final body = jsonDecode(res.body) as Map<String, dynamic>;
    if (res.statusCode < 200 || res.statusCode >= 300 || body['ok'] != true) {
      throw Exception(body['error'] ?? 'Gagal memperbarui data antrean.');
    }
    return body;
  }

  Future<void> deleteApplicant({
    required String desaSlug,
    required String queueCode,
  }) async {
    final encodedCode = Uri.encodeComponent(queueCode);
    final res = await http
        .delete(_uri('/api/applicants/$encodedCode', {'desa': desaSlug}), headers: _headers())
        .timeout(const Duration(seconds: 20));
    final body = jsonDecode(res.body) as Map<String, dynamic>;
    if (res.statusCode < 200 || res.statusCode >= 300 || body['ok'] != true) {
      throw Exception(body['error'] ?? 'Gagal menghapus antrean.');
    }
  }

  Future<VillageInfo> fetchVillageHealth(String desaSlug) async {
    final res = await http
        .get(_uri('/api/health', {'desa': desaSlug}), headers: _headers())
        .timeout(const Duration(seconds: 20));
    final body = jsonDecode(res.body) as Map<String, dynamic>;
    if (res.statusCode != 200 || body['ok'] != true) {
      throw Exception(body['error'] ?? 'Gagal memuat konfigurasi desa.');
    }
    return VillageInfo.fromJson(body);
  }

  Future<VillageInfo?> updateVillageConfig({
    required String desaSlug,
    String? kopdesName,
    String? kecamatan,
    String? kabupaten,
    String? provinsi,
    bool? locked,
    bool? authRequired,
    String? allowedEmails,
    String? geminiModel,
    String? geminiApiKey,
    String? gasWebappUrl,
    String? gasSecretToken,
    String? loginUsername,
    String? loginPassword,
  }) async {
    final res = await http
        .patch(
          _uri('/api/villages/$desaSlug'),
          headers: _headers(json: true),
          body: jsonEncode({
            if (kopdesName != null) 'kopdes_name': kopdesName,
            if (kecamatan != null) 'kecamatan': kecamatan,
            if (kabupaten != null) 'kabupaten': kabupaten,
            if (provinsi != null) 'provinsi': provinsi,
            if (locked != null) 'locked': locked,
            if (authRequired != null) 'auth_required': authRequired,
            if (allowedEmails != null) 'allowed_emails': allowedEmails,
            if (geminiModel != null) 'gemini_model': geminiModel,
            if (geminiApiKey != null && geminiApiKey.trim().isNotEmpty)
              'gemini_api_key': geminiApiKey.trim(),
            if (gasWebappUrl != null) 'gas_webapp_url': gasWebappUrl,
            if (gasSecretToken != null) 'gas_secret_token': gasSecretToken,
            if (loginUsername != null) 'login_username': loginUsername.trim(),
            if (loginPassword != null && loginPassword.trim().isNotEmpty)
              'login_password': loginPassword.trim(),
          }),
        )
        .timeout(const Duration(seconds: 20));
    final body = jsonDecode(res.body) as Map<String, dynamic>;
    if (res.statusCode < 200 || res.statusCode >= 300 || body['ok'] != true) {
      throw Exception(body['error'] ?? 'Gagal menyimpan konfigurasi desa.');
    }
    final health = body['health'];
    return health is Map<String, dynamic> ? VillageInfo.fromJson(health) : null;
  }

  Future<Map<String, dynamic>> provisionVillage(String desaSlug) async {
    final res = await http
        .post(_uri('/api/villages/$desaSlug/provision'), headers: _headers())
        .timeout(const Duration(seconds: 40));
    final body = jsonDecode(res.body) as Map<String, dynamic>;
    if (res.statusCode < 200 || res.statusCode >= 300 || body['ok'] != true) {
      throw Exception(body['error'] ?? 'Gagal membuat Spreadsheet & Folder Drive otomatis.');
    }
    return body;
  }

  Future<Map<String, dynamic>> scanWithAiServer({
    required String desaSlug,
    String? ktpBase64,
    String? kkBase64,
  }) async {
    final res = await http
        .post(
          _uri('/api/ocr'),
          headers: _headers(json: true),
          body: jsonEncode({
            'desa': desaSlug,
            if (ktpBase64 != null && ktpBase64.isNotEmpty) 'ktp_image': ktpBase64,
            if (kkBase64 != null && kkBase64.isNotEmpty) 'kk_image': kkBase64,
          }),
        )
        .timeout(const Duration(seconds: 40));
    final body = jsonDecode(res.body) as Map<String, dynamic>;
    if (res.statusCode < 200 || res.statusCode >= 300 || body['ok'] != true) {
      throw Exception(body['error'] ?? 'AI OCR server gagal membaca dokumen.');
    }
    return body;
  }
}
