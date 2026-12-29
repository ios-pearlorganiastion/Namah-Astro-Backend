import 'package:astrouser_narhari/core/constants/app_colors.dart';
import 'package:astrouser_narhari/core/network/api_client.dart';
import 'package:astrouser_narhari/core/routes/app_routes.dart';
import 'package:astrouser_narhari/core/widgets/app_toast.dart';
import 'package:astrouser_narhari/data/models/banner_model.dart';
import 'package:astrouser_narhari/data/repositories/banner_offer_repository.dart';
import 'package:astrouser_narhari/data/repositories/first_coupon_repository.dart';
import 'package:astrouser_narhari/data/services/pending_coupon.dart';
import 'package:astrouser_narhari/features/wallet/controllers/wallet_controller.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:get/get.dart';
import 'package:intl/intl.dart';

class BannerOfferSheet extends StatefulWidget {
  const BannerOfferSheet({super.key, required this.banner});

  final BannerModel banner;

  static Future<void> show(BannerModel banner) {
    return Get.bottomSheet(
      BannerOfferSheet(banner: banner),
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
    );
  }

  @override
  State<BannerOfferSheet> createState() => _BannerOfferSheetState();
}

class _BannerOfferSheetState extends State<BannerOfferSheet> {
  final BannerOfferRepository _repository = BannerOfferRepository();

  BannerOfferDetails? _details;
  String? _error;
  bool _loading = true;
  bool _submitting = false;

  bool _isGuest = false;

  BannerOffer get _offer => _details?.offer ?? widget.banner.coupon!;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final details = await _repository.getOffer(widget.banner.id);
      if (!mounted) return;
      setState(() {
        _details = details;
        _loading = false;
      });
    } on ApiException catch (e) {
      if (!mounted) return;
      final guestBlocked = RegExp(
        r'guest|log ?in|sign ?in',
        caseSensitive: false,
      ).hasMatch(e.message);
      setState(() {
        _isGuest = guestBlocked;
        _error = guestBlocked ? null : e.message;
        _loading = false;
      });
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _error = 'Could not load this offer. Please try again.';
        _loading = false;
      });
    }
  }

  Future<void> _primaryAction() async {
    if (_isGuest) {
      Get.back();
      Get.toNamed(AppRoutes.login);
      return;
    }
    final details = _details;
    if (details == null || !details.eligible || _submitting) return;

    if (details.offer.isConsultation) {
      await _claimGift(details.offer);
    } else {
      await PendingCoupon.save(details.offer.code);
      Get.back();
      AppToast.success(
        '${details.offer.code} will be applied when you open your cart.',
        title: 'Offer saved',
      );
      Get.toNamed(details.cartHasItems ? AppRoutes.cart : AppRoutes.shop);
    }
  }

  Future<void> _claimGift(BannerOffer offer) async {
    setState(() => _submitting = true);
    try {
      await FirstCouponRepositoryImpl().applyFirstCoupon(offer.code);
      if (Get.isRegistered<WalletController>()) {
        await Get.find<WalletController>().refreshWallet();
      }
      Get.back();
      AppToast.success(
        '${offer.offerText.isNotEmpty ? offer.offerText : offer.title} - enjoy your consultation!',
        title: 'Gift claimed',
      );
    } on ApiException catch (e) {
      AppToast.error(e.message, title: 'Claim failed');
    } catch (_) {
      AppToast.error('Could not claim this gift. Please try again.');
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  String _ctaLabel() {
    if (_isGuest) return 'Sign in to claim';
    final details = _details;
    if (details == null) return 'Close';
    if (!details.eligible) return 'Not eligible';
    if (details.offer.isConsultation) {
      return _submitting ? 'Claiming...' : 'Claim now';
    }
    return details.cartHasItems ? 'Apply in cart' : 'Shop & apply';
  }

  bool get _ctaEnabled {
    if (_isGuest) return true;
    final details = _details;
    return details != null && details.eligible && !_submitting;
  }

  @override
  Widget build(BuildContext context) {
    final offer = _offer;
    final bottomInset = MediaQuery.of(context).padding.bottom;
    return Container(
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: const BorderRadius.vertical(top: Radius.circular(24)),
      ),
      child: SafeArea(
        top: false,
        child: SingleChildScrollView(
          padding: EdgeInsets.fromLTRB(20, 12, 20, 20 + (bottomInset > 0 ? 0 : 4)),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Center(
                child: Container(
                  width: 42,
                  height: 4,
                  decoration: BoxDecoration(
                    color: AppColors.divider,
                    borderRadius: BorderRadius.circular(2),
                  ),
                ),
              ),
              const SizedBox(height: 16),
              _OfferHeader(offer: offer),
              const SizedBox(height: 16),
              if (offer.description.isNotEmpty) ...[
                Text(
                  offer.description,
                  style: TextStyle(
                    fontSize: 14,
                    height: 1.4,
                    color: AppColors.textSecondary,
                  ),
                ),
                const SizedBox(height: 14),
              ],
              ...offer.criteria.map(_CriteriaRow.new),
              if (offer.validTill != null) ...[
                const SizedBox(height: 4),
                _CriteriaRow(
                  'Valid till ${DateFormat('d MMM yyyy').format(offer.validTill!)}',
                  icon: Icons.schedule_rounded,
                ),
              ],
              const SizedBox(height: 14),
              _statusBox(),
              const SizedBox(height: 16),
              SizedBox(
                height: 50,
                child: ElevatedButton(
                  onPressed: _loading
                      ? null
                      : (_error != null
                            ? () => Get.back()
                            : (_ctaEnabled ? () => _primaryAction() : null)),
                  style: ElevatedButton.styleFrom(
                    backgroundColor: AppColors.primary,
                    foregroundColor: Colors.white,
                    disabledBackgroundColor: AppColors.surfaceMuted,
                    disabledForegroundColor: AppColors.textSecondary,
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(14),
                    ),
                  ),
                  child: _submitting
                      ? const SizedBox(
                          width: 20,
                          height: 20,
                          child: CircularProgressIndicator(
                            strokeWidth: 2,
                            color: Colors.white,
                          ),
                        )
                      : Text(
                          _error != null ? 'Close' : _ctaLabel(),
                          style: const TextStyle(
                            fontSize: 15,
                            fontWeight: FontWeight.w700,
                          ),
                        ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _statusBox() {
    if (_loading) {
      return const Padding(
        padding: EdgeInsets.symmetric(vertical: 8),
        child: Center(
          child: SizedBox(
            width: 22,
            height: 22,
            child: CircularProgressIndicator(strokeWidth: 2),
          ),
        ),
      );
    }

    if (_error != null) {
      return _notice(_error!, AppColors.error, Icons.error_outline_rounded);
    }

    if (_isGuest) {
      return _notice(
        'Sign in to check your eligibility and claim this offer.',
        AppColors.primary,
        Icons.lock_outline_rounded,
      );
    }

    final details = _details;
    if (details == null) return const SizedBox.shrink();

    if (!details.eligible) {
      return _notice(
        details.reason ?? 'You are not eligible for this offer.',
        AppColors.error,
        Icons.info_outline_rounded,
      );
    }

    if (details.offer.isConsultation) {
      return _notice(
        'You are eligible. The credit is added to your wallet instantly.',
        AppColors.success,
        Icons.check_circle_outline_rounded,
      );
    }

    final text = details.discountPreview > 0
        ? 'You are eligible. You would save ₹${details.discountPreview.toStringAsFixed(details.discountPreview.truncateToDouble() == details.discountPreview ? 0 : 2)} on your current cart.'
        : 'You are eligible. The discount is applied automatically at your cart.';
    return _notice(text, AppColors.success, Icons.check_circle_outline_rounded);
  }

  Widget _notice(String text, Color color, IconData icon) {
    return Container(
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: color.withValues(alpha: 0.1),
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: color.withValues(alpha: 0.3)),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Icon(icon, size: 20, color: color),
          const SizedBox(width: 10),
          Expanded(
            child: Text(
              text,
              style: TextStyle(fontSize: 13, height: 1.35, color: color),
            ),
          ),
        ],
      ),
    );
  }
}

class _OfferHeader extends StatelessWidget {
  const _OfferHeader({required this.offer});

  final BannerOffer offer;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(18),
      decoration: BoxDecoration(
        gradient: AppColors.cosmicGradient,
        borderRadius: BorderRadius.circular(18),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            offer.title,
            style: const TextStyle(
              color: Colors.white,
              fontSize: 20,
              fontWeight: FontWeight.w800,
            ),
          ),
          if (offer.offerText.isNotEmpty) ...[
            const SizedBox(height: 4),
            Text(
              offer.offerText,
              style: const TextStyle(color: Colors.white70, fontSize: 14),
            ),
          ],
          const SizedBox(height: 14),
          GestureDetector(
            onTap: () {
              Clipboard.setData(ClipboardData(text: offer.code));
              AppToast.info('Code ${offer.code} copied');
            },
            child: Container(
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
              decoration: BoxDecoration(
                color: Colors.white.withValues(alpha: 0.16),
                borderRadius: BorderRadius.circular(10),
                border: Border.all(color: AppColors.accentSoft),
              ),
              child: Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Text(
                    offer.code,
                    style: const TextStyle(
                      color: Colors.white,
                      fontWeight: FontWeight.w800,
                      letterSpacing: 1.2,
                    ),
                  ),
                  const SizedBox(width: 8),
                  const Icon(Icons.copy_rounded, size: 16, color: Colors.white),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _CriteriaRow extends StatelessWidget {
  const _CriteriaRow(this.text, {this.icon = Icons.check_rounded});

  final String text;
  final IconData icon;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 6),
      child: Row(
        children: [
          Icon(icon, size: 18, color: AppColors.primary),
          const SizedBox(width: 8),
          Expanded(
            child: Text(
              text,
              style: TextStyle(fontSize: 13.5, color: AppColors.textPrimary),
            ),
          ),
        ],
      ),
    );
  }
}
