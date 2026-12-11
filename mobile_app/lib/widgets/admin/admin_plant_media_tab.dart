import 'package:flutter/material.dart';
import '../../components/admin/admin_ui_kit.dart';
import '../../core/theme/admin_design_tokens.dart';
import 'admin_plant_detail_tabs.dart';

void showAdminPlantMediaPreview(BuildContext context, Map<String, dynamic> item) {
  final url = (item['url'] ?? '').toString();
  final caption = (item['caption'] ?? '').toString();
  final uploadedAt = formatPlantDate(item['uploaded_at']);
  final isVideo = item['media_type'] == 'video';

  showDialog<void>(
    context: context,
    builder: (dlgCtx) => Dialog(
      backgroundColor: AdminTokens.surface,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(AdminTokens.rXl)),
      child: Padding(
        padding: const EdgeInsets.all(AdminTokens.sp12),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Row(children: [
              Expanded(child: Text(caption.isNotEmpty ? caption : 'Media cây trồng', maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w700, color: AdminTokens.ink))),
              IconButton(tooltip: 'Đóng', onPressed: () => Navigator.pop(dlgCtx), icon: const Icon(Icons.close_rounded)),
            ]),
            const SizedBox(height: AdminTokens.sp8),
            ClipRRect(
              borderRadius: BorderRadius.circular(AdminTokens.rMd),
              child: ConstrainedBox(
                constraints: const BoxConstraints(maxHeight: 360),
                child: isVideo
                    ? Container(height: 220, color: AdminTokens.surfaceMuted, alignment: Alignment.center, child: const Column(mainAxisSize: MainAxisSize.min, children: [Icon(Icons.play_circle_outline_rounded, size: 48, color: AdminTokens.brandDark), SizedBox(height: 8), Text('Tệp video canh tác', style: TextStyle(fontWeight: FontWeight.w600, color: AdminTokens.inkSecondary))]))
                    : InteractiveViewer(child: AdminMediaImage(url: url, fit: BoxFit.contain, errorWidget: Container(height: 200, color: AdminTokens.surfaceMuted, alignment: Alignment.center, child: const Icon(Icons.broken_image_outlined, size: 40, color: AdminTokens.inkSubtle)))),
              ),
            ),
            const SizedBox(height: AdminTokens.sp8),
            Text('Nguồn: ${item['source'] ?? 'Thư viện'} · Ngày: $uploadedAt', maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 12, color: AdminTokens.inkMuted)),
          ],
        ),
      ),
    ),
  );
}

class AdminPlantMediaTab extends StatelessWidget {
  final List<Map<String, dynamic>> mediaItems;
  const AdminPlantMediaTab({super.key, required this.mediaItems});

  @override
  Widget build(BuildContext context) {
    if (mediaItems.isEmpty) {
      return const LucianEmptyState(icon: Icons.photo_library_rounded, title: 'Chưa có Ảnh / Video', subtitle: 'Cây trồng này chưa có tệp ảnh hoặc video canh tác nào.');
    }
    return GridView.builder(
      padding: const EdgeInsets.only(top: AdminTokens.sp12),
      gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(crossAxisCount: 2, mainAxisSpacing: AdminTokens.sp12, crossAxisSpacing: AdminTokens.sp12, childAspectRatio: 0.92),
      itemCount: mediaItems.length,
      itemBuilder: (context, idx) {
        final item = mediaItems[idx];
        final isVideo = item['media_type'] == 'video';
        final caption = (item['caption'] ?? '').toString();
        return RepaintBoundary(
          child: Material(
            color: AdminTokens.surface, borderRadius: BorderRadius.circular(AdminTokens.rMd),
            child: InkWell(
              onTap: () => showAdminPlantMediaPreview(context, item),
              borderRadius: BorderRadius.circular(AdminTokens.rMd),
              child: Container(
                decoration: BoxDecoration(borderRadius: BorderRadius.circular(AdminTokens.rMd), border: Border.all(color: AdminTokens.border)),
                clipBehavior: Clip.antiAlias,
                child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                  Expanded(child: Stack(fit: StackFit.expand, children: [
                    if (isVideo) Container(color: AdminTokens.surfaceMuted, alignment: Alignment.center, child: const Icon(Icons.play_circle_filled_rounded, size: 40, color: AdminTokens.brandDark))
                    else AdminMediaImage(url: (item['url'] ?? '').toString(), fit: BoxFit.cover, errorWidget: Container(color: AdminTokens.surfaceMuted, alignment: Alignment.center, child: const Icon(Icons.broken_image_outlined, size: 30, color: AdminTokens.inkSubtle))),
                    Positioned(top: 6, right: 6, child: Container(padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2), decoration: BoxDecoration(color: Colors.black.withValues(alpha: 0.65), borderRadius: BorderRadius.circular(4)), child: Text(isVideo ? 'VIDEO' : (item['source'] ?? 'Ảnh').toString(), style: const TextStyle(color: Colors.white, fontSize: 10, fontWeight: FontWeight.w700)))),
                  ])),
                  Padding(padding: const EdgeInsets.all(8), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Text(caption.isNotEmpty ? caption : 'Ảnh thực địa', maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: AdminTokens.ink)),
                    const SizedBox(height: 2),
                    Text(formatPlantDate(item['uploaded_at']), maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 11, color: AdminTokens.inkMuted)),
                  ])),
                ]),
              ),
            ),
          ),
        );
      },
    );
  }
}
