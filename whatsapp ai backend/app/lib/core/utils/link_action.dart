import 'package:astrouser_narhari/core/routes/app_routes.dart';
import 'package:astrouser_narhari/data/models/banner_model.dart';
import 'package:astrouser_narhari/data/repositories/app_link_repository.dart';
import 'package:astrouser_narhari/data/services/pending_coupon.dart';
import 'package:astrouser_narhari/features/home/widgets/banner_offer_sheet.dart';
import 'package:astrouser_narhari/features/shop/controllers/shop_controller.dart';
import 'package:get/get.dart';

class LinkAction {
  LinkAction._();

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
    'bookings': AppRoutes.myBookings,
    'insights': AppRoutes.contentList,
  };

  static Future<void> open(AppLinkTarget target) async {
    final id = target.id ?? '';

    switch (target.type) {
      case 'screen':
        final route = _screens[id];
        if (route != null) Get.toNamed(route);
        return;
      case 'offer':
        await BannerOfferSheet.show(
          BannerModel(
            id: id,
            imageUrl: '',
            redirectType: 'coupon',
            isActive: true,
          ),
        );
        return;
      case 'coupon':
        await PendingCoupon.save(id);
        Get.toNamed(AppRoutes.cart);
        return;
      case 'product':
        Get.toNamed(AppRoutes.productDetails, arguments: id);
        return;
      case 'category':
        if (Get.isRegistered<ShopController>()) {
          Get.find<ShopController>().selectCategory(id);
        }
        Get.toNamed(AppRoutes.shop, arguments: {'categoryId': id});
        return;
      case 'blog':
        Get.toNamed(AppRoutes.contentDetailPath(id));
        return;
      case 'astrologer':
        Get.toNamed(AppRoutes.experts);
        return;
    }
  }
}
