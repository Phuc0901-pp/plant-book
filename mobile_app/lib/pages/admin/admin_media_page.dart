import 'dart:ui';

import 'package:flutter/material.dart';
import '../../components/admin/admin_ui_kit.dart';
import '../../components/loading_indicator.dart';
import '../../core/theme/admin_design_tokens.dart';
import '../../services/api_service.dart';

class AdminMediaPage extends StatefulWidget {
  const AdminMediaPage({super.key});

  @override
  State<AdminMediaPage> createState() => _AdminMediaPageState();
}

class _AdminMediaPageState extends State<AdminMediaPage> {
  final ApiService _apiService = ApiService();
  final TextEditingController _searchController = TextEditingController();

  bool _isLoading = true;
  String? _errorMessage;
  int _selectedFilter = 0;
  String _searchQuery = '';
  List<Map<String, dynamic>> _mediaItems = [];

  static const List<String> _filters = ['Tất cả', 'Hình ảnh', 'Video'];

  @override
  void initState() {
    super.initState();
    _loadMedia();
  }

  @override
  void dispose() {
    _searchController.dispose();
    super.dispose();
  }

  Future<void> _loadMedia() async {
    setState(() {
      _isLoading = true;
      _errorMessage = null;
    });
    try {
      final items = await _apiService.fetchAllPlantMedia();
      if (!mounted) return;
      setState(() {
        _mediaItems = items;
        _isLoading = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _errorMessage = 'Không thể tải thư viện media thực địa. Vui lòng thử lại.';
        _isLoading = false;
      });
    }
  }

  bool _isVideoItem(Map<String, dynamic> item) {
    final type = (item['media_type'] ?? '').toString().trim().toLowerCase();
    if (type == 'video') return true;
    if (type == 'image') return false;
    final rawUrl = (item['url'] ?? item['file_url'] ?? '').toString().toLowerCase();
    return rawUrl.endsWith('.mp4') ||
        rawUrl.endsWith('.mov') ||
        rawUrl.endsWith('.webm');
  }

  String _formatDate(dynamic rawDate) {
    final str = (rawDate ?? '').toString().trim();
    if (str.isEmpty) return '—';
    final dt = DateTime.tryParse(str);
    if (dt == null) return str.length >= 10 ? str.substring(0, 10) : str;
    final local = dt.toLocal();
    final dd = local.day.toString().padLeft(2, '0');
    final mm = local.month.toString().padLeft(2, '0');
    final yyyy = local.year.toString();
    return '$dd/$mm/$yyyy';
  }

  String _extractFileName(String rawUrl) {
    if (rawUrl.isEmpty) return 'Tệp video thực địa';
    final uri = Uri.tryParse(rawUrl);
    if (uri != null && uri.pathSegments.isNotEmpty) {
      return uri.pathSegments.last;
    }
    return rawUrl.split('/').last;
  }

  List<Map<String, dynamic>> get _filteredItems {
    return _mediaItems.where((item) {
      final isVideo = _isVideoItem(item);
      if (_selectedFilter == 1 && isVideo) return false;
      if (_selectedFilter == 2 && !isVideo) return false;

      if (_searchQuery.isEmpty) return true;
      final treeCode = (item['tree_code'] ?? '').toString().toLowerCase();
      final farmName = (item['farm_name'] ?? '').toString().toLowerCase();
      final caption = (item['caption'] ?? '').toString().toLowerCase();
      final plantType = (item['plant_type'] ?? '').toString().toLowerCase();
      return treeCode.contains(_searchQuery) ||
          farmName.contains(_searchQuery) ||
          caption.contains(_searchQuery) ||
          plantType.contains(_searchQuery);
    }).toList();
  }

  void _openPreview(Map<String, dynamic> item) {
    final bool isVideo = _isVideoItem(item);
    final String rawUrl = (item['url'] ?? item['file_url'] ?? '').toString();
    final String resolvedUrl = _apiService.resolveMediaUrl(rawUrl);
    final String caption = (item['caption'] ?? '').toString().trim();
    final String treeCode = (item['tree_code'] ?? '—').toString();
    final String plantType = (item['plant_type'] ?? '—').toString();
    final String farmName = (item['farm_name'] ?? '—').toString();
    final String ownerName = (item['owner_name'] ?? '—').toString();
    final String uploadedAt = _formatDate(item['uploaded_at']);

    showDialog<void>(
      context: context,
      builder: (ctx) => Dialog(
        backgroundColor: AdminTokens.surface,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(AdminTokens.rXl),
        ),
        child: SingleChildScrollView(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              ClipRRect(
                borderRadius: const BorderRadius.vertical(
                  top: Radius.circular(AdminTokens.rXl),
                ),
                child: AspectRatio(
                  aspectRatio: 4 / 3,
                  child: isVideo
                      ? _buildVideoThumbnail(
                          resolvedUrl,
                          caption: caption,
                          large: true,
                        )
                      : resolvedUrl.isEmpty
                          ? _buildBrokenImagePlaceholder(large: true)
                          : InteractiveViewer(
                              minScale: 1.0,
                              maxScale: 4.0,
                              child: AdminMediaImage(
                                url: resolvedUrl,
                                fit: BoxFit.contain,
                                errorWidget: _buildBrokenImagePlaceholder(
                                  large: true,
                                ),
                              ),
                            ),
                ),
              ),
              Padding(
                padding: const EdgeInsets.all(AdminTokens.sp16),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        LucianStatusPill(
                          label: isVideo ? 'Video' : 'Ảnh thực địa',
                          icon: isVideo
                              ? Icons.videocam_rounded
                              : Icons.photo_rounded,
                          color: isVideo ? AdminTokens.info : AdminTokens.brandDark,
                          backgroundColor:
                              isVideo ? AdminTokens.infoSoft : AdminTokens.brandSoft,
                          borderColor: isVideo
                              ? AdminTokens.infoBorder
                              : AdminTokens.brandBorder,
                        ),
                        const Spacer(),
                        Text(
                          uploadedAt,
                          style: const TextStyle(
                            fontSize: 12,
                            fontWeight: FontWeight.w600,
                            color: AdminTokens.inkSubtle,
                            fontFeatures: [FontFeature.tabularFigures()],
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: AdminTokens.sp12),
                    Text(
                      caption.isNotEmpty
                          ? caption
                          : (isVideo ? 'Video thực địa cây trồng' : 'Ảnh thực địa cây trồng'),
                      style: const TextStyle(
                        fontWeight: FontWeight.w700,
                        fontSize: 15,
                        color: AdminTokens.ink,
                        height: 1.3,
                      ),
                    ),
                    const SizedBox(height: AdminTokens.sp12),
                    _buildMetadataRow('Mã cây', treeCode),
                    _buildMetadataRow('Loại cây', plantType),
                    _buildMetadataRow('Trang trại', farmName),
                    _buildMetadataRow('Chủ vườn', ownerName),
                    const SizedBox(height: AdminTokens.sp8),
                    Align(
                      alignment: Alignment.centerRight,
                      child: TextButton(
                        onPressed: () => Navigator.pop(ctx),
                        style: TextButton.styleFrom(
                          minimumSize: const Size(72, AdminTokens.touchMin),
                        ),
                        child: const Text(
                          'Đóng',
                          style: TextStyle(
                            color: AdminTokens.brandDark,
                            fontWeight: FontWeight.w700,
                          ),
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _buildMetadataRow(String label, String value) {
    return Padding(
      padding: const EdgeInsets.only(bottom: AdminTokens.sp4),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          SizedBox(
            width: 84,
            child: Text(
              '$label:',
              style: const TextStyle(
                fontSize: 12.5,
                fontWeight: FontWeight.w600,
                color: AdminTokens.inkSubtle,
              ),
            ),
          ),
          Expanded(
            child: Text(
              value,
              maxLines: 2,
              overflow: TextOverflow.ellipsis,
              style: const TextStyle(
                fontSize: 12.5,
                fontWeight: FontWeight.w700,
                color: AdminTokens.inkSecondary,
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildBrokenImagePlaceholder({bool large = false}) {
    return Container(
      color: AdminTokens.surfaceMuted,
      alignment: Alignment.center,
      child: Icon(
        Icons.broken_image_rounded,
        color: AdminTokens.inkSubtle,
        size: large ? 42 : 30,
      ),
    );
  }

  Widget _buildVideoThumbnail(
    String resolvedUrl, {
    String caption = '',
    bool large = false,
  }) {
    final String label =
        caption.isNotEmpty ? caption : _extractFileName(resolvedUrl);
    return Container(
      width: double.infinity,
      color: AdminTokens.infoSoft,
      padding: const EdgeInsets.all(AdminTokens.sp12),
      child: Column(
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          Icon(
            Icons.play_circle_fill_rounded,
            color: AdminTokens.info,
            size: large ? 48 : 34,
          ),
          const SizedBox(height: AdminTokens.sp8),
          Text(
            label,
            maxLines: 2,
            overflow: TextOverflow.ellipsis,
            textAlign: TextAlign.center,
            style: const TextStyle(
              color: AdminTokens.info,
              fontSize: 11.5,
              fontWeight: FontWeight.w700,
            ),
          ),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final items = _filteredItems;

    return AdminScaffold(
      title: 'Thư viện Media Thực địa',
      subtitle: '${_mediaItems.length} tệp từ CSDL thực địa',
      activeRoute: 'media',
      onRefresh: _loadMedia,
      body: _isLoading
          ? const LoadingIndicator(message: 'Đang tải thư viện media thực địa...')
          : _errorMessage != null
              ? LucianErrorState(
                  message: _errorMessage!,
                  onRetry: _loadMedia,
                )
              : Column(
                  children: [
                    Container(
                      width: double.infinity,
                      padding: const EdgeInsets.fromLTRB(
                        AdminTokens.sp16,
                        AdminTokens.sp12,
                        AdminTokens.sp16,
                        AdminTokens.sp12,
                      ),
                      decoration: const BoxDecoration(
                        color: AdminTokens.surface,
                        border: Border(
                          bottom: BorderSide(color: AdminTokens.border, width: 1),
                        ),
                      ),
                      child: Column(
                        children: [
                          LucianSlidingTabs(
                            tabs: _filters,
                            selectedIndex: _selectedFilter,
                            onChanged: (idx) => setState(() => _selectedFilter = idx),
                          ),
                          const SizedBox(height: AdminTokens.sp12),
                          TextField(
                            controller: _searchController,
                            decoration: InputDecoration(
                              hintText: 'Tìm mã cây, trang trại, loại cây hoặc ghi chú...',
                              hintStyle: const TextStyle(
                                color: AdminTokens.inkSubtle,
                                fontSize: 13,
                              ),
                              prefixIcon: const Icon(
                                Icons.search_rounded,
                                size: 20,
                                color: AdminTokens.inkSubtle,
                              ),
                              suffixIcon: _searchQuery.isNotEmpty
                                  ? IconButton(
                                      icon: const Icon(Icons.clear_rounded, size: 18),
                                      tooltip: 'Xóa tìm kiếm',
                                      onPressed: () {
                                        setState(() {
                                          _searchController.clear();
                                          _searchQuery = '';
                                        });
                                      },
                                    )
                                  : null,
                              isDense: true,
                              contentPadding: const EdgeInsets.symmetric(
                                horizontal: AdminTokens.sp12,
                                vertical: AdminTokens.sp12,
                              ),
                              fillColor: AdminTokens.pageBg,
                              filled: true,
                              enabledBorder: OutlineInputBorder(
                                borderRadius: BorderRadius.circular(AdminTokens.rMd),
                                borderSide: const BorderSide(color: AdminTokens.border),
                              ),
                              focusedBorder: OutlineInputBorder(
                                borderRadius: BorderRadius.circular(AdminTokens.rMd),
                                borderSide: const BorderSide(
                                  color: AdminTokens.brandDark,
                                  width: 1.5,
                                ),
                              ),
                            ),
                            onChanged: (val) {
                              setState(() => _searchQuery = val.trim().toLowerCase());
                            },
                          ),
                        ],
                      ),
                    ),
                    Expanded(
                      child: items.isEmpty
                          ? LucianEmptyState(
                              icon: Icons.photo_library_outlined,
                              title: 'Không có tệp media phù hợp',
                              subtitle: _searchQuery.isNotEmpty || _selectedFilter != 0
                                  ? 'Thử thay đổi từ khóa tìm kiếm hoặc bộ lọc.'
                                  : 'Chưa có hình ảnh hoặc video thực địa nào trong hệ thống.',
                              actionLabel:
                                  (_searchQuery.isNotEmpty || _selectedFilter != 0)
                                      ? 'Xem tất cả'
                                      : 'Tải lại',
                              actionIcon:
                                  (_searchQuery.isNotEmpty || _selectedFilter != 0)
                                      ? Icons.filter_alt_off_rounded
                                      : Icons.refresh_rounded,
                              onAction: () {
                                if (_searchQuery.isNotEmpty || _selectedFilter != 0) {
                                  setState(() {
                                    _selectedFilter = 0;
                                    _searchController.clear();
                                    _searchQuery = '';
                                  });
                                } else {
                                  _loadMedia();
                                }
                              },
                            )
                          : RefreshIndicator(
                              color: AdminTokens.brandDark,
                              onRefresh: _loadMedia,
                              child: GridView.builder(
                                padding: const EdgeInsets.all(AdminTokens.sp16),
                                gridDelegate:
                                    const SliverGridDelegateWithFixedCrossAxisCount(
                                  crossAxisCount: 2,
                                  crossAxisSpacing: AdminTokens.sp12,
                                  mainAxisSpacing: AdminTokens.sp12,
                                  childAspectRatio: 0.74,
                                ),
                                itemCount: items.length,
                                itemBuilder: (context, idx) {
                                  final item = items[idx];
                                  final bool isVideo = _isVideoItem(item);
                                  final String rawUrl =
                                      (item['url'] ?? item['file_url'] ?? '').toString();
                                  final String resolvedUrl =
                                      _apiService.resolveMediaUrl(rawUrl);
                                  final String treeCode =
                                      (item['tree_code'] ?? '—').toString();
                                  final String farmName =
                                      (item['farm_name'] ?? '—').toString();
                                  final String caption =
                                      (item['caption'] ?? '').toString().trim();
                                  final String plantType =
                                      (item['plant_type'] ?? '').toString().trim();
                                  final String titleText = caption.isNotEmpty
                                      ? caption
                                      : (plantType.isNotEmpty
                                          ? plantType
                                          : 'Media thực địa');
                                  final String uploadDate =
                                      _formatDate(item['uploaded_at']);

                                  return Container(
                                    key: ValueKey('media_${item['id'] ?? idx}'),
                                    decoration:
                                        AdminTokens.cardDecoration(radius: AdminTokens.rLg),
                                    child: Material(
                                      color: Colors.transparent,
                                      borderRadius: BorderRadius.circular(AdminTokens.rLg),
                                      child: InkWell(
                                        borderRadius: BorderRadius.circular(AdminTokens.rLg),
                                        onTap: () => _openPreview(item),
                                        child: Column(
                                          crossAxisAlignment: CrossAxisAlignment.start,
                                          children: [
                                            Expanded(
                                              child: ClipRRect(
                                                borderRadius: const BorderRadius.vertical(
                                                  top: Radius.circular(AdminTokens.rLg - 1),
                                                ),
                                                child: isVideo
                                                    ? _buildVideoThumbnail(
                                                        resolvedUrl,
                                                        caption: caption,
                                                      )
                                                    : resolvedUrl.isEmpty
                                                        ? _buildBrokenImagePlaceholder()
                                                        : AdminMediaImage(
                                                            url: resolvedUrl,
                                                            width: double.infinity,
                                                            fit: BoxFit.cover,
                                                            errorWidget:
                                                                _buildBrokenImagePlaceholder(),
                                                          ),
                                              ),
                                            ),
                                            Padding(
                                              padding: const EdgeInsets.all(AdminTokens.sp12),
                                              child: Column(
                                                crossAxisAlignment:
                                                    CrossAxisAlignment.start,
                                                children: [
                                                  LucianStatusPill(
                                                    label:
                                                        isVideo ? 'Video' : 'Ảnh thực địa',
                                                    icon: isVideo
                                                        ? Icons.videocam_rounded
                                                        : Icons.photo_rounded,
                                                    color: isVideo
                                                        ? AdminTokens.info
                                                        : AdminTokens.brandDark,
                                                    backgroundColor: isVideo
                                                        ? AdminTokens.infoSoft
                                                        : AdminTokens.brandSoft,
                                                    borderColor: isVideo
                                                        ? AdminTokens.infoBorder
                                                        : AdminTokens.brandBorder,
                                                  ),
                                                  const SizedBox(height: AdminTokens.sp8),
                                                  Text(
                                                    titleText,
                                                    maxLines: 1,
                                                    overflow: TextOverflow.ellipsis,
                                                    style: const TextStyle(
                                                      fontWeight: FontWeight.w700,
                                                      fontSize: 12.5,
                                                      color: AdminTokens.ink,
                                                      height: 1.25,
                                                    ),
                                                  ),
                                                  const SizedBox(height: AdminTokens.sp4),
                                                  Text(
                                                    'Mã cây: $treeCode · $farmName',
                                                    maxLines: 1,
                                                    overflow: TextOverflow.ellipsis,
                                                    style: const TextStyle(
                                                      fontSize: 11.5,
                                                      color: AdminTokens.inkMuted,
                                                      fontWeight: FontWeight.w500,
                                                    ),
                                                  ),
                                                  const SizedBox(height: AdminTokens.sp4),
                                                  Text(
                                                    uploadDate,
                                                    maxLines: 1,
                                                    overflow: TextOverflow.ellipsis,
                                                    style: const TextStyle(
                                                      fontSize: 11,
                                                      color: AdminTokens.inkSubtle,
                                                      fontFeatures: [
                                                        FontFeature.tabularFigures(),
                                                      ],
                                                    ),
                                                  ),
                                                ],
                                              ),
                                            ),
                                          ],
                                        ),
                                      ),
                                    ),
                                  );
                                },
                              ),
                            ),
                    ),
                  ],
                ),
    );
  }
}
