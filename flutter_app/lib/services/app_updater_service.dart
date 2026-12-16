import 'dart:convert';
import 'dart:io';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:http/http.dart' as http;

class AppUpdateInfo {
  final String version;
  final int buildNumber;
  final String apkUrl;
  final List<String> changelog;
  final bool forceUpdate;

  const AppUpdateInfo({
    required this.version,
    required this.buildNumber,
    required this.apkUrl,
    required this.changelog,
    required this.forceUpdate,
  });

  factory AppUpdateInfo.fromJson(Map<String, dynamic> json) {
    final logs = (json['changelog'] as List?) ?? const [];
    return AppUpdateInfo(
      version: (json['version'] ?? '1.0.0').toString(),
      buildNumber: int.tryParse((json['build_number'] ?? '1').toString()) ?? 1,
      apkUrl: (json['apk_url'] ?? '').toString(),
      changelog: logs.map((e) => e.toString()).toList(),
      forceUpdate: json['force_update'] == true,
    );
  }
}

class AppUpdaterService {
  static const String currentVersion = '1.3.0';
  static const int currentBuildNumber = 6;
  static const MethodChannel _channel = MethodChannel('id.kopdes.merahputih/updater');
  static bool _promptShowing = false;
  static DateTime? _lastCheckedAt;

  static Future<void> openExternalUrl(String url) async {
    await _channel.invokeMethod('openUrl', {'url': url});
  }

  static Future<AppUpdateInfo?> checkForUpdate(String baseUrl) async {
    final cleanBase = baseUrl.endsWith('/') ? baseUrl.substring(0, baseUrl.length - 1) : baseUrl;
    final res = await http
        .get(Uri.parse('$cleanBase/api/app-update'))
        .timeout(const Duration(seconds: 12));
    if (res.statusCode != 200) return null;
    final body = jsonDecode(res.body) as Map<String, dynamic>;
    if (body['ok'] != true) return null;
    return AppUpdateInfo.fromJson(body);
  }

  static Future<void> downloadAndInstallApk(
    String apkUrl,
    void Function(double progress) onProgress,
  ) async {
    String? cachePath;
    try {
      cachePath = await _channel.invokeMethod<String>('getCacheDir');
    } catch (_) {
      cachePath = null;
    }
    final dirPath = (cachePath != null && cachePath.isNotEmpty)
        ? cachePath
        : Directory.systemTemp.path;
    final outFile = File('$dirPath/kopdes-lpg-update.apk');
    if (await outFile.exists()) {
      await outFile.delete();
    }

    var received = 0;
    var expectedTotal = -1;
    const maxAttempts = 6;

    for (var attempt = 1; attempt <= maxAttempts; attempt++) {
      final client = HttpClient()
        ..connectionTimeout = const Duration(seconds: 20)
        ..idleTimeout = const Duration(seconds: 45);
      IOSink? sink;
      try {
        final request = await client.getUrl(Uri.parse(apkUrl));
        if (received > 0) {
          request.headers.set(HttpHeaders.rangeHeader, 'bytes=$received-');
        }
        final response = await request.close();

        if (response.statusCode == 416 && expectedTotal > 0 && received >= expectedTotal) {
          break;
        }
        if (response.statusCode != 200 && response.statusCode != 206) {
          throw Exception('Gagal mengunduh APK (HTTP ${response.statusCode}).');
        }

        if (response.statusCode == 200) {
          // Server ignored Range and sent full file from byte 0
          if (received > 0 && await outFile.exists()) {
            await outFile.delete();
            received = 0;
          }
          if (response.contentLength > 0) {
            expectedTotal = response.contentLength;
          }
          sink = outFile.openWrite(mode: FileMode.write);
        } else {
          // 206 Partial Content
          if (expectedTotal <= 0 && response.contentLength > 0) {
            expectedTotal = received + response.contentLength;
          }
          sink = outFile.openWrite(mode: FileMode.append);
        }

        await for (final chunk in response) {
          sink.add(chunk);
          received += chunk.length;
          if (expectedTotal > 0) {
            onProgress((received / expectedTotal).clamp(0.0, 1.0));
          }
        }
        await sink.flush();
        await sink.close();
        sink = null;

        if (expectedTotal <= 0 || received >= expectedTotal) {
          break;
        }
      } catch (e) {
        if (sink != null) {
          await sink.flush();
          await sink.close();
        }
        if (attempt >= maxAttempts) {
          rethrow;
        }
        await Future<void>.delayed(Duration(milliseconds: 600 * attempt));
      } finally {
        client.close(force: true);
      }
    }

    if (expectedTotal > 0 && received < expectedTotal) {
      throw Exception('Unduhan belum lengkap ($received/$expectedTotal byte). Coba lagi.');
    }

    await _channel.invokeMethod('installApk', {'path': outFile.path});
  }

  static Future<void> checkAndPromptIfAvailable(
    BuildContext context,
    String baseUrl, {
    bool notifyIfUpToDate = false,
  }) async {
    if (_promptShowing) return;
    if (!notifyIfUpToDate && _lastCheckedAt != null) {
      if (DateTime.now().difference(_lastCheckedAt!) < const Duration(seconds: 30)) {
        return;
      }
    }
    _lastCheckedAt = DateTime.now();

    try {
      final info = await checkForUpdate(baseUrl);
      if (!context.mounted) return;

      if (info == null || info.apkUrl.isEmpty) {
        if (notifyIfUpToDate) {
          ScaffoldMessenger.of(context).showSnackBar(
            const SnackBar(content: Text('Gagal memeriksa versi terbaru.')),
          );
        }
        return;
      }

      if (info.buildNumber <= currentBuildNumber) {
        if (notifyIfUpToDate) {
          ScaffoldMessenger.of(context).showSnackBar(
            SnackBar(content: Text('Aplikasi sudah versi terbaru (v$currentVersion).')),
          );
        }
        return;
      }

      _promptShowing = true;
      try {
        await showUpdateDialog(context, info);
      } finally {
        _promptShowing = false;
      }
    } catch (e) {
      if (notifyIfUpToDate && context.mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('Gagal cek update: $e')),
        );
      }
    }
  }

  static Future<void> showUpdateDialog(BuildContext context, AppUpdateInfo info) {
    return showDialog<void>(
      context: context,
      barrierDismissible: !info.forceUpdate,
      builder: (ctx) {
        var downloading = false;
        var progress = 0.0;
        var errorMsg = '';

        return StatefulBuilder(
          builder: (ctx, setDlgState) => AlertDialog(
            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(24)),
            title: Row(
              children: [
                Container(
                  padding: const EdgeInsets.all(8),
                  decoration: BoxDecoration(
                    color: const Color(0xFFFFECEE),
                    borderRadius: BorderRadius.circular(12),
                  ),
                  child: const Icon(Icons.system_update_rounded, color: Color(0xFFCC2331)),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const Text(
                        'Update Tersedia',
                        style: TextStyle(fontSize: 16, fontWeight: FontWeight.w800),
                      ),
                      Text(
                        'Versi ${info.version} (Build ${info.buildNumber})',
                        style: const TextStyle(fontSize: 11, color: Color(0xFF6B6B75)),
                      ),
                    ],
                  ),
                ),
              ],
            ),
            content: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                if (info.changelog.isNotEmpty) ...[
                  const Text(
                    'Pembaruan:',
                    style: TextStyle(fontSize: 12, fontWeight: FontWeight.w800),
                  ),
                  const SizedBox(height: 6),
                  ...info.changelog.map(
                    (c) => Padding(
                      padding: const EdgeInsets.only(bottom: 4),
                      child: Row(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          const Text('• ', style: TextStyle(fontWeight: FontWeight.w800)),
                          Expanded(child: Text(c, style: const TextStyle(fontSize: 12))),
                        ],
                      ),
                    ),
                  ),
                ],
                if (downloading) ...[
                  const SizedBox(height: 12),
                  LinearProgressIndicator(
                    value: progress > 0 ? progress : null,
                    borderRadius: BorderRadius.circular(999),
                  ),
                  const SizedBox(height: 6),
                  Text(
                    progress > 0
                        ? 'Mengunduh APK... ${(progress * 100).toStringAsFixed(0)}%'
                        : 'Menghubungi server...',
                    style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w700),
                  ),
                ],
                if (errorMsg.isNotEmpty) ...[
                  const SizedBox(height: 10),
                  Text(errorMsg, style: const TextStyle(fontSize: 12, color: Colors.red)),
                ],
              ],
            ),
            actions: [
              if (!info.forceUpdate && !downloading)
                TextButton(
                  onPressed: () => Navigator.pop(ctx),
                  child: const Text('Nanti'),
                ),
              ElevatedButton.icon(
                style: ElevatedButton.styleFrom(
                  backgroundColor: const Color(0xFFCC2331),
                  foregroundColor: Colors.white,
                ),
                onPressed: downloading
                    ? null
                    : () async {
                        setDlgState(() {
                          downloading = true;
                          progress = 0;
                          errorMsg = '';
                        });
                        try {
                          await downloadAndInstallApk(info.apkUrl, (p) {
                            if (ctx.mounted) setDlgState(() => progress = p);
                          });
                          if (ctx.mounted) Navigator.pop(ctx);
                        } catch (e) {
                          if (ctx.mounted) {
                            setDlgState(() {
                              downloading = false;
                              errorMsg = e.toString().replaceFirst('Exception: ', '');
                            });
                          }
                        }
                      },
                icon: const Icon(Icons.download_rounded, size: 18),
                label: Text(downloading ? 'Mengunduh...' : 'Download & Update'),
              ),
            ],
          ),
        );
      },
    );
  }
}
