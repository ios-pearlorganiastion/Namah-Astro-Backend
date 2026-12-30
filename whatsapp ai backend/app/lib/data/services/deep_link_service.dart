import 'dart:async';
import 'dart:io';

import 'package:app_links/app_links.dart';
import 'package:astrouser_narhari/core/network/api_client.dart';
import 'package:astrouser_narhari/core/utils/link_action.dart';
import 'package:astrouser_narhari/data/repositories/app_link_repository.dart';
import 'package:astrouser_narhari/data/services/token_storage_service.dart';
import 'package:flutter/foundation.dart';
import 'package:get_storage/get_storage.dart';
import 'package:play_install_referrer/play_install_referrer.dart';

class DeepLinkService {
  DeepLinkService._();
  static final DeepLinkService instance = DeepLinkService._();

  static const String _referrerCheckedKey = 'install_referrer_checked';
  static final RegExp _codePattern = RegExp(r'^[a-z0-9]{8}$');

  final AppLinkRepository _repository = AppLinkRepository();
  final AppLinks _appLinks = AppLinks();

  StreamSubscription<Uri>? _subscription;
  String? _pendingCode;
  AppLinkTarget? _pendingTarget;
  bool _started = false;

  Future<void> start() async {
    if (_started) return;
    _started = true;

    try {
      final initial = await _appLinks.getInitialLink();
      if (initial != null) _remember(initial);
    } catch (e) {
      debugPrint('Deep link: initial link failed: $e');
    }

    _subscription = _appLinks.uriLinkStream.listen(
      (uri) async {
        _remember(uri);
        await resolvePending();
        openPendingTarget();
      },
      onError: (Object e) => debugPrint('Deep link: stream error: $e'),
    );

    await _readInstallReferrer();
  }

  void _remember(Uri uri) {
    final segments = uri.pathSegments;
    if (segments.length >= 2 && segments.first == 'open') {
      final code = segments[1].toLowerCase();
      if (_codePattern.hasMatch(code)) _pendingCode = code;
    }
  }

  Future<void> _readInstallReferrer() async {
    if (!Platform.isAndroid) return;
    final box = GetStorage();
    if (box.read<bool>(_referrerCheckedKey) == true) return;
    try {
      final details = await PlayInstallReferrer.installReferrer;
      final referrer = details.installReferrer ?? '';
      final match = RegExp(r'link_code=([a-z0-9]{8})').firstMatch(referrer);
      if (match != null && _pendingCode == null) _pendingCode = match.group(1);
      await box.write(_referrerCheckedKey, true);
    } catch (e) {
      debugPrint('Deep link: install referrer unavailable: $e');
    }
  }

  Future<void> resolvePending() async {
    final code = _pendingCode;
    if (code == null) return;
    _pendingCode = null;

    final needsSession = !TokenStorageService.instance.hasToken;
    final result = await _repository.resolve(code, needsSession: needsSession);
    if (result == null) return;

    if (needsSession && result.token != null) {
      await TokenStorageService.instance.saveToken(result.token!);
      ApiClient.instance.setToken(result.token);
    }
    _pendingTarget = result.target;
  }

  Future<void> resolvePendingWithin(Duration timeout) async {
    try {
      await resolvePending().timeout(timeout);
    } catch (_) {
      return;
    }
  }

  void openPendingTarget() {
    final target = _pendingTarget;
    if (target == null || !TokenStorageService.instance.hasToken) return;
    _pendingTarget = null;
    LinkAction.open(target);
  }

  void dispose() {
    _subscription?.cancel();
    _subscription = null;
    _started = false;
  }
}
