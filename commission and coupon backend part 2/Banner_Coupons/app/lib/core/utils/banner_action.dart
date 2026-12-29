import 'package:astrouser_narhari/core/routes/app_routes.dart';
import 'package:astrouser_narhari/core/widgets/app_toast.dart';
import 'package:astrouser_narhari/data/models/banner_model.dart';
import 'package:astrouser_narhari/features/home/widgets/banner_offer_sheet.dart';
import 'package:astrouser_narhari/features/shop/controllers/shop_controller.dart';
import 'package:get/get.dart';
import 'package:url_launcher/url_launcher.dart';

class BannerAction {
  BannerAction._();

  static const Map<String, String> _screens = {
    'shop': AppRoutes.shop,
    'cart': AppRoutes.cart,
    'experts': AppRoutes.experts,
    'pooja': AppRoutes.poojaList,
    'wallet': AppRoutes.wallet,
    'kundli': AppRoutes.kundliGeneration,
    'matching': AppRoutes.matching,
    'horoscope': AppRoutes.dailyHoroscope,
    'live': AppRoutes.liveList,
    'orders': AppRoutes.myOrders,
  };

  static Future<void> handle(BannerModel banner) async {
    switch (banner.redirectType) {
      case 'coupon':
        if (banner.coupon != null) {
          await BannerOfferSheet.show(banner);
          return;
        }
        break;
      case 'product':
        if (banner.redirectId != null && banner.redirectId!.isNotEmpty) {
          Get.toNamed(AppRoutes.productDetails, arguments: banner.redirectId);
          return;
        }
        break;
      case 'category':
        if (banner.redirectId != null && banner.redirectId!.isNotEmpty) {
          _openCategory(banner.redirectId!);
          return;
        }
        break;
      case 'screen':
        final route = _screens[banner.screen];
        if (route != null) {
          Get.toNamed(route);
          return;
        }
        break;
      case 'url':
        if (banner.redirectUrl != null && banner.redirectUrl!.isNotEmpty) {
          await _openLink(banner.redirectUrl!);
          return;
        }
        break;
    }

    final route = banner.deepLink ?? '';
    if (route.startsWith('/')) {
      Get.toNamed(route);
    } else if (route.isNotEmpty) {
      await _openLink(route);
    } else {
      Get.toNamed(AppRoutes.experts);
    }
  }

  static void _openCategory(String id) {
    if (Get.isRegistered<ShopController>()) {
      Get.find<ShopController>().selectCategory(id);
    }
    Get.toNamed(AppRoutes.shop, arguments: {'categoryId': id});
  }

  static Future<void> _openLink(String link) async {
    if (link.startsWith('/')) {
      Get.toNamed(link);
      return;
    }
    final uri = Uri.tryParse(link);
    if (uri == null || !(uri.scheme == 'http' || uri.scheme == 'https')) return;
    try {
      await launchUrl(uri, mode: LaunchMode.externalApplication);
    } catch (_) {
      AppToast.warning('Could not open this link.');
    }
  }
}
