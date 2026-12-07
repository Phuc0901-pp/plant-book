import 'package:flutter/material.dart';
import '../../components/admin/admin_ui_kit.dart';
import '../../components/loading_indicator.dart';
import '../../core/theme/admin_design_tokens.dart';
import '../../services/api_service.dart';

class AdminDeviceListPage extends StatefulWidget {
  const AdminDeviceListPage({super.key});

  @override
  State<AdminDeviceListPage> createState() => _AdminDeviceListPageState();
}

class _AdminDeviceListPageState extends State<AdminDeviceListPage> {
  final ApiService _apiService = ApiService();
  bool _isLoading = true;
  String? _errorMessage;
  List<Map<String, dynamic>> _devices = [];

  @override
  void initState() {
    super.initState();
    _loadDevices();
  }

  Future<void> _loadDevices() async {
    setState(() {
      _isLoading = true;
      _errorMessage = null;
    });
    try {
      final list = await _apiService.fetchDevices();
      if (!mounted) return;
      setState(() {
        _devices = list;
        _isLoading = false;
      });
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _errorMessage = 'Không thể tải danh sách thiết bị IoT. Vui lòng thử lại.';
        _isLoading = false;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    return AdminScaffold(
      title: 'Quản lý Thiết bị IoT',
      subtitle: '${_devices.length} thiết bị đã đăng ký',
      activeRoute: 'devices',
      showDrawer: false,
      onRefresh: _loadDevices,
      body: _isLoading
          ? const LoadingIndicator(message: 'Đang tải danh sách thiết bị...')
          : _errorMessage != null
              ? LucianErrorState(
                  message: _errorMessage!,
                  onRetry: _loadDevices,
                )
              : _devices.isEmpty
                  ? LucianEmptyState(
                      icon: Icons.sensors_off_rounded,
                      title: 'Không có thiết bị IoT nào đăng ký',
                      subtitle:
                          'Các cảm biến IoT mới khi kết nối với hệ thống sẽ hiển thị tại đây.',
                      actionLabel: 'Tải lại',
                      actionIcon: Icons.refresh_rounded,
                      onAction: _loadDevices,
                    )
                  : ListView.builder(
                      padding: const EdgeInsets.all(AdminTokens.sp16),
                      itemCount: _devices.length,
                      itemBuilder: (context, index) {
                        final d = _devices[index];
                        final String name = (d['name'] ?? 'Thiết bị không tên').toString();
                        final String model = (d['model'] ?? 'IOT node').toString();
                        final String uid = (d['device_uid'] ?? '—').toString();
                        final String farmName =
                            (d['farm_name'] ?? 'Chưa gán trang trại').toString();
                        final String status = (d['status'] ?? 'offline').toString();
                        final bool isOnline = status.toLowerCase() == 'online';

                        return Container(
                          key: ValueKey('device_item_${uid}_$index'),
                          margin: const EdgeInsets.only(bottom: AdminTokens.sp12),
                          padding: const EdgeInsets.all(AdminTokens.sp16),
                          decoration: AdminTokens.cardDecoration(
                            radius: AdminTokens.rLg,
                          ),
                          child: Row(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Container(
                                width: 44,
                                height: 44,
                                decoration: BoxDecoration(
                                  color: isOnline
                                      ? AdminTokens.brandSoft
                                      : AdminTokens.surfaceMuted,
                                  borderRadius: BorderRadius.circular(AdminTokens.rMd),
                                  border: Border.all(
                                    color: isOnline
                                        ? AdminTokens.brandBorder
                                        : AdminTokens.border,
                                  ),
                                ),
                                alignment: Alignment.center,
                                child: Icon(
                                  Icons.sensors_rounded,
                                  color: isOnline
                                      ? AdminTokens.brand
                                      : AdminTokens.inkSubtle,
                                  size: 22,
                                ),
                              ),
                              const SizedBox(width: AdminTokens.sp12),
                              Expanded(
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
                                              fontSize: 14.5,
                                              color: AdminTokens.ink,
                                            ),
                                          ),
                                        ),
                                        const SizedBox(width: AdminTokens.sp8),
                                        LucianStatusPill(
                                          label: status.toUpperCase(),
                                          icon: isOnline
                                              ? Icons.wifi_rounded
                                              : Icons.wifi_off_rounded,
                                          color: isOnline
                                              ? AdminTokens.brandDark
                                              : AdminTokens.danger,
                                          backgroundColor: isOnline
                                              ? AdminTokens.brandSoft
                                              : AdminTokens.dangerSoft,
                                          borderColor: isOnline
                                              ? AdminTokens.brandBorder
                                              : AdminTokens.dangerBorder,
                                        ),
                                      ],
                                    ),
                                    const SizedBox(height: AdminTokens.sp4),
                                    Text(
                                      'Model: $model · UID: $uid',
                                      maxLines: 1,
                                      overflow: TextOverflow.ellipsis,
                                      style: const TextStyle(
                                        fontSize: 12,
                                        color: AdminTokens.inkSubtle,
                                      ),
                                    ),
                                    const SizedBox(height: AdminTokens.sp4),
                                    Row(
                                      children: [
                                        const Icon(
                                          Icons.landscape_rounded,
                                          size: 13.5,
                                          color: AdminTokens.inkMuted,
                                        ),
                                        const SizedBox(width: AdminTokens.sp4),
                                        Expanded(
                                          child: Text(
                                            farmName,
                                            maxLines: 1,
                                            overflow: TextOverflow.ellipsis,
                                            style: const TextStyle(
                                              fontSize: 12,
                                              fontWeight: FontWeight.w600,
                                              color: AdminTokens.inkSecondary,
                                            ),
                                          ),
                                        ),
                                      ],
                                    ),
                                  ],
                                ),
                              ),
                            ],
                          ),
                        );
                      },
                    ),
    );
  }
}
