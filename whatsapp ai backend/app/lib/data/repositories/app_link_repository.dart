import 'package:astrouser_narhari/core/network/api_client.dart';

class AppLinkTarget {
  final String type;
  final String? id;

  const AppLinkTarget({required this.type, this.id});

  factory AppLinkTarget.fromJson(Map<String, dynamic> json) {
    return AppLinkTarget(
      type: json['type']?.toString() ?? '',
      id: json['id']?.toString(),
    );
  }
}

class AppLinkResult {
  final AppLinkTarget target;
  final String? token;

  const AppLinkResult({required this.target, this.token});
}

class AppLinkRepository {
  static const String _resolvePath = '/api/links/resolve';

  final ApiClient _client = ApiClient.instance;

  Future<AppLinkResult?> resolve(String code, {required bool needsSession}) async {
    try {
      final body = await _client.post(
        _resolvePath,
        data: {'code': code, 'needsSession': needsSession},
      );
      if (body['success'] != true) return null;
      final data = body['data'];
      if (data is! Map<String, dynamic>) return null;
      final target = data['target'];
      if (target is! Map<String, dynamic>) return null;
      final token = data['token']?.toString();
      return AppLinkResult(
        target: AppLinkTarget.fromJson(target),
        token: token != null && token.isNotEmpty ? token : null,
      );
    } on ApiException {
      return null;
    }
  }
}
