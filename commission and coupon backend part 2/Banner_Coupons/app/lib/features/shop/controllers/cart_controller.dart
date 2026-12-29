import 'dart:async';

import '../../../core/widgets/app_toast.dart';
import 'package:astrouser_narhari/core/routes/app_routes.dart';
import 'package:get/get.dart';
import 'package:intl/intl.dart';
import '../../../data/models/cart_model.dart';
import '../../../data/models/coupon_model.dart';
import '../../../data/repositories/cart_repository.dart';
import '../../../data/services/pending_coupon.dart';

class CartController extends GetxController {
  final currentStep = 1.obs;

  final promoCodeCtrl = ''.obs;
  final couponCodeCtrl = ''.obs;
  final promoMessage = RxnString();
  final isApplyingPromo = false.obs;
  final isApplyingCoupon = false.obs;

  final Rxn<CouponModel> appliedCoupon = Rxn<CouponModel>();

  final isLoading = false.obs;
  final RxnString mutatingProductId = RxnString();

  final RxList<CartLineItem> items = <CartLineItem>[].obs;

  final RxSet<String> selectedAddOns = <String>{}.obs;

  final List<RitualAddOn> addOns = const [
    RitualAddOn(id: 'sage', label: 'Sage Bundle', price: 350, icon: 'sparkle'),
    RitualAddOn(id: 'gift_wrap', label: 'Gift Wrap', price: 50, icon: 'gift'),
  ];

  final CartRepository _cartRepository = CartRepositoryImpl();

  static const Duration _qtyDebounce = Duration(milliseconds: 600);
  final Map<String, Timer> _qtyTimers = {};
  final Map<String, int> _desiredQty = {};
  final Map<String, int> _syncedQty = {};
  final Set<String> _qtyInFlight = {};

  double get subtotal =>
      items.fold(0.0, (sum, item) => sum + item.lineTotal) +
      selectedAddOns.fold(
        0.0,
        (sum, id) => sum + addOns.firstWhere((a) => a.id == id).price,
      );

  double get shipping => 0;
  // GST intentionally not added client-side: the backend computes the
  // payable amount, so a hard-coded rate made shop and orders disagree.

  double get couponDiscount => appliedCoupon.value?.discountFor(subtotal) ?? 0;

  double get total => (subtotal - couponDiscount) + shipping;

  @override
  void onInit() {
    super.onInit();
    loadCart();
  }

  @override
  void onClose() {
    for (final timer in _qtyTimers.values) {
      timer.cancel();
    }
    _qtyTimers.clear();
    for (final id in _desiredQty.keys.toList()) {
      _flushQty(id);
    }
    super.onClose();
  }

  final RxList<CouponModel> availableCoupons = <CouponModel>[].obs;
  final isLoadingCoupons = false.obs;

  Future<void> loadAvailableCoupons() async {
    isLoadingCoupons.value = true;
    try {
      final coupons = await _cartRepository.getCoupons();
      availableCoupons.assignAll(coupons);
    } finally {
      isLoadingCoupons.value = false;
    }
  }

  Future<void> applySpecificCoupon(String code) async {
    couponCodeCtrl.value = code;
    await applyCouponCode();
  }

  String moneyClean(double value) {
    if (value == value.roundToDouble()) {
      return '₹${NumberFormat('#,##0', 'en_IN').format(value)}';
    }
    return '₹${NumberFormat('#,##0.00', 'en_IN').format(value)}';
  }

  Future<void> loadCart() async {
    isLoading.value = true;
    try {
      final cart = await _cartRepository.getCart();
      items.assignAll(_visibleItems(cart.items));
    } catch (_) {
    } finally {
      isLoading.value = false;
    }
    await tryApplyPendingCoupon();
  }

  bool _applyingPendingCoupon = false;

  Future<void> tryApplyPendingCoupon() async {
    if (_applyingPendingCoupon || appliedCoupon.value != null || items.isEmpty) {
      return;
    }
    final code = PendingCoupon.read();
    if (code == null) return;
    _applyingPendingCoupon = true;
    try {
      final coupon = await _cartRepository.applyCoupon(code);
      appliedCoupon.value = coupon;
      couponCodeCtrl.value = coupon.code;
      promoMessage.value = 'Coupon ${coupon.code} applied!';
      await PendingCoupon.clear();
      AppToast.success(
        '${coupon.code} has been applied to your cart.',
        title: 'Offer applied',
      );
    } catch (e) {
      if (!e.toString().toLowerCase().contains('minimum order')) {
        await PendingCoupon.clear();
      }
    } finally {
      _applyingPendingCoupon = false;
    }
  }

  Future<void> addItem(String productId, {int quantity = 1}) async {
    final existingIndex = items.indexWhere(
      (item) => item.productId == productId,
    );
    final existing = existingIndex == -1 ? null : items[existingIndex];
    if (existing != null &&
        (existing.product.isOutOfStock ||
            existing.quantity + quantity > existing.product.stock)) {
      AppToast.warning(
        existing.product.isOutOfStock
            ? 'This product is out of stock.'
            : 'Only ${existing.product.stock} available.',
        title: 'Stock limit reached',
      );
      return;
    }
    mutatingProductId.value = productId;
    try {
      final cart = await _cartRepository.addToCart(
        productId,
        quantity: quantity,
      );
      await _applyServerCart(cart.items);
    } finally {
      mutatingProductId.value = null;
    }
  }

  bool get hasUnavailableItems => items.any(
    (item) => item.product.isOutOfStock || item.quantity > item.product.stock,
  );

  Future<void> incrementQty(String id) async {
    final index = items.indexWhere((i) => i.productId == id);
    if (index == -1) return;
    final newQty = items[index].quantity + 1;
    if (newQty > items[index].product.stock) {
      AppToast.warning(
        'Only ${items[index].product.stock} available.',
        title: 'Stock limit reached',
      );
      return;
    }
    _changeQty(id, index, newQty);
  }

  Future<void> decrementQty(String id) async {
    final index = items.indexWhere((i) => i.productId == id);
    if (index == -1) return;
    if (items[index].quantity <= 1) {
      await removeItem(id);
      return;
    }
    _changeQty(id, index, items[index].quantity - 1);
  }

  void _changeQty(String id, int index, int newQty) {
    _syncedQty.putIfAbsent(id, () => items[index].quantity);
    _desiredQty[id] = newQty;
    final current = items[index];
    items[index] = CartLineItem(
      productId: current.productId,
      product: current.product,
      quantity: newQty,
    );
    _qtyTimers[id]?.cancel();
    _qtyTimers[id] = Timer(_qtyDebounce, () => _flushQty(id));
  }

  Future<void> _flushQty(String id) async {
    if (!_qtyInFlight.add(id)) return;
    try {
      while (true) {
        final qty = _desiredQty[id];
        if (qty == null) break;
        final cart = await _cartRepository.updateCartItem(id, qty);
        _syncedQty[id] = qty;
        if (_desiredQty[id] == qty) {
          _desiredQty.remove(id);
          _syncedQty.remove(id);
          await _applyServerCart(cart.items);
          break;
        }
      }
    } catch (_) {
      _desiredQty.remove(id);
      final restoreQty = _syncedQty.remove(id);
      final index = items.indexWhere((i) => i.productId == id);
      if (index != -1 && restoreQty != null) {
        final current = items[index];
        items[index] = CartLineItem(
          productId: current.productId,
          product: current.product,
          quantity: restoreQty,
        );
      }
      AppToast.error('Could not update quantity. Please try again.');
    } finally {
      _qtyInFlight.remove(id);
    }
  }

  void _discardQtyChange(String id) {
    _qtyTimers.remove(id)?.cancel();
    _desiredQty.remove(id);
    _syncedQty.remove(id);
  }

  List<CartLineItem> _visibleItems(List<CartLineItem> list) =>
      list.where((item) => item.productId.isNotEmpty).toList();

  Future<void> _applyServerCart(List<CartLineItem> serverItems) async {
    var list = serverItems;
    if (list.any((item) => item.productId.isEmpty)) {
      try {
        list = (await _cartRepository.getCart()).items;
      } catch (_) {
        return;
      }
    }
    final merged = _visibleItems(list).map((item) {
      final pending = _desiredQty[item.productId];
      if (pending == null) return item;
      return CartLineItem(
        productId: item.productId,
        product: item.product,
        quantity: pending,
      );
    }).toList();
    items.assignAll(merged);
    unawaited(tryApplyPendingCoupon());
  }

  Future<void> removeItem(String id) async {
    if (id.isEmpty) return;
    final removedIndex = items.indexWhere((i) => i.productId == id);
    if (removedIndex == -1) return;
    final removed = items[removedIndex];
    _discardQtyChange(id);
    items.removeAt(removedIndex);
    try {
      final cart = await _cartRepository.removeCartItem(id);
      await _applyServerCart(cart.items);
    } catch (_) {
      items.insert(removedIndex, removed);
    }
  }

  Future<void> clearCart() async {
    final previous = List<CartLineItem>.from(items);
    for (final id in _qtyTimers.keys.toList()) {
      _discardQtyChange(id);
    }
    items.clear();
    try {
      final cart = await _cartRepository.clearCart();
      items.assignAll(_visibleItems(cart.items));
    } catch (_) {
      items.assignAll(previous);
    }
  }

  void toggleAddOn(String id) {
    if (selectedAddOns.contains(id)) {
      selectedAddOns.remove(id);
    } else {
      selectedAddOns.add(id);
    }
  }

  Future<void> applyPromoCode() async {
    final code = promoCodeCtrl.value.trim().toUpperCase();
    if (code.isEmpty) return;
    isApplyingPromo.value = true;
    try {
      await Future.delayed(const Duration(milliseconds: 300));
      if (code == 'ASTRO50' || code == 'COSMIC10') {
        promoMessage.value = 'Promo code $code applied successfully!';
      } else {
        promoMessage.value = 'Invalid promo code';
      }
    } finally {
      isApplyingPromo.value = false;
    }
  }

  Future<void> applyCouponCode() async {
    final code = couponCodeCtrl.value.trim();
    if (code.isEmpty) return;
    isApplyingCoupon.value = true;
    try {
      final coupon = await _cartRepository.applyCoupon(code);
      appliedCoupon.value = coupon;
      promoMessage.value = 'Coupon ${coupon.code} applied!';
    } catch (e) {
      appliedCoupon.value = null;
      promoMessage.value = e.toString().replaceFirst('ApiException: ', '');
    } finally {
      isApplyingCoupon.value = false;
    }
  }

  void removeCoupon() {
    appliedCoupon.value = null;
    couponCodeCtrl.value = '';
    promoMessage.value = null;
  }

  void proceedToCheckout() {
    if (items.isEmpty) {
      AppToast.warning(
        'Please add items to your cart before proceeding.',
        title: 'Cart is empty',
      );
      return;
    }
    if (hasUnavailableItems) {
      AppToast.warning(
        'Remove out-of-stock items or reduce quantities before checkout.',
        title: 'Unavailable item',
      );
      return;
    }
    switch (currentStep.value) {
      case 1:
        currentStep.value = 2;
        Get.toNamed(AppRoutes.checkoutDelivery);
        break;
      case 2:
        currentStep.value = 3;
        Get.toNamed(AppRoutes.checkoutPayment);
        break;
      case 3:
        break;
    }
  }
}
