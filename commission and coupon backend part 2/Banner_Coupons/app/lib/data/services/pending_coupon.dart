import 'package:get_storage/get_storage.dart';

class PendingCoupon {
  PendingCoupon._();

  static const String _key = 'pending_shop_coupon';

  static String? read() {
    final value = GetStorage().read<String>(_key);
    return value == null || value.isEmpty ? null : value;
  }

  static Future<void> save(String code) => GetStorage().write(_key, code);

  static Future<void> clear() => GetStorage().remove(_key);
}
