import 'package:astrouser_narhari/core/network/api_client.dart';
import 'package:astrouser_narhari/core/network/api_endpoints.dart';
import '../models/banner_model.dart';

class BannerOfferRepository {
  final ApiClient _client = ApiClient.instance;

  Future<BannerOfferDetails> getOffer(String bannerId) async {
    final body = await _client.get(ApiEndpoints.bannerOffer(bannerId));
    if (body['success'] == false) {
      throw ApiException(
        (body['message'] ?? 'This offer is no longer available.').toString(),
      );
    }
    final data = body['data'];
    if (data is Map<String, dynamic>) {
      return BannerOfferDetails.fromJson(data);
    }
    throw ApiException('This offer is no longer available.');
  }
}
