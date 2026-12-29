import 'package:get/get.dart';
import '../../../data/models/banner_model.dart';
import '../../../data/models/product_model.dart';
import '../../../data/models/product_category_model.dart';
import '../../../data/repositories/shop_repository.dart';

class ShopController extends GetxController {
  final RxInt cartItemCount = 0.obs;

  final Rxn<String> selectedCategoryId = Rxn<String>();

  final isLoading = false.obs;
  final isCategoryLoading = false.obs;
  final hasError = false.obs;
  final isLoadingMore = false.obs;
  final hasMoreProducts = false.obs;
  final loadMoreError = false.obs;

  final RxList<ProductCategoryModel> categories = <ProductCategoryModel>[].obs;
  final RxList<BannerModel> banners = <BannerModel>[].obs;
  final RxList<ProductModel> allGoods = <ProductModel>[].obs;
  final RxList<ProductModel> topPicks = <ProductModel>[].obs;

  final ShopRepository _shopRepository = ShopRepositoryImpl();

  static const _categoriesTtl = Duration(hours: 24);
  DateTime? _categoriesLastFetched;

  @override
  void onInit() {
    super.onInit();
    final args = Get.arguments;
    if (args is Map && args['categoryId'] is String) {
      selectedCategoryId.value = args['categoryId'] as String;
    }
  }

  @override
  void onReady() {
    super.onReady();
    loadShopData();
  }

  /// Incremented on every product-list request so a slow, older response can
  /// never overwrite the result of a newer one (fast category taps / refresh).
  int _productRequestId = 0;

  static const int _pageSize = 12;
  int _productPage = 1;

  Future<PaginatedProducts> _fetchProducts(
    String? categoryId, {
    int page = 1,
    bool forceRefresh = false,
  }) {
    return _shopRepository.getProductsPage(
      page: page,
      limit: _pageSize,
      categoryId: categoryId,
      forceRefresh: forceRefresh,
    );
  }

  void _applyFirstPage(PaginatedProducts page) {
    _productPage = 1;
    hasMoreProducts.value = page.hasNextPage;
    loadMoreError.value = false;
    isLoadingMore.value = false;
    allGoods.assignAll(page.products);
  }

  Future<void> loadMoreProducts() async {
    if (isLoading.value ||
        isCategoryLoading.value ||
        isLoadingMore.value ||
        loadMoreError.value ||
        !hasMoreProducts.value) {
      return;
    }
    final requestId = _productRequestId;
    isLoadingMore.value = true;
    try {
      final page = await _fetchProducts(
        selectedCategoryId.value,
        page: _productPage + 1,
      );
      if (requestId != _productRequestId) return;
      _productPage += 1;
      final known = allGoods.map((p) => p.id).toSet();
      allGoods.addAll(page.products.where((p) => known.add(p.id)));
      hasMoreProducts.value = page.hasNextPage && page.products.isNotEmpty;
    } catch (_) {
      if (requestId == _productRequestId) loadMoreError.value = true;
    } finally {
      if (requestId == _productRequestId) isLoadingMore.value = false;
    }
  }

  Future<void> retryLoadMoreProducts() {
    loadMoreError.value = false;
    return loadMoreProducts();
  }

  Future<void> loadShopData({
    bool forceRefreshCategories = false,
    bool forceRefresh = false,
  }) async {
    // Only show the full-screen skeleton on first load; on refresh keep the
    // existing content visible so the screen doesn't flash.
    isLoading.value = allGoods.isEmpty;
    hasError.value = false;
    final requestId = ++_productRequestId;
    final categoryId = selectedCategoryId.value;
    try {
      final needsCategoryFetch =
          forceRefresh ||
          forceRefreshCategories ||
          _categoriesLastFetched == null ||
          DateTime.now().difference(_categoriesLastFetched!) > _categoriesTtl;

      final bannersFuture = _shopRepository.getBanners(
        forceRefresh: forceRefresh,
      );
      final productsFuture = _fetchProducts(
        categoryId,
        forceRefresh: forceRefresh,
      ).then<PaginatedProducts?>((page) => page).catchError((_) => null);
      final featuredFuture = _shopRepository.getFeaturedProducts(
        forceRefresh: forceRefresh,
      );
      final categoriesFuture = needsCategoryFetch
          ? _shopRepository.getCategories(forceRefresh: forceRefresh)
          : null;

      final results = await Future.wait<Object?>([
        bannersFuture,
        productsFuture,
        featuredFuture,
        if (categoriesFuture != null) categoriesFuture,
      ]);

      banners.assignAll(results[0] as List<BannerModel>);
      // Ignore stale product results if the user changed category meanwhile.
      if (requestId == _productRequestId) {
        final firstPage = results[1] as PaginatedProducts?;
        if (firstPage != null) {
          _applyFirstPage(firstPage);
        } else {
          hasError.value = allGoods.isEmpty;
        }
      }
      topPicks.assignAll((results[2] as List<ProductModel>).take(2).toList());

      if (categoriesFuture != null) {
        categories.assignAll(results[3] as List<ProductCategoryModel>);
        _categoriesLastFetched = DateTime.now();
      }
    } catch (_) {
      hasError.value = allGoods.isEmpty;
    } finally {
      isLoading.value = false;
      if (requestId == _productRequestId) isCategoryLoading.value = false;
    }
  }

  /// Pull-to-refresh: bypasses the local cache so price / stock are current,
  /// and keeps the currently selected category.
  Future<void> refreshShop() => loadShopData(forceRefresh: true);

  Future<void> selectCategory(String? categoryId) async {
    if (selectedCategoryId.value == categoryId) return;
    selectedCategoryId.value = categoryId;
    final requestId = ++_productRequestId;
    isCategoryLoading.value = true;
    hasError.value = false;
    try {
      final page = await _fetchProducts(categoryId);
      if (requestId != _productRequestId) return; // newer request in flight
      _applyFirstPage(page);
    } catch (_) {
      if (requestId == _productRequestId) hasError.value = true;
    } finally {
      if (requestId == _productRequestId) {
        isCategoryLoading.value = false;
      }
    }
  }
}
