import 'package:google_mlkit_text_recognition/google_mlkit_text_recognition.dart';
import '../models/kopdes_models.dart';

class MlKitOcrService {
  final TextRecognizer _recognizer = TextRecognizer(script: TextRecognitionScript.latin);

  Future<void> dispose() async {
    await _recognizer.close();
  }

  Future<OcrKtpResult> scanKtp(String imagePath) async {
    final input = InputImage.fromFilePath(imagePath);
    final recognized = await _recognizer.processImage(input);
    return parseKtpText(recognized.text);
  }

  Future<OcrKkResult> scanKk(String imagePath) async {
    final input = InputImage.fromFilePath(imagePath);
    final recognized = await _recognizer.processImage(input);
    return parseKkText(recognized.text);
  }

  static String _fixDigits(String raw) {
    return raw
        .replaceAll(RegExp(r'[OoQDU]'), '0')
        .replaceAll(RegExp(r'[Il|!i]'), '1')
        .replaceAll(RegExp(r'[Zz]'), '2')
        .replaceAll(RegExp(r'[Ee]'), '3')
        .replaceAll(RegExp(r'[Aa]'), '4')
        .replaceAll(RegExp(r'[Ss$]'), '5')
        .replaceAll(RegExp(r'[Ggb]'), '6')
        .replaceAll(RegExp(r'[Tt]'), '7')
        .replaceAll('B', '8')
        .replaceAll(RegExp(r'\D+'), '');
  }

  static bool isValidNik(String nik) {
    if (!RegExp(r'^\d{16}$').hasMatch(nik)) return false;
    if (nik.endsWith('0000')) return false;
    final prov = int.tryParse(nik.substring(0, 2)) ?? 0;
    if (prov < 11 || prov > 94) return false;
    var dd = int.tryParse(nik.substring(6, 8)) ?? 0;
    final mm = int.tryParse(nik.substring(8, 10)) ?? 0;
    if (dd > 40) dd -= 40;
    return dd >= 1 && dd <= 31 && mm >= 1 && mm <= 12;
  }

  static List<String> _extract16Digits(String text) {
    final results = <String>[];
    final lines = text.split(RegExp(r'\r?\n'));
    for (final line in lines) {
      final clean = line.replaceFirst(
        RegExp(r'^\s*(?:N[I1L]K|MK|NO\.?)\s*[:.;=\-]?\s*', caseSensitive: false),
        '',
      );
      final matches = RegExp(r'\d[\d\s.\-]{12,26}\d').allMatches(clean);
      for (final m in matches) {
        final d = (m.group(0) ?? '').replaceAll(RegExp(r'\D+'), '');
        if (d.length == 16 && !results.contains(d)) {
          results.add(d);
        }
      }
      if (RegExp(r'N[I1L]K|NO\.?', caseSensitive: false).hasMatch(line)) {
        final d = _fixDigits(clean);
        if (d.length == 16 && !results.contains(d)) {
          results.add(d);
        }
      }
    }
    results.sort((a, b) => (isValidNik(b) ? 1 : 0) - (isValidNik(a) ? 1 : 0));
    return results;
  }

  static String _cleanVal(String raw) {
    return raw
        .replaceFirst(RegExp(r'^[:.;=\-|\s]+'), '')
        .replaceAll(RegExp(r'[|_=~]+'), ' ')
        .replaceAll(RegExp(r'\s+'), ' ')
        .trim()
        .toUpperCase();
  }

  static String _extractField(List<String> lines, RegExp regex) {
    for (var i = 0; i < lines.length; i++) {
      final m = regex.firstMatch(lines[i]);
      if (m != null && (m.groupCount >= 1) && (m.group(1)?.trim().isNotEmpty ?? false)) {
        final val = _cleanVal(m.group(1)!);
        if (val.isNotEmpty) return val;
      }
    }
    return '';
  }

  static OcrKtpResult parseKtpText(String rawText) {
    final res = OcrKtpResult();
    final lines = rawText
        .split(RegExp(r'\r?\n'))
        .map((l) => l.trim())
        .where((l) => l.isNotEmpty)
        .toList();
    final joined = lines.join('\n');

    final candidates = _extract16Digits(joined);
    res.nik = candidates.isNotEmpty ? candidates.first : '';

    // Derive date of birth & gender from NIK
    if (res.nik.length == 16) {
      var dd = int.tryParse(res.nik.substring(6, 8)) ?? 0;
      final mm = int.tryParse(res.nik.substring(8, 10)) ?? 0;
      final yy = int.tryParse(res.nik.substring(10, 12)) ?? 0;
      res.jenisKelamin = dd > 40 ? 'PEREMPUAN' : 'LAKI-LAKI';
      if (dd > 40) dd -= 40;
      if (dd >= 1 && dd <= 31 && mm >= 1 && mm <= 12) {
        final curYy = DateTime.now().year % 100;
        final fullYear = yy <= curYy ? 2000 + yy : 1900 + yy;
        res.tanggalLahir =
            '${fullYear.toString().padLeft(4, '0')}-${mm.toString().padLeft(2, '0')}-${dd.toString().padLeft(2, '0')}';
      }
    }

    for (final line in lines.take(8)) {
      final u = line.toUpperCase();
      if (res.provinsi.isEmpty && RegExp(r'PROV[I1L]NS[I1L]').hasMatch(u)) {
        res.provinsi = _cleanVal(u.replaceFirst(RegExp(r'^.*PROV[I1L]NS[I1L]\s*'), ''));
      } else if (res.kabupatenKota.isEmpty &&
          RegExp(r'(KABUPATEN|KAB\.|KOTA)\s+[A-Z]').hasMatch(u)) {
        res.kabupatenKota = _cleanVal(u);
      }
    }

    res.namaLengkap = _extractField(
      lines,
      RegExp(r'(?:NAMA|Narna)\s*[:.;=\-]?\s*(.+)$', caseSensitive: false),
    );

    final ttl = _extractField(
      lines,
      RegExp(
        r'(?:TEMPAT)?\s*[/\\|]?\s*(?:TGL|Tgi)\.?\s*(?:LAHIR|Lahir)\s*[:.;=\-]?\s*(.+)$',
        caseSensitive: false,
      ),
    );
    if (ttl.isNotEmpty) {
      final dm = RegExp(r'(\d{1,2})\s*[-/.]\s*(\d{1,2})\s*[-/.]\s*(\d{4})').firstMatch(ttl);
      if (dm != null) {
        res.tanggalLahir =
            '${dm.group(3)}-${dm.group(2)!.padLeft(2, '0')}-${dm.group(1)!.padLeft(2, '0')}';
        res.tempatLahir = _cleanVal(ttl.substring(0, dm.start).replaceAll(RegExp(r'[,\s]+$'), ''));
      } else {
        res.tempatLahir = ttl;
      }
    }

    res.alamat = _extractField(
      lines,
      RegExp(r'A[L1I]AMAT\s*[:.;=\-]?\s*(.+)$', caseSensitive: false),
    );

    final rtrw = _extractField(
      lines,
      RegExp(r'RT\s*[/\\|I]?\s*RW\s*[:.;=\-]?\s*(.+)$', caseSensitive: false),
    );
    if (rtrw.isNotEmpty) {
      final parts = rtrw.split(RegExp(r'[/\\|\s-]+')).where((e) => e.isNotEmpty).toList();
      if (parts.isNotEmpty) res.rt = _fixDigits(parts[0]).padLeft(3, '0');
      if (parts.length > 1) res.rw = _fixDigits(parts[1]).padLeft(3, '0');
    } else {
      final inline = RegExp(r'\b(\d{2,3})\s*[/\\|]\s*(\d{2,3})\b').firstMatch(joined);
      if (inline != null) {
        res.rt = inline.group(1)!.padLeft(3, '0');
        res.rw = inline.group(2)!.padLeft(3, '0');
      }
    }

    res.desaKelurahan = _extractField(
      lines,
      RegExp(r'(?:KE[L1V](?:URAHAN)?\s*[/\\|.]?\s*DESA|DESA\s*[:.;=\-])\s*[:.;=\-]?\s*(.+)$',
          caseSensitive: false),
    );
    res.kecamatan = _extractField(
      lines,
      RegExp(r'KEC(?:AMATAN)?\.?\s*[:.;=\-]?\s*(.+)$', caseSensitive: false),
    );
    res.agama = _extractField(
      lines,
      RegExp(r'AGAM[AO]\s*[:.;=\-]?\s*(.+)$', caseSensitive: false),
    );
    res.statusPerkawinan = _extractField(
      lines,
      RegExp(r'STATUS\s*PERKAW[I1L]NAN\s*[:.;=\-]?\s*(.+)$', caseSensitive: false),
    );
    res.pekerjaan = _extractField(
      lines,
      RegExp(r'PEKERJA[AO]N\s*[:.;=\-]?\s*(.+)$', caseSensitive: false),
    );

    return res;
  }

  static OcrKkResult parseKkText(String rawText) {
    final res = OcrKkResult();
    final lines = rawText
        .split(RegExp(r'\r?\n'))
        .map((l) => l.trim())
        .where((l) => l.isNotEmpty)
        .toList();
    final joined = lines.join('\n');
    final candidates = _extract16Digits(joined);

    res.noKk = candidates.isNotEmpty ? candidates.first : '';
    res.namaKepalaKeluarga = _extractField(
      lines,
      RegExp(r'NAMA\s*KEPALA\s*KELUARGA\s*[:.;-]?\s*(.+)$', caseSensitive: false),
    );
    res.alamat = _extractField(
      lines,
      RegExp(r'ALAMAT\s*[:.;-]?\s*(.+)$', caseSensitive: false),
    );
    res.desaKelurahan = _extractField(
      lines,
      RegExp(r'DESA\s*\/?\s*KELURAHAN\s*[:.;-]?\s*(.+)$', caseSensitive: false),
    );
    res.kecamatan = _extractField(
      lines,
      RegExp(r'KECAMATAN\s*[:.;-]?\s*(.+)$', caseSensitive: false),
    );

    final memberNiks = candidates.where((c) => c != res.noKk).toList();
    for (var i = 0; i < memberNiks.length; i++) {
      final nik = memberNiks[i];
      res.anggota.add(KkMember(
        noUrut: i + 1,
        nik: nik,
        namaLengkap: 'ANGGOTA ${i + 1}',
      ));
    }

    return res;
  }
}
