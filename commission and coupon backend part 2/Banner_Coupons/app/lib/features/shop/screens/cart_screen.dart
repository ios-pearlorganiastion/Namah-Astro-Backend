import '../../../core/constants/app_sizes.dart';
import 'package:astrouser_narhari/core/widgets/app_network_image.dart';
import 'package:astrouser_narhari/core/widgets/app_shimmer.dart';
import 'package:astrouser_narhari/core/widgets/common_app_bar.dart';
import 'package:astrouser_narhari/core/routes/app_routes.dart';
import 'package:astrouser_narhari/core/utils/app_nav.dart';
import 'package:astrouser_narhari/features/shop/screens/checkout_stepper.dart';
import 'package:flutter/material.dart';
import 'package:get/get.dart';
import '../../../core/constants/app_colors.dart';
import '../../../core/constants/app_constants.dart';
import '../../../core/theme/app_text_styles.dart';
import '../../../data/models/cart_model.dart';
import '../controllers/cart_controller.dart';

class CartScreen extends StatelessWidget {
  const CartScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final controller = Get.find<CartController>();

    return PopScope(
      canPop: Navigator.of(context).canPop(),
      onPopInvokedWithResult: (didPop, result) => AppNav.handlePopInvoked(
        didPop,
        context,
        fallbackRoute: AppRoutes.dashboard,
      ),
      child: Scaffold(
        backgroundColor: AppColors.background,
        appBar: const CommonAppBar(title: 'Checkout', centerTitle: true),
        body: Obx(() {
          final Widget content;
          if (controller.isLoading.value && controller.items.isEmpty) {
            content = const KeyedSubtree(
              key: ValueKey('cart_loading'),
              child: CartScreenSkeleton(),
            );
          } else if (controller.items.isEmpty) {
            content = KeyedSubtree(
              key: const ValueKey('cart_empty'),
              child: _buildEmptyCart(context),
            );
          } else {
            content = KeyedSubtree(
              key: const ValueKey('cart_content'),
              child: _buildCartContent(context, controller),
            );
          }
          return AnimatedSwitcher(
            duration: const Duration(milliseconds: 300),
            switchInCurve: Curves.easeOut,
            switchOutCurve: Curves.easeIn,
            child: content,
          );
        }),
      ),
    );
  }

  Widget _buildCartContent(BuildContext context, CartController controller) {
    return SingleChildScrollView(
      padding: const EdgeInsets.symmetric(
        horizontal: AppConstants.screenPadding,
        vertical: 8,
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          CheckoutStepper(
            stepLabels: const ['Cart', 'Delivery', 'Payment'],
            currentStep: 0,
            routes: const [
              AppRoutes.cart,
              AppRoutes.checkoutDelivery,
              AppRoutes.checkoutPayment,
            ],
          ),
          AppSizes.h20,
          Text(
            'Your Selection',
            style: AppTextStyles.h1.copyWith(
              color: AppColors.primary,
              fontSize: 20,
            ),
          ),
          AppSizes.h14,
          Obx(
            () => AnimatedSize(
              duration: const Duration(milliseconds: 280),
              curve: Curves.easeOutCubic,
              alignment: Alignment.topCenter,
              child: Column(
                children: controller.items
                    .map(
                      (item) => _CartItemEntry(
                        key: ValueKey(item.productId),
                        child: Padding(
                          padding: const EdgeInsets.only(bottom: 16),
                          child: _CartItemCard(
                            item: item,
                            controller: controller,
                          ),
                        ),
                      ),
                    )
                    .toList(),
              ),
            ),
          ),
          // AppSizes.h4,
          // _buildPromoField(controller),
          AppSizes.h26,
          Text(
            'Complete your Ritual',
            style: AppTextStyles.h2.copyWith(fontSize: 17),
          ),
          // AppSizes.h12,
          // Obx(() => _buildAddOnRow(controller)),
          AppSizes.h20,
          _buildCouponCard(context, controller),
          AppSizes.h24,
          Obx(() => _buildOrderSummary(controller)),
          AppSizes.h20,
          _buildFooterNote(),
          AppSizes.h24,
        ],
      ),
    );
  }

  // Widget _buildPromoField(CartController controller) {
  //   return Row(
  //     children: [
  //       Expanded(
  //         child: Container(
  //           decoration: BoxDecoration(
  //             color: AppColors.surface,
  //             borderRadius: BorderRadius.circular(AppConstants.defaultRadius),
  //             border: Border.all(color: AppColors.divider),
  //           ),
  //           child: TextField(
  //             onChanged: (v) => controller.promoCodeCtrl.value = v,
  //             style: TextStyle(fontSize: 14),
  //             decoration: InputDecoration(
  //               hintText: 'Promo Code',
  //               hintStyle: AppTextStyles.bodyMedium,
  //               border: InputBorder.none,
  //               contentPadding: const EdgeInsets.symmetric(
  //                 horizontal: 16,
  //                 vertical: 14,
  //               ),
  //             ),
  //           ),
  //         ),
  //       ),
  //       AppSizes.w10,
  //       Obx(
  //         () => ElevatedButton(
  //           style: ElevatedButton.styleFrom(
  //             backgroundColor: AppColors.primary,
  //             padding: const EdgeInsets.symmetric(horizontal: 22, vertical: 17),
  //             shape: RoundedRectangleBorder(
  //               borderRadius: BorderRadius.circular(AppConstants.defaultRadius),
  //             ),
  //             elevation: 0,
  //           ),
  //           onPressed: controller.isApplyingPromo.value
  //               ? null
  //               : controller.applyPromoCode,
  //           child: controller.isApplyingPromo.value
  //               ? const SizedBox(
  //                   width: 16,
  //                   height: 16,
  //                   child: CircularProgressIndicator(
  //                     strokeWidth: 2,
  //                     color: Colors.white,
  //                   ),
  //                 )
  //               : Text(
  //                   'Apply',
  //                   style: AppTextStyles.button.copyWith(fontSize: 13.5),
  //                 ),
  //         ),
  //       ),
  //     ],
  //   );
  // }

  // Widget _buildAddOnRow(CartController controller) {
  //   return Row(
  //     children: controller.addOns.map((addOn) {
  //       final isSelected = controller.selectedAddOns.contains(addOn.id);
  //       final isLast = addOn.id == controller.addOns.last.id;
  //       return Expanded(
  //         child: Padding(
  //           padding: EdgeInsets.only(right: isLast ? 0 : 12),
  //           child: GestureDetector(
  //             onTap: () => controller.toggleAddOn(addOn.id),
  //             child: Container(
  //               padding: const EdgeInsets.all(14),
  //               decoration: BoxDecoration(
  //                 color: AppColors.surface,
  //                 borderRadius: BorderRadius.circular(
  //                   AppConstants.defaultRadius,
  //                 ),
  //                 border: Border.all(
  //                   color: isSelected ? AppColors.primary : AppColors.divider,
  //                   width: isSelected ? 1.6 : 1,
  //                 ),
  //               ),
  //               child: Row(
  //                 children: [
  //                   Container(
  //                     width: 40,
  //                     height: 40,
  //                     decoration: BoxDecoration(
  //                       color: AppColors.primary.withValues(alpha: 0.08),
  //                       borderRadius: BorderRadius.circular(10),
  //                     ),
  //                     child: Icon(
  //                       addOn.icon == 'sparkle'
  //                           ? Icons.auto_awesome
  //                           : Icons.card_giftcard_outlined,
  //                       size: 18,
  //                       color: AppColors.primary,
  //                     ),
  //                   ),
  //                   AppSizes.w10,
  //                   Expanded(
  //                     child: Column(
  //                       crossAxisAlignment: CrossAxisAlignment.start,
  //                       children: [
  //                         Text(
  //                           addOn.label,
  //                           style: AppTextStyles.label.copyWith(fontSize: 13),
  //                         ),
  //                         AppSizes.h2,
  //                         Text(
  //                           '+ ₹${addOn.price.toStringAsFixed(0)}',
  //                           style: AppTextStyles.bodySmall.copyWith(
  //                             color: AppColors.primary,
  //                             fontWeight: FontWeight.w700,
  //                           ),
  //                         ),
  //                       ],
  //                     ),
  //                   ),
  //                 ],
  //               ),
  //             ),
  //           ),
  //         ),
  //       );
  //     }).toList(),
  //   );
  // }

  Widget _buildCouponCard(BuildContext context, CartController controller) {
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(AppConstants.cardRadius),
        boxShadow: [
          BoxShadow(
            color: AppColors.cardShadow,
            blurRadius: 14,
            offset: Offset(0, 6),
          ),
        ],
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            'DIVINE OFFERS',
            style: AppTextStyles.bodySmall.copyWith(
              fontWeight: FontWeight.w700,
              letterSpacing: 0.8,
            ),
          ),
          AppSizes.h6,
          GestureDetector(
            onTap: () => _showAvailableCoupons(context, controller),
            child: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                Text(
                  'View available offers',
                  style: AppTextStyles.bodySmall.copyWith(
                    color: AppColors.primary,
                    fontWeight: FontWeight.w600,
                  ),
                ),
                AppSizes.w2,
                Icon(
                  Icons.chevron_right_rounded,
                  size: 14,
                  color: AppColors.primary,
                ),
              ],
            ),
          ),
          AppSizes.h12,
          Row(
            children: [
              Expanded(
                child: Container(
                  decoration: BoxDecoration(
                    color: AppColors.surfaceMuted,
                    borderRadius: BorderRadius.circular(
                      AppConstants.defaultRadius,
                    ),
                  ),
                  child: TextField(
                    onChanged: (v) => controller.couponCodeCtrl.value = v,
                    style: TextStyle(fontSize: 14),
                    decoration: InputDecoration(
                      prefixIcon: Icon(
                        Icons.local_offer_rounded,
                        size: 18,
                        color: AppColors.textSecondary,
                      ),
                      hintText: 'Enter Coupon Code',
                      hintStyle: AppTextStyles.bodyMedium,
                      border: InputBorder.none,
                      contentPadding: const EdgeInsets.symmetric(vertical: 14),
                    ),
                  ),
                ),
              ),
              AppSizes.w10,
              Obx(
                () => ElevatedButton(
                  style: ElevatedButton.styleFrom(
                    backgroundColor: AppColors.primaryDark,
                    padding: const EdgeInsets.symmetric(
                      horizontal: 20,
                      vertical: 15,
                    ),
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(
                        AppConstants.defaultRadius,
                      ),
                    ),
                    elevation: 0,
                  ),
                  onPressed: controller.isApplyingCoupon.value
                      ? null
                      : controller.applyCouponCode,
                  child: controller.isApplyingCoupon.value
                      ? const SizedBox(
                          width: 14,
                          height: 14,
                          child: CircularProgressIndicator(
                            strokeWidth: 2,
                            color: Colors.white,
                          ),
                        )
                      : Text(
                          'APPLY',
                          style: AppTextStyles.button.copyWith(
                            fontSize: 12,
                            letterSpacing: 0.5,
                          ),
                        ),
                ),
              ),
            ],
          ),

          Obx(() {
            final coupon = controller.appliedCoupon.value;
            final message = controller.promoMessage.value;
            if (coupon != null) {
              return Padding(
                padding: const EdgeInsets.only(top: 10),
                child: Row(
                  children: [
                    Icon(
                      Icons.check_circle_rounded,
                      size: 16,
                      color: AppColors.primary,
                    ),
                    AppSizes.w6,
                    Expanded(
                      child: Text(
                        '${coupon.code} applied — you saved ${controller.moneyClean(controller.couponDiscount)}',
                        style: AppTextStyles.bodySmall.copyWith(
                          color: AppColors.primary,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                    ),
                    GestureDetector(
                      onTap: controller.removeCoupon,
                      child: Text(
                        'Remove',
                        style: AppTextStyles.bodySmall.copyWith(
                          color: const Color(0xFFB03A3A),
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                    ),
                  ],
                ),
              );
            }
            if (message != null && message.isNotEmpty) {
              return Padding(
                padding: const EdgeInsets.only(top: 10),
                child: Text(
                  message,
                  style: AppTextStyles.bodySmall.copyWith(
                    color: const Color(0xFFB03A3A),
                  ),
                ),
              );
            }
            return const SizedBox();
          }),
        ],
      ),
    );
  }

  void _showAvailableCoupons(BuildContext context, CartController controller) {
    controller.loadAvailableCoupons();
    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (_) => _AvailableCouponsSheet(controller: controller),
    );
  }

  Widget _buildOrderSummary(CartController controller) {
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(20),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(AppConstants.cardRadius),
        boxShadow: [
          BoxShadow(
            color: AppColors.cardShadow,
            blurRadius: 18,
            offset: Offset(0, 8),
          ),
        ],
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            'Order Summary',
            style: AppTextStyles.h1.copyWith(
              color: AppColors.primary,
              fontSize: 19,
            ),
          ),
          AppSizes.h16,
          _summaryRow('Subtotal', controller.moneyClean(controller.subtotal)),
          AppSizes.h10,
          Obx(() {
            final discount = controller.couponDiscount;
            if (discount <= 0) return const SizedBox();
            return Padding(
              padding: const EdgeInsets.only(bottom: 10),
              child: _summaryRow(
                'Coupon Discount',
                '- ${controller.moneyClean(discount)}',
                valueColor: AppColors.primary,
              ),
            );
          }),

          _summaryRow('Shipping', 'FREE', valueColor: const Color(0xFFD4A017)),
          AppSizes.h10,
          AppSizes.h14,
          Divider(color: AppColors.divider, height: 1),
          AppSizes.h14,
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Text(
                'Total Amount',
                style: AppTextStyles.h2.copyWith(fontSize: 17),
              ),
              Text(
                controller.moneyClean(controller.total),
                style: AppTextStyles.h1.copyWith(
                  color: AppColors.primary,
                  fontSize: 19,
                ),
              ),
            ],
          ),
          AppSizes.h18,
          SizedBox(
            width: double.infinity,
            height: 54,
            child: ElevatedButton(
              style: ElevatedButton.styleFrom(
                backgroundColor: AppColors.primary,
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(
                    AppConstants.defaultRadius,
                  ),
                ),
                elevation: 0,
              ),
              onPressed: controller.proceedToCheckout,
              child: Row(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  Text('Proceed to Checkout', style: AppTextStyles.button),
                  AppSizes.w8,
                  Icon(
                    Icons.arrow_forward_rounded,
                    color: Colors.white,
                    size: 18,
                  ),
                ],
              ),
            ),
          ),
          AppSizes.h16,
          Divider(color: AppColors.divider, height: 1),
          AppSizes.h16,
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceAround,
            children: const [
              _TrustBadge(
                icon: Icons.verified_user_rounded,
                label: 'Secure Payment',
              ),
              _TrustBadge(
                icon: Icons.assignment_return_rounded,
                label: 'Easy Returns',
              ),
              _TrustBadge(
                icon: Icons.local_shipping_rounded,
                label: 'Fast Delivery',
              ),
            ],
          ),
        ],
      ),
    );
  }

  Widget _summaryRow(String label, String value, {Color? valueColor}) {
    return Row(
      mainAxisAlignment: MainAxisAlignment.spaceBetween,
      children: [
        Text(label, style: AppTextStyles.bodyMedium),
        Text(
          value,
          style: TextStyle(
            fontSize: 14,
            fontWeight: FontWeight.w600,
            color: valueColor ?? AppColors.textPrimary,
          ),
        ),
      ],
    );
  }

  Widget _buildEmptyCart(BuildContext context) {
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(32),
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Container(
              width: 96,
              height: 96,
              decoration: BoxDecoration(
                color: AppColors.surfaceMuted,
                shape: BoxShape.circle,
              ),
              child: Icon(
                Icons.remove_shopping_cart_rounded,
                size: 46,
                color: AppColors.primary,
              ),
            ),
            AppSizes.h24,
            Text(
              'Your Cart is Empty',
              style: AppTextStyles.h1.copyWith(
                fontSize: 20,
                color: AppColors.textPrimary,
              ),
            ),
            AppSizes.h8,
            Text(
              'Explore our cosmic shop and add sacred items to your cart.',
              textAlign: TextAlign.center,
              style: AppTextStyles.bodyMedium.copyWith(
                color: AppColors.textSecondary,
              ),
            ),
            AppSizes.h28,
            ElevatedButton(
              style: ElevatedButton.styleFrom(
                backgroundColor: AppColors.primary,
                padding: const EdgeInsets.symmetric(
                  horizontal: 28,
                  vertical: 14,
                ),
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(
                    AppConstants.defaultRadius,
                  ),
                ),
                elevation: 0,
              ),
              onPressed: () =>
                  AppNav.safePop(context, fallbackRoute: AppRoutes.shop),
              child: Text('Explore Shop', style: AppTextStyles.button),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildFooterNote() {
    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: AppColors.primary.withValues(alpha: 0.05),
        borderRadius: BorderRadius.circular(AppConstants.defaultRadius),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Icon(Icons.auto_awesome_rounded, size: 16, color: AppColors.primary),
          AppSizes.w10,
          Expanded(
            child: Text(
              'Every order includes a complimentary digital moon phase tracker for your location.',
              style: AppTextStyles.bodySmall.copyWith(height: 1.4),
            ),
          ),
        ],
      ),
    );
  }
}

class _TrustBadge extends StatelessWidget {
  final IconData icon;
  final String label;
  const _TrustBadge({required this.icon, required this.label});

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        Icon(icon, size: 18, color: AppColors.primary),
        AppSizes.h6,
        Text(label, style: AppTextStyles.bodySmall.copyWith(fontSize: 10.5)),
      ],
    );
  }
}

class _CartItemEntry extends StatelessWidget {
  final Widget child;
  const _CartItemEntry({super.key, required this.child});

  @override
  Widget build(BuildContext context) {
    return TweenAnimationBuilder<double>(
      tween: Tween(begin: 0, end: 1),
      duration: const Duration(milliseconds: 320),
      curve: Curves.easeOutCubic,
      builder: (context, value, child) => Opacity(
        opacity: value,
        child: Transform.translate(
          offset: Offset(0, 14 * (1 - value)),
          child: child,
        ),
      ),
      child: child,
    );
  }
}

class _CartItemCard extends StatelessWidget {
  final CartLineItem item;
  final CartController controller;
  const _CartItemCard({required this.item, required this.controller});

  @override
  Widget build(BuildContext context) {
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(AppConstants.cardRadius),
        border: item.isMostPopular
            ? Border.all(color: const Color(0xFFD4A017), width: 1.4)
            : null,
        boxShadow: [
          BoxShadow(
            color: AppColors.cardShadow,
            blurRadius: 14,
            offset: Offset(0, 6),
          ),
        ],
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Stack(
            clipBehavior: Clip.none,
            children: [
              ClipRRect(
                borderRadius: BorderRadius.circular(12),
                child: Container(
                  width: double.infinity,
                  height: 140,
                  color: AppColors.surfaceMuted,
                  child: AppNetworkImage(
                    imageUrl: item.imageUrl,
                    width: double.infinity,
                    height: 140,
                    fit: BoxFit.cover,
                    fallbackIcon: Icons.diamond_rounded,
                  ),
                ),
              ),
              if (item.isMostPopular)
                Positioned(
                  top: -10,
                  left: 0,
                  right: 0,
                  child: Center(
                    child: Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 12,
                        vertical: 5,
                      ),
                      decoration: BoxDecoration(
                        color: const Color(0xFFD4A017),
                        borderRadius: BorderRadius.circular(20),
                      ),
                      child: Text(
                        'MOST POPULAR',
                        style: TextStyle(
                          color: Colors.white,
                          fontSize: 9.5,
                          fontWeight: FontWeight.w800,
                          letterSpacing: 0.5,
                        ),
                      ),
                    ),
                  ),
                ),
            ],
          ),
          AppSizes.h14,
          Text(
            item.name,
            style: AppTextStyles.h2.copyWith(
              color: AppColors.primary,
              fontSize: 16.5,
            ),
          ),
          AppSizes.h6,
          Text(
            item.subtitle,
            style: AppTextStyles.bodyMedium.copyWith(height: 1.4),
          ),
          AppSizes.h14,
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              _QuantityStepper(item: item, controller: controller),
              AnimatedSwitcher(
                duration: const Duration(milliseconds: 220),
                transitionBuilder: (child, animation) => FadeTransition(
                  opacity: animation,
                  child: SlideTransition(
                    position: Tween<Offset>(
                      begin: const Offset(0, 0.25),
                      end: Offset.zero,
                    ).animate(animation),
                    child: child,
                  ),
                ),
                child: Text(
                  controller.moneyClean(item.price),
                  key: ValueKey('${item.productId}_${item.quantity}'),
                  style: AppTextStyles.h2.copyWith(
                    color: AppColors.primary,
                    fontSize: 17,
                  ),
                ),
              ),
            ],
          ),
          AnimatedSize(
            duration: const Duration(milliseconds: 220),
            curve: Curves.easeOut,
            alignment: Alignment.topLeft,
            child:
                (item.product.isOutOfStock ||
                    item.quantity > item.product.stock)
                ? Padding(
                    padding: const EdgeInsets.only(top: 10),
                    child: Row(
                      children: [
                        Icon(
                          Icons.error_outline_rounded,
                          size: 15,
                          color: const Color(0xFFB03A3A),
                        ),
                        AppSizes.w6,
                        Text(
                          item.product.isOutOfStock
                              ? 'Out of stock'
                              : 'Only ${item.product.stock} available',
                          style: TextStyle(
                            fontSize: 12.5,
                            color: Color(0xFFB03A3A),
                            fontWeight: FontWeight.w700,
                          ),
                        ),
                        if (item.product.isOutOfStock) ...[
                          const Spacer(),
                          TextButton.icon(
                            onPressed: () => controller.removeItem(item.id),
                            icon: Icon(
                              Icons.delete_outline_rounded,
                              size: 16,
                              color: Color(0xFFB03A3A),
                            ),
                            label: Text(
                              'Remove',
                              style: TextStyle(
                                fontSize: 12.5,
                                color: Color(0xFFB03A3A),
                                fontWeight: FontWeight.w700,
                              ),
                            ),
                          ),
                        ],
                      ],
                    ),
                  )
                : const SizedBox(width: double.infinity),
          ),
        ],
      ),
    );
  }
}

class _QuantityStepper extends StatelessWidget {
  final CartLineItem item;
  final CartController controller;

  const _QuantityStepper({required this.item, required this.controller});

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(4),
      decoration: BoxDecoration(
        color: AppColors.surfaceMuted,
        borderRadius: BorderRadius.circular(20),
        border: Border.all(color: AppColors.divider),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          _StepperButton(
            icon: Icons.remove_rounded,
            onTap: () => controller.decrementQty(item.id),
          ),
          SizedBox(
            width: 32,
            child: AnimatedSwitcher(
              duration: const Duration(milliseconds: 180),
              transitionBuilder: (child, animation) => ScaleTransition(
                scale: animation,
                child: FadeTransition(opacity: animation, child: child),
              ),
              child: Text(
                '${item.quantity}',
                key: ValueKey(item.quantity),
                textAlign: TextAlign.center,
                style: AppTextStyles.label.copyWith(fontSize: 14),
              ),
            ),
          ),
          _StepperButton(
            icon: Icons.add_rounded,
            onTap: () => controller.incrementQty(item.id),
          ),
        ],
      ),
    );
  }
}

class _StepperButton extends StatelessWidget {
  final IconData icon;
  final VoidCallback onTap;
  const _StepperButton({required this.icon, required this.onTap});

  @override
  Widget build(BuildContext context) {
    return Material(
      color: AppColors.surface,
      shape: const CircleBorder(),
      child: InkWell(
        customBorder: const CircleBorder(),
        onTap: onTap,
        child: SizedBox(
          width: 30,
          height: 30,
          child: Icon(icon, size: 17, color: AppColors.primary),
        ),
      ),
    );
  }
}

class _AvailableCouponsSheet extends StatelessWidget {
  final CartController controller;
  const _AvailableCouponsSheet({required this.controller});

  @override
  Widget build(BuildContext context) {
    return Container(
      constraints: BoxConstraints(
        maxHeight: MediaQuery.of(context).size.height * 0.7,
      ),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
      ),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          AppSizes.h12,
          Container(
            width: 40,
            height: 4,
            decoration: BoxDecoration(
              color: AppColors.divider,
              borderRadius: BorderRadius.circular(2),
            ),
          ),
          Padding(
            padding: const EdgeInsets.all(16),
            child: Text(
              'Available Offers',
              style: AppTextStyles.h2.copyWith(fontSize: 17),
            ),
          ),
          Flexible(
            child: Obx(() {
              if (controller.isLoadingCoupons.value) {
                return Padding(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 16,
                    vertical: 12,
                  ),
                  child: AppShimmer(
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      children: const [
                        ShimmerBox(
                          width: double.infinity,
                          height: 72,
                          borderRadius: 14,
                        ),
                        AppSizes.h10,
                        ShimmerBox(
                          width: double.infinity,
                          height: 72,
                          borderRadius: 14,
                        ),
                      ],
                    ),
                  ),
                );
              }
              if (controller.availableCoupons.isEmpty) {
                return Padding(
                  padding: EdgeInsets.symmetric(vertical: 40),
                  child: Center(
                    child: Text(
                      'No offers available right now',
                      style: TextStyle(color: AppColors.textSecondary),
                    ),
                  ),
                );
              }
              return ListView.separated(
                shrinkWrap: true,
                padding: const EdgeInsets.fromLTRB(16, 0, 16, 20),
                itemCount: controller.availableCoupons.length,
                separatorBuilder: (_, _) => AppSizes.h10,
                itemBuilder: (context, i) {
                  final coupon = controller.availableCoupons[i];
                  return Container(
                    padding: const EdgeInsets.all(14),
                    decoration: BoxDecoration(
                      color: AppColors.surfaceMuted,
                      borderRadius: BorderRadius.circular(
                        AppConstants.defaultRadius,
                      ),
                      border: Border.all(color: AppColors.divider),
                    ),
                    child: Row(
                      children: [
                        Container(
                          padding: const EdgeInsets.symmetric(
                            horizontal: 10,
                            vertical: 6,
                          ),
                          decoration: BoxDecoration(
                            color: AppColors.primary.withValues(alpha: 0.1),
                            borderRadius: BorderRadius.circular(8),
                          ),
                          child: Text(
                            coupon.code,
                            style: TextStyle(
                              fontWeight: FontWeight.w800,
                              color: AppColors.primary,
                              fontSize: 13,
                            ),
                          ),
                        ),
                        AppSizes.w12,
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                coupon.description?.isNotEmpty == true
                                    ? coupon.description!
                                    : (coupon.offerText?.isNotEmpty == true
                                          ? coupon.offerText!
                                          : (coupon.discountType
                                                    .toLowerCase()
                                                    .contains('percent')
                                                ? '${coupon.discountValue.toStringAsFixed(0)}% off'
                                                : '₹${coupon.discountValue.toStringAsFixed(0)} off')),
                                style: AppTextStyles.bodySmall,
                              ),
                              if (!coupon.eligible &&
                                  coupon.ineligibleReason != null) ...[
                                const SizedBox(height: 3),
                                Text(
                                  coupon.ineligibleReason!,
                                  style: TextStyle(
                                    fontSize: 11.5,
                                    color: AppColors.error,
                                  ),
                                ),
                              ],
                            ],
                          ),
                        ),
                        TextButton(
                          onPressed: coupon.eligible
                              ? () {
                                  Navigator.of(context).pop();
                                  controller.applySpecificCoupon(coupon.code);
                                }
                              : null,
                          child: Text('Apply'),
                        ),
                      ],
                    ),
                  );
                },
              );
            }),
          ),
        ],
      ),
    );
  }
}
