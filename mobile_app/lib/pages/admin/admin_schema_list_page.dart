import 'package:flutter/material.dart';
import '../../components/admin/admin_ui_kit.dart';
import '../../components/loading_indicator.dart';
import '../../core/theme/admin_design_tokens.dart';
import '../../services/api_service.dart';

class AdminSchemaListPage extends StatefulWidget {
  const AdminSchemaListPage({super.key});

  @override
  State<AdminSchemaListPage> createState() => _AdminSchemaListPageState();
}

class _AdminSchemaListPageState extends State<AdminSchemaListPage> {
  final ApiService _apiService = ApiService();
  bool _isLoading = true;
  String? _errorMessage;
  List<Map<String, dynamic>> _schemas = [];

  @override
  void initState() {
    super.initState();
    _loadSchemas();
  }

  Future<void> _loadSchemas() async {
    setState(() {
      _isLoading = true;
      _errorMessage = null;
    });
    try {
      final list = await _apiService.fetchSchemas();
      if (!mounted) return;
      setState(() {
        _schemas = list;
        _isLoading = false;
      });
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _errorMessage = 'Không thể tải danh sách cấu hình schema. Vui lòng thử lại.';
        _isLoading = false;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    return AdminScaffold(
      title: 'Cấu hình Thuộc tính',
      subtitle: '${_schemas.length} schema đã đăng ký',
      activeRoute: 'schemas',
      showDrawer: false,
      onRefresh: _loadSchemas,
      body: _isLoading
          ? const LoadingIndicator(message: 'Đang tải danh sách schema...')
          : _errorMessage != null
              ? LucianErrorState(
                  message: _errorMessage!,
                  onRetry: _loadSchemas,
                )
              : _schemas.isEmpty
                  ? LucianEmptyState(
                      icon: Icons.tune_rounded,
                      title: 'Không có cấu hình schema nào',
                      subtitle:
                          'Chưa có schema thuộc tính động nào được đăng ký trên hệ thống.',
                      actionLabel: 'Tải lại',
                      actionIcon: Icons.refresh_rounded,
                      onAction: _loadSchemas,
                    )
                  : ListView.builder(
                      padding: const EdgeInsets.all(AdminTokens.sp16),
                      itemCount: _schemas.length,
                      itemBuilder: (context, index) {
                        final s = _schemas[index];
                        final String name = (s['name'] ?? 'Không tên').toString();
                        final String desc =
                            (s['description'] ?? 'Không có mô tả.').toString();
                        final List<dynamic> fields =
                            s['fields'] as List<dynamic>? ?? [];

                        return Container(
                          key: ValueKey('schema_list_${name}_$index'),
                          margin: const EdgeInsets.only(bottom: AdminTokens.sp12),
                          padding: const EdgeInsets.all(AdminTokens.sp16),
                          decoration: AdminTokens.cardDecoration(radius: AdminTokens.rLg),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Row(
                                children: [
                                  Expanded(
                                    child: Text(
                                      name,
                                      maxLines: 1,
                                      overflow: TextOverflow.ellipsis,
                                      style: const TextStyle(
                                        fontWeight: FontWeight.w700,
                                        fontSize: 15,
                                        color: AdminTokens.ink,
                                      ),
                                    ),
                                  ),
                                  const SizedBox(width: AdminTokens.sp8),
                                  LucianStatusPill(
                                    label: '${fields.length} trường',
                                    icon: Icons.code_rounded,
                                    color: AdminTokens.brandDark,
                                    backgroundColor: AdminTokens.brandSoft,
                                    borderColor: AdminTokens.brandBorder,
                                  ),
                                ],
                              ),
                              const SizedBox(height: AdminTokens.sp4),
                              Text(
                                desc,
                                style: const TextStyle(
                                  fontSize: 12.5,
                                  color: AdminTokens.inkSubtle,
                                  height: 1.35,
                                ),
                              ),
                              const SizedBox(height: AdminTokens.sp12),
                              const Divider(height: 1, color: AdminTokens.border),
                              const SizedBox(height: AdminTokens.sp12),
                              const Text(
                                'Thuộc tính đăng ký:',
                                style: TextStyle(
                                  fontWeight: FontWeight.w700,
                                  fontSize: 12,
                                  color: AdminTokens.inkSecondary,
                                ),
                              ),
                              const SizedBox(height: AdminTokens.sp8),
                              if (fields.isEmpty)
                                const Text(
                                  'Chưa khai báo thuộc tính nào.',
                                  style: TextStyle(
                                    fontSize: 12,
                                    color: AdminTokens.inkSubtle,
                                  ),
                                )
                              else
                                Wrap(
                                  spacing: AdminTokens.sp8,
                                  runSpacing: AdminTokens.sp8,
                                  children: fields.map<Widget>((dynamic f) {
                                    final fMap = f as Map<String, dynamic>? ?? {};
                                    final fName = (fMap['name'] ?? '').toString();
                                    final fType = (fMap['type'] ?? 'text').toString();
                                    return Container(
                                      padding: const EdgeInsets.symmetric(
                                        horizontal: 10,
                                        vertical: 5,
                                      ),
                                      decoration: BoxDecoration(
                                        color: AdminTokens.brandSoft,
                                        borderRadius: BorderRadius.circular(AdminTokens.rFull),
                                        border: Border.all(color: AdminTokens.brandBorder),
                                      ),
                                      child: Text(
                                        '$fName ($fType)',
                                        style: const TextStyle(
                                          fontSize: 11.5,
                                          color: AdminTokens.brandDark,
                                          fontWeight: FontWeight.w700,
                                        ),
                                      ),
                                    );
                                  }).toList(),
                                ),
                            ],
                          ),
                        );
                      },
                    ),
    );
  }
}
