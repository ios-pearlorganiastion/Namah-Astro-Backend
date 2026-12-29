class CouponModel {
  final String code;
  final String? title;
  final String? description;
  final String discountType;
  final double discountValue;
  final double? maxDiscount;
  final double? minOrderValue;
  final String? offerText;
  final List<String> criteria;
  final bool eligible;
  final String? ineligibleReason;
  final double discountPreview;

  const CouponModel({
    required this.code,
    this.title,
    this.description,
    required this.discountType,
    required this.discountValue,
    this.maxDiscount,
    this.minOrderValue,
    this.offerText,
    this.criteria = const [],
    this.eligible = true,
    this.ineligibleReason,
    this.discountPreview = 0,
  });

  double discountFor(double subtotal) {
    double raw;
    if (discountType.toLowerCase().contains('percent') || discountType == '%') {
      raw = subtotal * (discountValue / 100);
    } else {
      raw = discountValue;
    }
    if (maxDiscount != null && raw > maxDiscount!) raw = maxDiscount!;
    if (raw > subtotal) raw = subtotal;
    if (raw < 0) raw = 0;
    return raw;
  }

  factory CouponModel.fromJson(Map<String, dynamic> json) {
    final max = json['maxDiscount'] ?? json['maximumDiscount'];
    final min = json['minOrderValue'] ?? json['minimumOrderAmount'];
    final maxValue = max != null ? _toDouble(max) : 0.0;
    final minValue = min != null ? _toDouble(min) : 0.0;

    return CouponModel(
      code: (json['code'] ?? '').toString(),
      title: json['title']?.toString(),
      description: json['description']?.toString(),
      discountType:
          (json['discountType'] ??
                  json['type'] ??
                  (json.containsKey('percentage') ? 'percentage' : 'flat'))
              .toString(),
      discountValue: _toDouble(
        json['discountValue'] ??
            json['discount'] ??
            json['percentage'] ??
            json['amount'] ??
            0,
      ),
      maxDiscount: maxValue > 0 ? maxValue : null,
      minOrderValue: minValue > 0 ? minValue : null,
      offerText: json['offerText']?.toString(),
      criteria: json['criteria'] is List
          ? (json['criteria'] as List).map((e) => e.toString()).toList()
          : const [],
      eligible: json['eligible'] as bool? ?? true,
      ineligibleReason: json['ineligibleReason']?.toString(),
      discountPreview: _toDouble(json['discountPreview']),
    );
  }

  static double _toDouble(dynamic v) {
    if (v == null) return 0;
    if (v is num) return v.toDouble();
    return double.tryParse(v.toString()) ?? 0;
  }
}
