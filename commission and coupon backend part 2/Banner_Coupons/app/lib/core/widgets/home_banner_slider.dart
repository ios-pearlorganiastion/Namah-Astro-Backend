import '../constants/app_sizes.dart';
import 'dart:async';
import 'package:flutter/material.dart';
import 'package:get/get.dart';
import '../constants/app_colors.dart';
import '../constants/app_constants.dart';
import '../routes/app_routes.dart';
import '../theme/app_text_styles.dart';
import '../utils/banner_action.dart';
import '../../data/models/banner_model.dart';
import '../../data/repositories/shop_repository.dart';
import 'app_network_image.dart';
import 'app_shimmer.dart';

class HomeBannerSlider extends StatefulWidget {
  final RxList<BannerModel>? banners;
  final RxBool? isLoading;
  final double height;
  final EdgeInsetsGeometry? margin;

  const HomeBannerSlider({
    super.key,
    this.banners,
    this.isLoading,
    this.height = 168,
    this.margin,
  });

  @override
  State<HomeBannerSlider> createState() => _HomeBannerSliderState();
}

class _HomeBannerSliderState extends State<HomeBannerSlider> {
  late final PageController _pageController;
  final RxInt _currentIndex = 0.obs;
  Timer? _autoScrollTimer;

  static const List<LinearGradient> _gradients = [
    LinearGradient(
      colors: [Color(0xFF3D006E), Color(0xFF7128AF)],
      begin: Alignment.topLeft,
      end: Alignment.bottomRight,
    ),
    LinearGradient(
      colors: [Color(0xFF1C0D40), Color(0xFF5D29A0)],
      begin: Alignment.topLeft,
      end: Alignment.bottomRight,
    ),
    LinearGradient(
      colors: [Color(0xFF4A0E3A), Color(0xFF9B3A7A)],
      begin: Alignment.topLeft,
      end: Alignment.bottomRight,
    ),
    LinearGradient(
      colors: [Color(0xFF0D1B5E), Color(0xFF3D3494)],
      begin: Alignment.topLeft,
      end: Alignment.bottomRight,
    ),
  ];

  static const List<String> _badges = [
    '✨ SPECIAL OFFER',
    '🔮 FREE REPORT',
    '⭐ CONNECT NOW',
    '🌙 COSMIC SHOP',
  ];

  static final List<BannerModel> _mockBanners = [
    BannerModel(
      id: 'mock_1',
      imageUrl: '',
      title: 'First Chat at 50% OFF',
      subtitle: 'Connect with certified Vedic astrologers instantly',
      buttonText: 'Consult Now',
      deepLink: AppRoutes.experts,
    ),
    BannerModel(
      id: 'mock_2',
      imageUrl: '',
      title: 'Free Kundli & Horoscope',
      subtitle: 'Generate your accurate birth chart & cosmic report',
      buttonText: 'Check Kundli',
      deepLink: AppRoutes.kundliGeneration,
    ),
    BannerModel(
      id: 'mock_3',
      imageUrl: '',
      title: 'Cosmic Soulmate Match',
      subtitle: 'Find your astrological compatibility score today',
      buttonText: 'Match Now',
      deepLink: AppRoutes.matching,
    ),
    BannerModel(
      id: 'mock_4',
      imageUrl: '',
      title: 'Energized Gems & Puja',
      subtitle: 'Explore authentic cosmic products for positivity',
      buttonText: 'Visit Shop',
      deepLink: AppRoutes.shop,
    ),
  ];

  final RxList<BannerModel> _fetchedBanners = <BannerModel>[].obs;

  @override
  void initState() {
    super.initState();
    _pageController = PageController();
    if (widget.banners == null) {
      _fetchSelfBanners();
    }
    _startAutoScroll();
  }

  Future<void> _fetchSelfBanners() async {
    try {
      final list = await ShopRepositoryImpl().getBanners();
      _fetchedBanners.assignAll(list);
    } catch (_) {}
  }

  void _startAutoScroll() {
    _autoScrollTimer?.cancel();
    _autoScrollTimer = Timer.periodic(const Duration(seconds: 4), (timer) {
      if (!mounted || !_pageController.hasClients) return;
      final count = _activeBanners.length;
      if (count <= 1) return;
      final next = (_currentIndex.value + 1) % count;
      _pageController.animateToPage(
        next,
        duration: const Duration(milliseconds: 420),
        curve: Curves.easeOutCubic,
      );
    });
  }

  List<BannerModel> get _activeBanners {
    final list = widget.banners ?? _fetchedBanners;
    if (list.isNotEmpty) {
      return list;
    }
    return _mockBanners;
  }

  @override
  void dispose() {
    _autoScrollTimer?.cancel();
    _pageController.dispose();
    super.dispose();
  }

  void _onTap(BannerModel banner) => BannerAction.handle(banner);

  Widget _buildSliderContent(List<BannerModel> list) {
    return Container(
      margin: widget.margin,
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          SizedBox(
            height: widget.height,
            child: PageView.builder(
              controller: _pageController,
              itemCount: list.length,
              onPageChanged: (i) => _currentIndex.value = i,
              itemBuilder: (ctx, index) {
                final banner = list[index];
                final gradient = _gradients[index % _gradients.length];
                final badge = _badges[index % _badges.length];
                return _BannerCard(
                  banner: banner,
                  gradient: gradient,
                  badge: badge,
                  height: widget.height,
                  onTap: () => _onTap(banner),
                );
              },
            ),
          ),
          if (list.length > 1) ...[
            AppSizes.h12,
            Obx(
              () => Row(
                mainAxisAlignment: MainAxisAlignment.center,
                mainAxisSize: MainAxisSize.min,
                children: List.generate(list.length, (i) {
                  final selected = _currentIndex.value == i;
                  return GestureDetector(
                    onTap: () => _pageController.animateToPage(
                      i,
                      duration: const Duration(milliseconds: 350),
                      curve: Curves.easeOutCubic,
                    ),
                    behavior: HitTestBehavior.opaque,
                    child: Padding(
                      padding: const EdgeInsets.symmetric(horizontal: 3),
                      child: AnimatedContainer(
                        duration: const Duration(milliseconds: 320),
                        curve: Curves.easeOutCubic,
                        width: selected ? 20 : 6,
                        height: 6,
                        decoration: BoxDecoration(
                          borderRadius: BorderRadius.circular(3),
                          gradient: selected
                              ? LinearGradient(
                                  colors: [
                                    AppColors.primary,
                                    AppColors.primaryLight,
                                  ],
                                )
                              : null,
                          color: selected
                              ? null
                              : AppColors.primary.withValues(alpha: 0.20),
                          boxShadow: selected
                              ? [
                                  BoxShadow(
                                    color: AppColors.primary.withValues(
                                      alpha: 0.40,
                                    ),
                                    blurRadius: 6,
                                    offset: const Offset(0, 1),
                                  ),
                                ]
                              : null,
                        ),
                      ),
                    ),
                  );
                }),
              ),
            ),
          ],
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Obx(() {
      final list = (widget.banners ?? _fetchedBanners).toList();
      if (list.isEmpty && widget.isLoading?.value == true) {
        return Container(
          margin: widget.margin,
          child: AppShimmer(
            child: ShimmerBox(
              width: double.infinity,
              height: widget.height,
              borderRadius: 16,
            ),
          ),
        );
      }
      return _buildSliderContent(list.isNotEmpty ? list : _mockBanners);
    });
  }
}

class _BannerCard extends StatelessWidget {
  final BannerModel banner;
  final LinearGradient gradient;
  final String badge;
  final double height;
  final VoidCallback onTap;

  const _BannerCard({
    required this.banner,
    required this.gradient,
    required this.badge,
    required this.height,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    final bool hasImage = banner.imageUrl.trim().isNotEmpty;
    final bool hasTitle = banner.title?.trim().isNotEmpty == true;
    final bool hasSubtitle = banner.subtitle?.trim().isNotEmpty == true;
    final bool hasTitleOrSubtitle = hasTitle || hasSubtitle;

    return GestureDetector(
      onTap: onTap,
      child: Container(
        decoration: BoxDecoration(
          borderRadius: BorderRadius.circular(AppConstants.cardRadius),
          boxShadow: [
            BoxShadow(
              color: AppColors.primary.withValues(
                alpha: hasImage ? 0.12 : 0.22,
              ),
              blurRadius: hasImage ? 10 : 14,
              offset: const Offset(0, 4),
            ),
          ],
        ),
        child: ClipRRect(
          borderRadius: BorderRadius.circular(AppConstants.cardRadius),
          child: hasImage
              ? Stack(
                  fit: StackFit.expand,
                  children: [
                    AppNetworkImage(
                      imageUrl: banner.imageUrl,
                      fit: BoxFit.cover,
                      width: double.infinity,
                      height: height,
                    ),
                    if (hasTitleOrSubtitle)
                      Positioned.fill(
                        child: DecoratedBox(
                          decoration: BoxDecoration(
                            gradient: LinearGradient(
                              begin: Alignment.topCenter,
                              end: Alignment.bottomCenter,
                              colors: [
                                Colors.transparent,
                                Colors.black.withValues(alpha: 0.25),
                              ],
                              stops: const [0.70, 1.0],
                            ),
                          ),
                        ),
                      ),
                    if (badge.isNotEmpty)
                      Positioned(
                        top: 8,
                        left: 10,
                        child: _BadgeChip(label: badge),
                      ),
                    if (hasTitleOrSubtitle)
                      Positioned(
                        left: 8,
                        right: 8,
                        bottom: 8,
                        child: Container(
                          padding: const EdgeInsets.symmetric(
                            horizontal: 10,
                            vertical: 5.5,
                          ),
                          decoration: BoxDecoration(
                            color: const Color(
                              0xFF16082F,
                            ).withValues(alpha: 0.38),
                            borderRadius: BorderRadius.circular(10),
                            border: Border.all(
                              color: Colors.white.withValues(alpha: 0.22),
                              width: 0.7,
                            ),
                            boxShadow: [
                              BoxShadow(
                                color: Colors.black.withValues(alpha: 0.18),
                                blurRadius: 6,
                                offset: const Offset(0, 2),
                              ),
                            ],
                          ),
                          child: Row(
                            children: [
                              Container(
                                padding: const EdgeInsets.all(4),
                                decoration: BoxDecoration(
                                  shape: BoxShape.circle,
                                  color: AppColors.gold.withValues(alpha: 0.20),
                                ),
                                child: const Icon(
                                  Icons.auto_awesome,
                                  size: 11,
                                  color: AppColors.gold,
                                ),
                              ),
                              const SizedBox(width: 7),
                              Expanded(
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  mainAxisSize: MainAxisSize.min,
                                  children: [
                                    if (hasTitle)
                                      Text(
                                        banner.title!,
                                        maxLines: 1,
                                        overflow: TextOverflow.ellipsis,
                                        softWrap: false,
                                        style: TextStyle(
                                          color: Colors.white,
                                          fontSize: 12.5,
                                          fontWeight: FontWeight.w700,
                                          letterSpacing: 0.15,
                                          shadows: [
                                            Shadow(
                                              color: Colors.black.withValues(
                                                alpha: 0.65,
                                              ),
                                              blurRadius: 3,
                                              offset: const Offset(0, 1),
                                            ),
                                          ],
                                        ),
                                      ),
                                    if (hasSubtitle) ...[
                                      const SizedBox(height: 1),
                                      Text(
                                        banner.subtitle!,
                                        maxLines: 1,
                                        overflow: TextOverflow.ellipsis,
                                        softWrap: false,
                                        style: TextStyle(
                                          color: Colors.white.withValues(
                                            alpha: 0.90,
                                          ),
                                          fontSize: 10,
                                          fontWeight: FontWeight.w400,
                                          shadows: [
                                            Shadow(
                                              color: Colors.black.withValues(
                                                alpha: 0.65,
                                              ),
                                              blurRadius: 3,
                                              offset: const Offset(0, 1),
                                            ),
                                          ],
                                        ),
                                      ),
                                    ],
                                  ],
                                ),
                              ),
                              if (banner.buttonText?.isNotEmpty == true) ...[
                                const SizedBox(width: 6),
                                _CtaButton(
                                  label: banner.buttonText!,
                                  onTap: onTap,
                                ),
                              ],
                            ],
                          ),
                        ),
                      ),
                  ],
                )
              : Stack(
                  children: [
                    Positioned.fill(
                      child: Container(
                        decoration: BoxDecoration(gradient: gradient),
                        child: Stack(
                          children: [
                            Positioned(
                              right: -16,
                              bottom: -16,
                              child: Icon(
                                Icons.auto_awesome,
                                size: 130,
                                color: Colors.white.withValues(alpha: 0.07),
                              ),
                            ),
                            Positioned(
                              right: 50,
                              top: -8,
                              child: Icon(
                                Icons.brightness_3_rounded,
                                size: 68,
                                color: AppColors.gold.withValues(alpha: 0.10),
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                    Positioned.fill(
                      child: Padding(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 18,
                          vertical: 14,
                        ),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          mainAxisAlignment: MainAxisAlignment.spaceBetween,
                          children: [
                            _BadgeChip(label: badge),
                            Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                if (hasTitle)
                                  Text(
                                    banner.title!,
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis,
                                    style: const TextStyle(
                                      color: Colors.white,
                                      fontSize: 17,
                                      fontWeight: FontWeight.bold,
                                      letterSpacing: -0.2,
                                      height: 1.2,
                                    ),
                                  ),
                                if (hasSubtitle) ...[
                                  AppSizes.h3,
                                  Text(
                                    banner.subtitle!,
                                    maxLines: 2,
                                    overflow: TextOverflow.ellipsis,
                                    style: TextStyle(
                                      color: Colors.white.withValues(
                                        alpha: 0.85,
                                      ),
                                      fontSize: 12,
                                      height: 1.3,
                                    ),
                                  ),
                                ],
                              ],
                            ),
                            if (banner.buttonText?.isNotEmpty == true)
                              _CtaButton(
                                label: banner.buttonText!,
                                onTap: onTap,
                              ),
                          ],
                        ),
                      ),
                    ),
                  ],
                ),
        ),
      ),
    );
  }
}

class _BadgeChip extends StatelessWidget {
  final String label;
  const _BadgeChip({required this.label});

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 3.5),
      decoration: BoxDecoration(
        color: const Color(0xFF16082F).withValues(alpha: 0.40),
        borderRadius: BorderRadius.circular(10),
        border: Border.all(
          color: AppColors.gold.withValues(alpha: 0.45),
          width: 0.8,
        ),
        boxShadow: [
          BoxShadow(
            color: Colors.black.withValues(alpha: 0.20),
            blurRadius: 4,
            offset: const Offset(0, 1),
          ),
        ],
      ),
      child: Text(
        label,
        style: AppTextStyles.bodySmall.copyWith(
          color: AppColors.gold,
          fontSize: 9.5,
          fontWeight: FontWeight.bold,
          letterSpacing: 0.4,
        ),
      ),
    );
  }
}

class _CtaButton extends StatelessWidget {
  final String label;
  final VoidCallback onTap;
  const _CtaButton({required this.label, required this.onTap});

  @override
  Widget build(BuildContext context) {
    return Material(
      color: Colors.transparent,
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(16),
        child: Container(
          padding: const EdgeInsets.symmetric(horizontal: 11, vertical: 5),
          decoration: BoxDecoration(
            gradient: const LinearGradient(
              colors: [AppColors.gold, Color(0xFFE5A93C)],
            ),
            borderRadius: BorderRadius.circular(16),
            boxShadow: [
              BoxShadow(
                color: AppColors.gold.withValues(alpha: 0.35),
                blurRadius: 6,
                offset: const Offset(0, 2),
              ),
            ],
          ),
          child: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              Text(
                label,
                style: AppTextStyles.label.copyWith(
                  color: const Color(0xFF16082F),
                  fontSize: 10.5,
                  fontWeight: FontWeight.w800,
                  letterSpacing: 0.2,
                ),
              ),
              const SizedBox(width: 3.5),
              const Icon(
                Icons.arrow_forward_rounded,
                size: 10.5,
                color: Color(0xFF16082F),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
