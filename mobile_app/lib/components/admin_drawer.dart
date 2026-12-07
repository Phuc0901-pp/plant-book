import 'dart:async' show unawaited;
import 'package:flutter/material.dart';
import '../core/constants/app_constants.dart';
import '../core/theme/admin_design_tokens.dart';
import '../features/gs1/admin_gs1_config_page.dart';
import '../pages/admin/admin_audit_logs_page.dart';
import '../pages/admin/admin_cost_page.dart';
import '../pages/admin/admin_dashboard_page.dart';
import '../pages/admin/admin_database_page.dart';
import '../pages/admin/admin_device_page.dart';
import '../pages/admin/admin_gis_page.dart';
import '../pages/admin/admin_media_page.dart';
import '../pages/admin/admin_nfc_inventory_page.dart';
import '../pages/admin/admin_plant_page.dart';
import '../pages/admin/admin_schema_page.dart';
import '../pages/admin/admin_user_page.dart';
import '../pages/login_page.dart';
import '../services/api_service.dart';

class AdminDrawer extends StatelessWidget {
  final String activeRoute;

  const AdminDrawer({super.key, required this.activeRoute});

  @override
  Widget build(BuildContext context) {
    return Drawer(
      backgroundColor: AdminTokens.surface,
      surfaceTintColor: Colors.transparent,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.only(
          topRight: Radius.circular(AdminTokens.rXl),
          bottomRight: Radius.circular(AdminTokens.rXl),
        ),
      ),
      child: SafeArea(
        child: Column(
          children: [
            _buildHeader(),
            Expanded(
              child: ListView(
                padding: const EdgeInsets.symmetric(
                  vertical: AdminTokens.sp12,
                  horizontal: AdminTokens.sp12,
                ),
                children: [
                  _drawerSectionTitle('TỔNG QUAN & BẢN ĐỒ'),
                  _drawerItem(
                    context,
                    Icons.dashboard_rounded,
                    'Dashboard Tổng quan',
                    'dashboard',
                    const AdminDashboardPage(),
                  ),
                  _drawerItem(
                    context,
                    Icons.map_rounded,
                    'Quản lý GIS Trang trại',
                    'gis',
                    const AdminGisPage(),
                  ),
                  _drawerSectionTitle('QUẢN LÝ NÔNG HỘ & CÂY TRỒNG'),
                  _drawerItem(
                    context,
                    Icons.people_alt_rounded,
                    'Quản lý Nông hộ & Phân quyền',
                    'users',
                    const AdminUserPage(),
                  ),
                  _drawerItem(
                    context,
                    Icons.eco_rounded,
                    'Danh sách Cây trồng & Nhật ký',
                    'plants',
                    const AdminPlantPage(),
                  ),
                  _drawerSectionTitle('IOT & CƠ SỞ DỮ LIỆU'),
                  _drawerItem(
                    context,
                    Icons.hub_rounded,
                    'Gắn thiết bị IoT',
                    'devices',
                    const AdminDevicePage(),
                  ),
                  _drawerItem(
                    context,
                    Icons.nfc_rounded,
                    'Kho thẻ NFC Trang trại',
                    'nfc_inventory',
                    const AdminNfcInventoryPage(),
                  ),
                  _drawerItem(
                    context,
                    Icons.storage_rounded,
                    'CSDL & Redis Telemetry',
                    'database',
                    const AdminDatabasePage(),
                  ),
                  _drawerSectionTitle('TÀI CHÍNH & QUY CHUẨN'),
                  _drawerItem(
                    context,
                    Icons.tune_rounded,
                    'Cấu hình Schemas & VietGAP',
                    'schemas',
                    const AdminSchemaPage(),
                  ),
                  _drawerItem(
                    context,
                    Icons.qr_code_2_rounded,
                    'GS1 & VNUID Outbox',
                    'gs1_config',
                    const AdminGs1ConfigPage(showDrawer: true, autoLoad: true),
                  ),
                  _drawerItem(
                    context,
                    Icons.attach_money_rounded,
                    'Quản trị Chi phí & Vật tư',
                    'cost',
                    const AdminCostPage(),
                  ),
                  _drawerItem(
                    context,
                    Icons.photo_library_rounded,
                    'Thư viện Media & Quét AI',
                    'media',
                    const AdminMediaPage(),
                  ),
                  _drawerSectionTitle('AN NINH & AUDIT'),
                  _drawerItem(
                    context,
                    Icons.security_rounded,
                    'Nhật ký An ninh & Audit Logs',
                    'audit_logs',
                    const AdminAuditLogsPage(),
                  ),
                ],
              ),
            ),
            _buildFooter(context),
          ],
        ),
      ),
    );
  }

  Widget _buildHeader() {
    return Container(
      padding: const EdgeInsets.fromLTRB(
        AdminTokens.sp16,
        AdminTokens.sp16,
        AdminTokens.sp16,
        AdminTokens.sp16,
      ),
      decoration: const BoxDecoration(
        color: AdminTokens.surfaceSubtle,
        border: Border(
          bottom: BorderSide(color: AdminTokens.border, width: 1),
        ),
      ),
      child: Row(
        children: [
          Container(
            width: 44,
            height: 44,
            padding: const EdgeInsets.all(7),
            decoration: BoxDecoration(
              color: AdminTokens.surface,
              borderRadius: BorderRadius.circular(AdminTokens.rMd),
              border: Border.all(color: AdminTokens.border, width: 1),
              boxShadow: AdminTokens.cardShadow,
            ),
            child: Image.asset(
              'assets/images/logo.png',
              fit: BoxFit.contain,
              errorBuilder: (_, __, ___) => const Icon(
                Icons.eco_rounded,
                color: AdminTokens.brand,
                size: 24,
              ),
            ),
          ),
          const SizedBox(width: AdminTokens.sp12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              mainAxisSize: MainAxisSize.min,
              children: [
                const Text(
                  'TANBAO AgTech',
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(
                    color: AdminTokens.ink,
                    fontWeight: FontWeight.w800,
                    fontSize: 15,
                    letterSpacing: -0.2,
                  ),
                ),
                const SizedBox(height: AdminTokens.sp4),
                Container(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 8,
                    vertical: 3,
                  ),
                  decoration: BoxDecoration(
                    color: AdminTokens.brandSoft,
                    borderRadius: BorderRadius.circular(AdminTokens.rFull),
                    border: Border.all(color: AdminTokens.brandBorder, width: 1),
                  ),
                  child: Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Container(
                        width: 6,
                        height: 6,
                        decoration: const BoxDecoration(
                          color: AdminTokens.brand,
                          shape: BoxShape.circle,
                        ),
                      ),
                      const SizedBox(width: 5),
                      const Flexible(
                        child: Text(
                          'Admin Console • Pro',
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: TextStyle(
                            color: AdminTokens.brandDark,
                            fontSize: 10.5,
                            fontWeight: FontWeight.w700,
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }

  Widget _drawerSectionTitle(String title) {
    return Padding(
      padding: const EdgeInsets.only(
        left: AdminTokens.sp12,
        right: AdminTokens.sp12,
        top: AdminTokens.sp12,
        bottom: AdminTokens.sp4,
      ),
      child: Text(
        title,
        maxLines: 1,
        overflow: TextOverflow.ellipsis,
        style: const TextStyle(
          color: AdminTokens.inkSubtle,
          fontSize: 11,
          fontWeight: FontWeight.w700,
          letterSpacing: 0.7,
        ),
      ),
    );
  }

  Widget _drawerItem(
    BuildContext context,
    IconData icon,
    String label,
    String routeKey,
    Widget targetPage,
  ) {
    final bool isActive = activeRoute == routeKey;
    final Duration duration =
        AdminTokens.resolveDuration(context, AdminTokens.fastDuration);

    return Padding(
      padding: const EdgeInsets.only(bottom: AdminTokens.sp4),
      child: Semantics(
        selected: isActive,
        button: true,
        label: label,
        child: Material(
          color: Colors.transparent,
          borderRadius: BorderRadius.circular(AdminTokens.rMd),
          child: InkWell(
            borderRadius: BorderRadius.circular(AdminTokens.rMd),
            onTap: () {
              Navigator.pop(context);
              if (!isActive) {
                Navigator.pushReplacement(
                  context,
                  MaterialPageRoute(builder: (_) => targetPage),
                );
              }
            },
            child: AnimatedContainer(
              duration: duration,
              curve: AdminTokens.ease,
              constraints: const BoxConstraints(minHeight: AdminTokens.touchMin),
              padding: const EdgeInsets.symmetric(
                horizontal: AdminTokens.sp12,
                vertical: AdminTokens.sp8,
              ),
              decoration: BoxDecoration(
                color: isActive ? AdminTokens.brandSoft : Colors.transparent,
                borderRadius: BorderRadius.circular(AdminTokens.rMd),
                border: isActive
                    ? Border.all(color: AdminTokens.brandBorder, width: 1)
                    : null,
              ),
              child: Row(
                children: [
                  AnimatedContainer(
                    duration: duration,
                    curve: AdminTokens.ease,
                    width: 3,
                    height: isActive ? 22 : 0,
                    decoration: BoxDecoration(
                      color:
                          isActive ? AdminTokens.brand : Colors.transparent,
                      borderRadius: BorderRadius.circular(2),
                    ),
                  ),
                  SizedBox(width: isActive ? 9 : 0),
                  Icon(
                    icon,
                    size: 20,
                    color: isActive
                        ? AdminTokens.brandDark
                        : AdminTokens.inkMuted,
                  ),
                  const SizedBox(width: AdminTokens.sp12),
                  Expanded(
                    child: Text(
                      label,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: TextStyle(
                        color: isActive
                            ? AdminTokens.brandDark
                            : AdminTokens.inkSecondary,
                        fontWeight:
                            isActive ? FontWeight.w700 : FontWeight.w500,
                        fontSize: 13.5,
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }

  Widget _buildFooter(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(AdminTokens.sp12),
      decoration: const BoxDecoration(
        color: AdminTokens.surfaceSubtle,
        border: Border(
          top: BorderSide(color: AdminTokens.border, width: 1),
        ),
      ),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Semantics(
            button: true,
            label: 'Đăng xuất Admin',
            child: Material(
              color: AdminTokens.dangerSoft,
              borderRadius: BorderRadius.circular(AdminTokens.rMd),
              child: InkWell(
                borderRadius: BorderRadius.circular(AdminTokens.rMd),
                onTap: () {
                  unawaited(ApiService().logout());
                  Navigator.pushAndRemoveUntil(
                    context,
                    MaterialPageRoute(builder: (_) => const LoginPage()),
                    (route) => false,
                  );
                },
                child: Container(
                  constraints: const BoxConstraints(
                    minHeight: AdminTokens.touchMin,
                  ),
                  padding: const EdgeInsets.symmetric(
                    horizontal: AdminTokens.sp16,
                    vertical: AdminTokens.sp12,
                  ),
                  decoration: BoxDecoration(
                    borderRadius: BorderRadius.circular(AdminTokens.rMd),
                    border: Border.all(
                      color: AdminTokens.dangerBorder,
                      width: 1,
                    ),
                  ),
                  child: const Row(
                    mainAxisAlignment: MainAxisAlignment.center,
                    children: [
                      Icon(
                        Icons.logout_rounded,
                        color: AdminTokens.dangerText,
                        size: 18,
                      ),
                      SizedBox(width: AdminTokens.sp8),
                      Flexible(
                        child: Text(
                          'Đăng xuất Admin',
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: TextStyle(
                            color: AdminTokens.dangerText,
                            fontWeight: FontWeight.w700,
                            fontSize: 13.5,
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ),
          ),
          const SizedBox(height: AdminTokens.sp8),
          const Text(
            '${AppConstants.appVersion} • Enterprise Edition\nSổ Nông Tân Bảo © 2026',
            style: TextStyle(
              color: AdminTokens.inkSubtle,
              fontSize: 10.5,
              fontWeight: FontWeight.w600,
              height: 1.35,
            ),
            textAlign: TextAlign.center,
          ),
        ],
      ),
    );
  }
}
