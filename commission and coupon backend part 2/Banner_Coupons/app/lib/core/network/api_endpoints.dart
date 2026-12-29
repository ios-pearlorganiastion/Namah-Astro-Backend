import 'package:flutter_dotenv/flutter_dotenv.dart';

abstract class ApiEndpoints {
  ApiEndpoints._();

  static String get baseUrl => dotenv.isInitialized ? (dotenv.env['API_BASE_URL'] ?? '') : '';
  static const String updateFcmToken = '/api/user/update-fcm';

  // Auth Module
  static const String verifyFirebaseLogin = '/api/user/verify-otp';
  static const String sendOtp = '/api/user/send-otp';
  static const String verifyOtp = '/api/user/verify-otp';

  // User Profile Module
  static const String createProfile = '/api/user/profile/create-profile';
  static const String getProfile = '/api/user/profile/get-profile';
  static const String editProfile = '/api/user/profile/edit-profile';
  static const String deactivateAccount = '/api/user/deactivate-account';
  static const String deleteAccount = '/api/user/delete-account';

  static const String searchExperts = '/api/user/search-experts';
  // ==========================================
  // Banners Module
  // ==========================================
  static const String banners = '/api/banner/user-banners';
  static String bannerOffer(String bannerId) => '/api/banner/$bannerId/offer';

  // ==========================================
  // Astrologers Module
  // ==========================================
  static const String allAstrologers = '/api/user/all-partners';
  static const String topAstrologers = '/api/partner/top-astrologers';
  static const String searchAstrologers = '/api/astrologers/search';

  // ==========================================
  // Daily Horoscope Module
  // ==========================================
  static const String detailedHoroscope = '/api/match/detailed-horoscope';

  // ==========================================
  // Festivals Module
  // ==========================================
  static const String festivals = '/api/match/festivals';

  // ==========================================
  // Kundli & Matching Module
  // ==========================================
  static const String myKundli = '/api/kundli/my-kundli';
  static const String generateKundli = '/api/match/generate-kundali';
  static const String generateMyOwnKundli =
      '/api/match/generate-my-own-kundali';
  static const String matchmaking = '/api/match/check-compatibility';

  // ==========================================
  // Wallet Module
  // ==========================================
  static const String walletBalance = '/api/wallet/balance';
  static const String walletTransactions = '/api/wallet/transactions';
  static const String rechargeWallet = '/api/wallet/add-money';
  static const String walletCreateOrder = '/api/wallet/create-order';
  static const String walletVerifyPayment = '/api/wallet/verify-payment';
  static const String transactionHistory = '/api/user/transaction/history';
  static const String startWalletChat = '/api/wallet/start-chat';
  static const String endWalletChat = '/api/wallet/end-chat';

  // ==========================================
  // Notifications Module
  // ==========================================
  static const String notifications = '/api/notifications';

  // ==========================================
  // Cosmic Shop Module
  // ==========================================
  static const String shopProducts = '/api/product/all';
  static const String addToCart = '/api/user/cart/add';
  static const String getMyCart = '/api/user/cart';
  static const String updateCartItem = '/api/user/cart/update'; //quantity etc..
  static const String removeCartItem = '/api/user/cart/remove';
  static const String clearCart = '/api/user/cart/clear';
  static const String createOrder = '/api/order/orders';
  static const String myOrders = '/api/order/orders';
  static String orderById(String id) => '/api/order/orders/$id';
  static const String getAllCategories = '/api/product/categories';
  static const String getProductByCategoryId = '/api/product/products/category';
  static const String getProductById = '/api/product/product';
  static const String getFeaturedProducts = '/api/product/featured-products';
  static const String getLatestProduct = '/api/product/latest-products';
  static const String getRelatedProducts = '/api/product/related-products/:id';
  static const String applyCoupon = '/api/coupon/coupon/apply';
  static const String getCoupons = '/api/coupon/coupons';
  static const String firstCouponAvailable = '/api/user/first-coupon/available';
  static const String firstCouponApply = '/api/user/first-coupon/apply';
  // ==========================================
  // Product Search Module
  // ==========================================
  static const String searchProducts =
      '/api/product/search-products'; // ?keyword=

  // ==========================================
  // Shipping / Address Module
  // ==========================================
  static const String addShippingAddress = '/api/shipping/add'; // POST
  static const String getMyAddresses = '/api/shipping/get-my-adddresses'; // GET
  static String shippingAddressById(String id) =>
      '/api/shipping/$id'; // GET, PUT, DELETE

  // ==========================================
  // Bookings Module
  // ==========================================
  static const String scheduleBooking = '/api/bookings/schedule';
  static const String cancelBooking = '/api/bookings/user/cancel';
  static const String rescheduleBooking = '/api/bookings/user/reschedule';
  static const String myBookings = '/api/bookings/user/my-bookings';

  // ==========================================
  // Agora / Live Module
  // ==========================================
  static const String liveAstrologers = '/api/agora/active-sessions';
  static const String joinLive = '/api/agora/join';
  static const String likeLive = '/api/agora/like';
  static const String viewerCount = '/api/agora/viewer-count';

  // Articles / Cosmic Insights
  static const String articleList = '/api/article/list';
  static const String articleDetail = '/api/article/detail'; // + /:slug
  static const String articleRelated =
      '/api/article/related'; // ?category=&currentId=
  static const String articleCategories = '/api/article/categories';
  static const String articleFeatured = '/api/article/featured';
  static const String articleSubscribe =
      '/api/article/subscribe'; // POST {email}

  // Pooja / Rituals
  static const String rituals = '/api/rituals/rituals';
  static const String searchRituals = '/api/rituals/rituals/search';
  static String ritualDetail(String id) => '/api/rituals/rituals/detail/$id';
  static const String availableRitualPartners =
      '/api/rituals/rituals/available-pandits';
  static const String bookRitual = '/api/rituals/rituals/book';
  static const String ritualPaymentCreateOrder =
      '/api/rituals/rituals/payment/create-order';
  static const String ritualPaymentVerify =
      '/api/rituals/rituals/payment/verify';
  static const String myRitualBookings =
      '/api/rituals/rituals/my-bookings'; // NEW

  //Call using Exhotel
  static const String initiateCall = '/api/call/initiate-call';
  static String callStatus(String bookingId) => '/api/call/status/$bookingId';
  static const String terminateCall = '/api/call/terminateCall';

  // ==========================================
  // Instant Chat/Call Session Module
  // ==========================================
  static const String instantSessionRequest =
      '/api/session/user/request'; // POST {partnerId, type, durationMinutes}
  static String instantSessionStatus(String requestId) =>
      '/api/session/user/request-status/$requestId'; // GET
  static const String instantSessionCancel =
      '/api/session/user/cancel'; // POST {requestId}

  // ==========================================
  // Live Gifts Module
  // ==========================================
  static const String sendLiveGift =
      '/api/gift/send-live-gifts'; // POST {giftId, sessionId}
  static const String getActiveGifts = '/api/gift/get-active-gifts'; // GET
  static String getGiftById(String id) =>
      '/api/gift/activeGift-by-id/$id'; // GET
  static const String giftHistory = '/api/gift/my-gift-history'; // GET

  //Words restriction in chat
  static const String restrictKeyword =
      '/api/admin/restrictKeyword/keyWordsforChat';

  static const String initiateVideoCall = '/api/video/call/initiate';
  static const String joinVideoCall = '/api/video/call/join-call';
  static const String terminateVideoCall = '/api/video/call/terminate';
  static const String settleVideoCall = '/api/video/call/settle';

  // ==========================================
  // Video Blogs Module
  // ==========================================
  static const String videoBlogs = '/api/video-blogs/user/all';

  static const String submitConsultationRating =
      '/api/consultation-rating/submit';
  static String partnerOverallRating(String partnerId) =>
      '/api/consultation-rating/partner/$partnerId/overall';
}
