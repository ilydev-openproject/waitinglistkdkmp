import 'package:flutter_nfc_kit/flutter_nfc_kit.dart';

class NfcScanResult {
  final String uid;
  final String standard;
  final String type;

  const NfcScanResult({
    required this.uid,
    required this.standard,
    required this.type,
  });
}

class KopdesNfcService {
  Future<NFCAvailability> checkAvailability() {
    return FlutterNfcKit.nfcAvailability;
  }

  /// Polls for an e-KTP or NFC card tap and returns its uppercase UID.
  Future<NfcScanResult> scanCardUid({
    Duration timeout = const Duration(seconds: 25),
  }) async {
    final availability = await FlutterNfcKit.nfcAvailability;
    if (availability != NFCAvailability.available) {
      throw Exception(
        availability == NFCAvailability.disabled
            ? 'NFC HP sedang mati. Aktifkan NFC di Pengaturan HP.'
            : 'Perangkat ini tidak mendukung NFC.',
      );
    }

    try {
      final tag = await FlutterNfcKit.poll(
        timeout: timeout,
        iosAlertMessage: 'Tempelkan e-KTP di belakang HP...',
        readIso14443A: true,
        readIso14443B: true,
        readIso18092: false,
        readIso15693: true,
      );

      final uid = tag.id.trim().toUpperCase();
      if (uid.isEmpty) {
        throw Exception('UID kartu tidak terbaca. Coba tempelkan ulang e-KTP.');
      }

      return NfcScanResult(
        uid: uid,
        standard: tag.standard,
        type: tag.type.name,
      );
    } finally {
      try {
        await FlutterNfcKit.finish(iosAlertMessage: 'Kartu terbaca!');
      } catch (_) {
        // ignore finish errors
      }
    }
  }

  Future<void> cancelScan() async {
    try {
      await FlutterNfcKit.finish();
    } catch (_) {
      // ignore
    }
  }
}
