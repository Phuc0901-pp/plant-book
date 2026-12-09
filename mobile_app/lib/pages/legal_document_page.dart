import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';
import '../core/state/app_state_and_concepts.dart';
import '../utils/theme.dart';

enum LegalDocType { privacy, terms }

class LegalDocumentPage extends StatelessWidget {
  final LegalDocType docType;

  const LegalDocumentPage({super.key, required this.docType});

  bool get _isPrivacy => docType == LegalDocType.privacy;

  Future<void> _openWebUrl(BuildContext context) async {
    final apiUri = Uri.parse(AppConcepts.baseUrl);
    final origin =
        '${apiUri.scheme}://${apiUri.host}${apiUri.hasPort ? ':${apiUri.port}' : ''}';
    final uri = Uri.parse('$origin/${_isPrivacy ? 'privacy' : 'terms'}');
    final launched = await launchUrl(uri, mode: LaunchMode.externalApplication);
    if (!launched && context.mounted) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Không thể mở trình duyệt web.')),
      );
    }
  }

  List<Map<String, String>> _sections() => _isPrivacy
      ? const [
          {
            't': '1. Dữ liệu cá nhân thu thập',
            'b':
                'Thu thập số điện thoại, họ tên, thông tin vườn cây, tọa độ GPS phục vụ truy xuất nguồn gốc và nhật ký canh tác theo Nghị định 13/2023/NĐ-CP.',
          },
          {
            't': '2. Mục đích & phạm vi xử lý',
            'b':
                'Xác thực tài khoản, đồng bộ nhật ký nông trại (online/offline), cảnh báo kỹ thuật và xuất tem truy xuất GS1.',
          },
          {
            't': '3. Quyền của chủ thể dữ liệu (NĐ 13/2023/NĐ-CP)',
            'b':
                'Bạn có quyền được biết, đồng ý, truy cập, chỉnh sửa, rút lại sự đồng ý và yêu cầu xóa tài khoản cùng dữ liệu liên quan tại Cài đặt.',
          },
          {
            't': '4. Bảo mật & thời gian lưu trữ',
            'b':
                'Dữ liệu truyền qua TLS mã hóa và lưu trữ an toàn. Không bán hoặc chia sẻ cho bên thứ ba ngoài quy định pháp luật.',
          },
        ]
      : const [
          {
            't': '1. Phạm vi dịch vụ',
            'b':
                'Sổ Nông Tân Bảo cung cấp nền tảng quản lý vườn, cây trồng, vật tư nông nghiệp và nhật ký canh tác chuẩn VietGAP/GlobalGAP.',
          },
          {
            't': '2. Trách nhiệm người dùng',
            'b':
                'Cung cấp thông tin chính xác, bảo mật mật khẩu/OTP và chịu trách nhiệm về nội dung nhật ký chăm sóc cây trồng.',
          },
          {
            't': '3. Sở hữu trí tuệ & dữ liệu',
            'b':
                'Mã nguồn và thương hiệu thuộc TBSG Agtech. Dữ liệu canh tác do nông hộ tạo lập thuộc quyền quản lý của chủ tài khoản.',
          },
          {
            't': '4. Chấm dứt & xóa tài khoản',
            'b':
                'Bạn có thể yêu cầu xóa tài khoản bất kỳ lúc nào tại Cài đặt > Pháp lý & Quyền riêng tư > Yêu cầu Xóa Tài Khoản.',
          },
        ];

  @override
  Widget build(BuildContext context) {
    final title = _isPrivacy ? 'Chính sách Bảo mật' : 'Điều khoản Sử dụng';
    final heading = _isPrivacy
        ? 'Chính sách Bảo mật (Nghị định 13/2023/NĐ-CP)'
        : 'Điều khoản Sử dụng Dịch vụ';
    final sections = _sections();

    return Scaffold(
      appBar: AppBar(title: Text(title)),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          Container(
            padding: const EdgeInsets.all(16),
            decoration: BoxDecoration(
              color: AppTheme.greenSurface,
              borderRadius: BorderRadius.circular(14),
              border: Border.all(color: AppTheme.green.withOpacity(0.25)),
            ),
            child: Row(
              children: [
                Icon(
                  _isPrivacy ? Icons.privacy_tip_outlined : Icons.description_outlined,
                  color: AppTheme.greenDark,
                  size: 28,
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(heading, style: const TextStyle(fontSize: 15, fontWeight: FontWeight.bold, color: AppTheme.textMain)),
                      const SizedBox(height: 4),
                      const Text('Phiên bản 2026-12-v1 · TBSG Agtech', style: TextStyle(fontSize: 12, color: AppTheme.textMuted)),
                    ],
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 14),
          ...List.generate(sections.length, (i) {
            final sec = sections[i];
            return Card(
              elevation: 0,
              margin: const EdgeInsets.only(bottom: 10),
              shape: RoundedRectangleBorder(
                borderRadius: BorderRadius.circular(12),
                side: const BorderSide(color: AppTheme.grayBorder),
              ),
              child: ExpansionTile(
                initiallyExpanded: i == 0,
                tilePadding: const EdgeInsets.symmetric(horizontal: 14),
                childrenPadding: const EdgeInsets.fromLTRB(14, 0, 14, 14),
                title: Text(sec['t']!, style: const TextStyle(fontSize: 13.5, fontWeight: FontWeight.w600, color: AppTheme.textMain)),
                children: [
                  Text(sec['b']!, style: const TextStyle(fontSize: 13, height: 1.45, color: AppTheme.textMuted)),
                ],
              ),
            );
          }),
          const SizedBox(height: 8),
          OutlinedButton.icon(
            onPressed: () => _openWebUrl(context),
            icon: const Icon(Icons.open_in_new_rounded, size: 18),
            label: const Text('Xem bản đầy đủ trên Web'),
          ),
        ],
      ),
    );
  }
}
