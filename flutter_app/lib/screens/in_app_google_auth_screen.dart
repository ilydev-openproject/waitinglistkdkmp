import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:webview_flutter/webview_flutter.dart';

class GoogleAuthResult {
  final String token;
  final String email;

  const GoogleAuthResult({required this.token, required this.email});
}

class InAppGoogleAuthScreen extends StatefulWidget {
  final String baseUrl;
  final String desaSlug;

  const InAppGoogleAuthScreen({
    super.key,
    required this.baseUrl,
    required this.desaSlug,
  });

  @override
  State<InAppGoogleAuthScreen> createState() => _InAppGoogleAuthScreenState();
}

class _InAppGoogleAuthScreenState extends State<InAppGoogleAuthScreen> {
  late final WebViewController _controller;
  double _progress = 0;
  bool _extracting = false;
  String _error = '';

  static const String _chromeUserAgent =
      'Mozilla/5.0 (Linux; Android 14; Mobile) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';

  String get _cleanBase => widget.baseUrl.endsWith('/')
      ? widget.baseUrl.substring(0, widget.baseUrl.length - 1)
      : widget.baseUrl;

  @override
  void initState() {
    super.initState();
    final authUrl =
        '$_cleanBase/api/auth/google/start?desa=${Uri.encodeComponent(widget.desaSlug)}&returnTo=${Uri.encodeComponent('/${widget.desaSlug}')}';

    _controller = WebViewController()
      ..setJavaScriptMode(JavaScriptMode.unrestricted)
      ..setUserAgent(_chromeUserAgent)
      ..addJavaScriptChannel(
        'KopdesAuth',
        onMessageReceived: (JavaScriptMessage msg) => _onSessionMessage(msg.message),
      )
      ..setNavigationDelegate(
        NavigationDelegate(
          onProgress: (p) {
            if (mounted) setState(() => _progress = p / 100.0);
          },
          onPageFinished: (url) => _handleUrlLoaded(url),
        ),
      )
      ..loadRequest(Uri.parse(authUrl));
  }

  Future<void> _onSessionMessage(String raw) async {
    if (!mounted) return;
    try {
      final json = jsonDecode(raw) as Map<String, dynamic>;
      final token = (json['token'] ?? '').toString();
      final user = (json['user'] as Map<String, dynamic>?) ?? const {};
      final email = (user['email'] ?? '').toString();

      if (token.isNotEmpty) {
        final prefs = await SharedPreferences.getInstance();
        await prefs.setString('kopdes_session_token', token);
        if (!mounted) return;
        Navigator.of(context).pop(GoogleAuthResult(token: token, email: email));
        return;
      }
      setState(() {
        _extracting = false;
        _error = (json['error'] ?? 'Sesi Google tidak ditemukan setelah login.').toString();
      });
    } catch (e) {
      if (mounted) {
        setState(() {
          _extracting = false;
          _error = 'Gagal memproses sesi login: $e';
        });
      }
    }
  }

  Future<void> _handleUrlLoaded(String url) async {
    if (_extracting || !mounted) return;
    final uri = Uri.tryParse(url);
    if (uri == null) return;

    final baseHost = Uri.tryParse(_cleanBase)?.host;
    if (uri.host != baseHost) return;

    final oauthErr = uri.queryParameters['oauth_error'];
    if (oauthErr != null && oauthErr.isNotEmpty) {
      setState(() => _error = oauthErr);
      return;
    }

    if (uri.queryParameters['oauth'] == 'connected') {
      setState(() => _extracting = true);
      await _controller.runJavaScript(
        "fetch('/api/auth/session?include_token=1', { credentials: 'include' })"
        ".then(function(r){ return r.text(); })"
        ".then(function(t){ KopdesAuth.postMessage(t); })"
        ".catch(function(e){ KopdesAuth.postMessage(JSON.stringify({ ok: false, error: String(e) })); });",
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        backgroundColor: const Color(0xFF141416),
        foregroundColor: Colors.white,
        title: const Text(
          'Hubungkan Akun Google',
          style: TextStyle(fontSize: 16, fontWeight: FontWeight.w800),
        ),
        bottom: _progress < 1.0
            ? PreferredSize(
                preferredSize: const Size.fromHeight(3),
                child: LinearProgressIndicator(value: _progress, minHeight: 3),
              )
            : null,
      ),
      body: Stack(
        children: [
          Column(
            children: [
              if (_error.isNotEmpty)
                Container(
                  width: double.infinity,
                  color: Colors.red.shade50,
                  padding: const EdgeInsets.all(12),
                  child: Text(
                    _error,
                    style: TextStyle(
                      color: Colors.red.shade800,
                      fontSize: 12,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                ),
              Expanded(child: WebViewWidget(controller: _controller)),
            ],
          ),
          if (_extracting)
            Container(
              color: Colors.white.withValues(alpha: 0.92),
              child: const Center(
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    CircularProgressIndicator(),
                    SizedBox(height: 14),
                    Text(
                      'Menyimpan koneksi akun Google...',
                      style: TextStyle(fontSize: 14, fontWeight: FontWeight.w800),
                    ),
                  ],
                ),
              ),
            ),
        ],
      ),
    );
  }
}
