class BannerOffer {
  final String kind;
  final String code;
  final String title;
  final String description;
  final String offerText;
  final List<String> criteria;
  final DateTime? validTill;
  final double? amount;

  const BannerOffer({
    required this.kind,
    required this.code,
    required this.title,
    this.description = '',
    this.offerText = '',
    this.criteria = const [],
    this.validTill,
    this.amount,
  });

  bool get isConsultation => kind == 'consultation';

  factory BannerOffer.fromJson(Map<String, dynamic> json) {
    final amount = json['amount'];
    return BannerOffer(
      kind: json['kind']?.toString() ?? 'shop',
      code: json['code']?.toString() ?? '',
      title: json['title']?.toString() ?? '',
      description: json['description']?.toString() ?? '',
      offerText: json['offerText']?.toString() ?? '',
      criteria: json['criteria'] is List
          ? (json['criteria'] as List).map((e) => e.toString()).toList()
          : const [],
      validTill: DateTime.tryParse(json['validTill']?.toString() ?? '')
          ?.toLocal(),
      amount: amount is num ? amount.toDouble() : double.tryParse('$amount'),
    );
  }
}

class BannerOfferDetails {
  final BannerOffer offer;
  final bool eligible;
  final String? reason;
  final double discountPreview;
  final bool cartHasItems;

  const BannerOfferDetails({
    required this.offer,
    required this.eligible,
    this.reason,
    this.discountPreview = 0,
    this.cartHasItems = false,
  });

  factory BannerOfferDetails.fromJson(Map<String, dynamic> json) {
    final eligibility =
        (json['eligibility'] as Map?)?.cast<String, dynamic>() ?? const {};
    final preview = eligibility['discountPreview'];
    return BannerOfferDetails(
      offer: BannerOffer.fromJson(
        (json['coupon'] as Map).cast<String, dynamic>(),
      ),
      eligible: eligibility['eligible'] as bool? ?? false,
      reason: eligibility['reason']?.toString(),
      discountPreview: preview is num ? preview.toDouble() : 0,
      cartHasItems: eligibility['cartHasItems'] as bool? ?? false,
    );
  }
}

class BannerModel {
  final String id;
  final String imageUrl;
  final String? title;
  final String? subtitle;
  final String? deepLink;
  final String? buttonText;
  final String? bannerType; // 'popup', 'category', etc.
  final String? redirectType;
  final String? redirectUrl;
  final String? redirectId;
  final String? screen;
  final BannerOffer? coupon;
  final bool isActive;

  BannerModel({
    required this.id,
    required this.imageUrl,
    this.title,
    this.subtitle,
    this.deepLink,
    this.buttonText,
    this.bannerType,
    this.redirectType,
    this.redirectUrl,
    this.redirectId,
    this.screen,
    this.coupon,
    this.isActive = true,
  });

  factory BannerModel.fromJson(Map<String, dynamic> json) {
    // API returns `_id`, not `id`
    final id = json['_id']?.toString() ?? json['id']?.toString() ?? '';

    // Resolve redirect: prefer explicit redirectUrl, then fall back to deepLink/redirectValue
    final redirectUrl =
        json['redirectUrl']?.toString().trim().isNotEmpty == true
            ? json['redirectUrl']!.toString().trim()
            : json['redirectValue']?.toString();

    final redirectType = json['redirectType']?.toString();
    final rawButton = json['buttonText']?.toString().trim() ?? '';
    final subtitle = json['subtitle']?.toString().trim();

    return BannerModel(
      id: id,
      imageUrl: json['image']?.toString() ?? '',
      title: json['title']?.toString(),
      subtitle: subtitle == null || subtitle.isEmpty ? null : subtitle,
      deepLink: redirectUrl,
      buttonText: rawButton.isNotEmpty
          ? rawButton
          : (redirectType == 'coupon' ? 'Claim offer' : 'Explore'),
      bannerType: json['type']?.toString(),
      redirectType: redirectType,
      redirectUrl: redirectUrl,
      redirectId: json['redirectId']?.toString(),
      screen: json['screen']?.toString(),
      coupon: json['coupon'] is Map
          ? BannerOffer.fromJson((json['coupon'] as Map).cast<String, dynamic>())
          : null,
      isActive: json['isActive'] as bool? ?? true,
    );
  }
}
