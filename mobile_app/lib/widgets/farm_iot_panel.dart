import 'package:flutter/material.dart';
import '../core/i18n/app_localizations.dart';
import '../utils/theme.dart';
import '../components/loading_indicator.dart';

class FarmIoTPanel extends StatelessWidget {
  final Map<String, dynamic>? iotData;
  final bool isLoading;
  final bool isRefreshing;
  final String? iotError;
  final bool webViewFallback;
  final String? webViewErrorReason;
  final bool preferTelemetryView;
  final int selectedSoilDepth;
  final Widget? webViewWidget;
  final String? emptyTitle;
  final String? contactTechLabel;
  final List<Map<String, dynamic>>? normalizedReadings;
  final VoidCallback onRefresh;
  final VoidCallback onContactSupport;
  final VoidCallback? onRetryWebView;
  final ValueChanged<bool>? onToggleViewMode;
  final ValueChanged<int> onSelectSoilDepth;

  const FarmIoTPanel({
    super.key,
    required this.iotData,
    required this.isLoading,
    required this.isRefreshing,
    required this.iotError,
    required this.webViewFallback,
    required this.webViewErrorReason,
    required this.preferTelemetryView,
    required this.selectedSoilDepth,
    required this.webViewWidget,
    this.emptyTitle,
    this.contactTechLabel,
    this.normalizedReadings,
    required this.onRefresh,
    required this.onContactSupport,
    this.onRetryWebView,
    this.onToggleViewMode,
    required this.onSelectSoilDepth,
  });

  Map<String, dynamic>? _asMap(dynamic value) {
    if (value is Map<String, dynamic>) return value;
    if (value is Map) return Map<String, dynamic>.from(value);
    return null;
  }

  List<Map<String, dynamic>> _asMapList(dynamic value) {
    if (value is! List) return <Map<String, dynamic>>[];
    return value
        .whereType<Map>()
        .map((item) => Map<String, dynamic>.from(item))
        .toList();
  }

  bool _isConnected(Map<String, dynamic>? data) {
    if (data == null) return false;
    return data['device_connected'] == true &&
        data['status']?.toString() != 'NO_DEVICE_CONNECTED';
  }

  bool _isEmbeddableApiPage(Map<String, dynamic> data) {
    final apiPage = _asMap(data['api_page']);
    if (apiPage == null) return false;
    if (apiPage['attached'] != true) return false;
    if (apiPage['render_mode']?.toString() != 'IFRAME') return false;
    if (apiPage['iframe_blocked'] == true) return false;
    final pageUrl = (apiPage['page_url'] ?? '').toString().trim();
    final uri = Uri.tryParse(pageUrl);
    return uri != null &&
        uri.scheme.toLowerCase() == 'https' &&
        uri.host.isNotEmpty &&
        uri.userInfo.isEmpty;
  }

  String _fmtNum(dynamic value) {
    if (value == null) return '--';
    if (value is num) {
      if (value is int || value == value.roundToDouble()) {
        return value.toInt().toString();
      }
      return double.parse(value.toStringAsFixed(2)).toString();
    }
    final str = value.toString().trim();
    return str.isEmpty ? '--' : str;
  }

  String _fmtWithUnit(dynamic value, String unit) {
    final formatted = _fmtNum(value);
    if (formatted == '--') return '--';
    return unit.isEmpty ? formatted : '$formatted $unit';
  }

  String _findUnit(
    List<Map<String, dynamic>> readings,
    List<String> keys,
    String fallback,
  ) {
    for (final item in readings) {
      final key = (item['metric_key'] ?? '').toString().toLowerCase();
      if (keys.contains(key)) {
        final unit = (item['unit'] ?? '').toString().trim();
        if (unit.isNotEmpty) return unit;
      }
    }
    return fallback;
  }

  String _formatWind(
    Map<String, dynamic> air,
    List<Map<String, dynamic>> readings,
  ) {
    final speed = air['wind_speed'];
    final dir = air['wind_dir'] ?? air['wind_direction'] ?? air['wind_dir_deg'];
    if (speed == null && dir == null) return '--';
    final windUnit = _findUnit(
      readings,
      const ['wind_speed', 'wind_velocity'],
      'km/h',
    );
    final speedText = speed != null ? '${_fmtNum(speed)} $windUnit' : '--';
    if (dir == null || dir.toString().trim().isEmpty) return speedText;
    final dirText = dir is num ? '${_fmtNum(dir)}°' : dir.toString().trim();
    return '$speedText · $dirText';
  }

  String _formatRainfall(Map<String, dynamic> air) {
    final rain = air['rainfall'] ?? air['rainfall_last_24hrs'] ?? air['rainfall_total'];
    final intensity = air['rain_intensity'];
    if (rain == null && intensity == null) return '--';
    final rainText = rain != null ? '${_fmtNum(rain)} mm' : '--';
    if (intensity == null) return rainText;
    return '$rainText (${_fmtNum(intensity)} mm/h)';
  }

  String _formatNpk(dynamic rawNpk) {
    if (rawNpk == null) return '--';
    if (rawNpk is Map) {
      final n = _fmtNum(rawNpk['n']);
      final p = _fmtNum(rawNpk['p']);
      final k = _fmtNum(rawNpk['k']);
      return 'N:$n | P:$p | K:$k';
    }
    final s = rawNpk.toString().trim();
    return s.isEmpty ? '--' : s;
  }

  @override
  Widget build(BuildContext context) {
    if (isLoading && iotData == null) {
      return const LoadingIndicator(
        message: 'Đang đồng bộ dữ liệu thiết bị IoT...',
      );
    }

    if (iotError != null && iotData == null) {
      return _buildErrorState(context);
    }

    if (!_isConnected(iotData)) {
      return _buildUnassignedEmptyState();
    }

    final data = iotData!;
    final apiPage = _asMap(data['api_page']) ?? <String, dynamic>{};
    final deviceMeta = _asMap(data['device_meta']);
    final air = _asMap(data['air_data']) ?? <String, dynamic>{};
    final soil = _asMap(data['soil_data']) ?? <String, dynamic>{};
    final water = _asMap(data['water_data']) ?? <String, dynamic>{};
    final readings = normalizedReadings ?? _asMapList(data['normalized_readings']);

    final bool embeddable = _isEmbeddableApiPage(data);
    final bool showingWebView =
        embeddable && !webViewFallback && !preferTelemetryView && webViewWidget != null;
    final bool isFallbackNotice =
        webViewFallback ||
        apiPage['iframe_blocked'] == true ||
        apiPage['render_mode']?.toString() == 'TELEMETRY_FALLBACK';
    final bool hasTelemetry =
        air.isNotEmpty || soil.isNotEmpty || water.isNotEmpty || readings.isNotEmpty;

    return SingleChildScrollView(
      padding: const EdgeInsets.all(16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          _buildDeviceMetaCard(deviceMeta, apiPage, data['updated_at']?.toString()),
          const SizedBox(height: 14),
          if (embeddable && !webViewFallback && onToggleViewMode != null) ...[
            _buildViewModeToggle(showingWebView),
            const SizedBox(height: 14),
          ],
          if (isFallbackNotice && !showingWebView) ...[
            _buildFallbackBanner(apiPage),
            const SizedBox(height: 14),
          ],
          if (showingWebView) ...[
            _buildEmbeddedWebViewCard(apiPage),
            const SizedBox(height: 16),
          ] else ...[
            if (!hasTelemetry)
              _buildConnectedNoTelemetryCard()
            else ...[
              if (air.isNotEmpty) ...[
                _buildAirTelemetryCard(air, readings),
                const SizedBox(height: 16),
              ],
              if (soil.isNotEmpty) ...[
                _buildSoilTelemetryCard(soil, readings),
                const SizedBox(height: 16),
              ],
              if (water.isNotEmpty) ...[
                _buildWaterTelemetryCard(water, readings),
                const SizedBox(height: 16),
              ],
              if (readings.isNotEmpty) ...[
                _buildNormalizedReadingsCard(readings),
                const SizedBox(height: 16),
              ],
            ],
          ],
        ],
      ),
    );
  }

  Widget _buildErrorState(BuildContext context) {
    return SingleChildScrollView(
      padding: const EdgeInsets.all(16),
      child: FluentCard(
        padding: const EdgeInsets.all(20),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.center,
          children: [
            Container(
              width: 56,
              height: 56,
              decoration: BoxDecoration(
                color: AppTheme.rosePastel,
                borderRadius: BorderRadius.circular(16),
              ),
              child: const Icon(
                Icons.cloud_off_rounded,
                color: AppTheme.roseText,
                size: 28,
              ),
            ),
            const SizedBox(height: 14),
            Text(
              iotError ?? AppLocalizations.translate('iot_sync_error'),
              textAlign: TextAlign.center,
              style: const TextStyle(
                fontSize: 15,
                fontWeight: FontWeight.bold,
                color: AppTheme.fluentTextMain,
              ),
            ),
            const SizedBox(height: 8),
            const Text(
              'Hệ thống chưa nhận được phản hồi từ máy chủ IoT. Vui lòng thử đồng bộ lại.',
              textAlign: TextAlign.center,
              style: TextStyle(
                fontSize: 13,
                color: AppTheme.fluentTextMuted,
                height: 1.4,
              ),
            ),
            const SizedBox(height: 16),
            SizedBox(
              width: double.infinity,
              child: ElevatedButton.icon(
                onPressed: isRefreshing ? null : onRefresh,
                icon: const Icon(Icons.refresh_rounded, size: 18),
                label: const Text('Thử kết nối lại'),
                style: ElevatedButton.styleFrom(
                  minimumSize: const Size(48, 48),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildUnassignedEmptyState() {
    return SingleChildScrollView(
      padding: const EdgeInsets.all(16),
      child: Column(
        children: [
          FluentCard(
            padding: const EdgeInsets.all(22),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.center,
              children: [
                Container(
                  width: 68,
                  height: 68,
                  decoration: BoxDecoration(
                    color: AppTheme.butterPastel,
                    borderRadius: BorderRadius.circular(20),
                    border: Border.all(
                      color: AppTheme.butterText.withOpacity(0.25),
                    ),
                  ),
                  child: const Icon(
                    Icons.sensors_off_rounded,
                    color: AppTheme.butterText,
                    size: 34,
                  ),
                ),
                const SizedBox(height: 16),
                Text(
                  emptyTitle ?? AppLocalizations.translate('iot_empty_title'),
                  textAlign: TextAlign.center,
                  style: const TextStyle(
                    fontSize: 17,
                    fontWeight: FontWeight.bold,
                    color: AppTheme.fluentTextMain,
                  ),
                ),
                const SizedBox(height: 10),
                Text(
                  AppLocalizations.translate('iot_empty_subtitle'),
                  textAlign: TextAlign.center,
                  style: const TextStyle(
                    fontSize: 13,
                    color: AppTheme.fluentTextMuted,
                    height: 1.45,
                  ),
                ),
                const SizedBox(height: 16),
                Material(
                  color: AppTheme.mintPastel,
                  borderRadius: BorderRadius.circular(12),
                  child: InkWell(
                    borderRadius: BorderRadius.circular(12),
                    onTap: onContactSupport,
                    child: ConstrainedBox(
                      constraints: const BoxConstraints(minHeight: 44),
                      child: Container(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 14,
                          vertical: 10,
                        ),
                        decoration: BoxDecoration(
                          borderRadius: BorderRadius.circular(12),
                          border: Border.all(
                            color: AppTheme.fluentEmerald.withOpacity(0.25),
                          ),
                        ),
                        child: Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            const Icon(
                              Icons.support_agent_rounded,
                              size: 18,
                              color: AppTheme.fluentEmeraldDark,
                            ),
                            const SizedBox(width: 8),
                            Text(
                              AppLocalizations.translate('iot_hotline_label'),
                              style: const TextStyle(
                                fontSize: 13.5,
                                fontWeight: FontWeight.bold,
                                color: AppTheme.fluentEmeraldDark,
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                  ),
                ),
                const SizedBox(height: 18),
                SizedBox(
                  width: double.infinity,
                  child: ElevatedButton.icon(
                    key: const Key('iot_contact_tech_button'),
                    onPressed: onContactSupport,
                    icon: const Icon(Icons.phone_in_talk_rounded, size: 20),
                    label: Text(
                      contactTechLabel ??
                          AppLocalizations.translate('iot_contact_tech_btn'),
                    ),
                    style: ElevatedButton.styleFrom(
                      backgroundColor: AppTheme.fluentEmerald,
                      foregroundColor: Colors.white,
                      minimumSize: const Size(48, 48),
                      padding: const EdgeInsets.symmetric(vertical: 14),
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(14),
                      ),
                    ),
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildDeviceMetaCard(
    Map<String, dynamic>? meta,
    Map<String, dynamic> apiPage,
    String? updatedAt,
  ) {
    final deviceName = (meta?['name'] ?? '').toString().trim().isNotEmpty
        ? meta!['name'].toString().trim()
        : 'Thiết bị IoT Đã Kết Nối';
    final vendor = (meta?['vendor'] ?? '').toString().trim();
    final deviceType = (meta?['device_type'] ?? '').toString().trim();
    final logoUrl = (meta?['logo_url'] ?? '').toString().trim();
    final powerStatus = (meta?['power_status'] ?? 'UNKNOWN').toString().toUpperCase();
    final batteryLevel = meta?['battery_level'];
    final batteryVoltage = meta?['battery_voltage'];
    final signalDbm = meta?['signal_strength_dbm'];
    final lastReported = (meta?['last_reported_utc'] ?? updatedAt ?? '').toString().trim();

    final bool validLogo =
        logoUrl.startsWith('https://') || logoUrl.startsWith('http://');

    Color statusBg = AppTheme.grayLight;
    Color statusFg = AppTheme.fluentTextMuted;
    if (powerStatus == 'ON') {
      statusBg = AppTheme.mintPastel;
      statusFg = AppTheme.mintText;
    } else if (powerStatus == 'OFF') {
      statusBg = AppTheme.rosePastel;
      statusFg = AppTheme.roseText;
    }

    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        gradient: const LinearGradient(
          colors: [Color(0xFF0F172A), Color(0xFF1E293B)],
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
        ),
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: const Color(0xFF334155)),
        boxShadow: AppTheme.fluentShadow,
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Container(
                width: 44,
                height: 44,
                decoration: BoxDecoration(
                  color: Colors.white.withOpacity(0.1),
                  borderRadius: BorderRadius.circular(12),
                  border: Border.all(color: Colors.white.withOpacity(0.15)),
                ),
                clipBehavior: Clip.antiAlias,
                child: validLogo
                    ? Image.network(
                        logoUrl,
                        fit: BoxFit.cover,
                        errorBuilder: (_, __, ___) => const Icon(
                          Icons.sensors_rounded,
                          color: Colors.white,
                          size: 22,
                        ),
                      )
                    : const Icon(
                        Icons.sensors_rounded,
                        color: Colors.white,
                        size: 22,
                      ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      deviceName,
                      style: const TextStyle(
                        color: Colors.white,
                        fontSize: 15.5,
                        fontWeight: FontWeight.bold,
                      ),
                      overflow: TextOverflow.ellipsis,
                    ),
                    const SizedBox(height: 2),
                    Text(
                      [
                        if (vendor.isNotEmpty) vendor,
                        if (deviceType.isNotEmpty) deviceType,
                      ].join(' · '),
                      style: const TextStyle(
                        color: Color(0xFF94A3B8),
                        fontSize: 12,
                      ),
                      overflow: TextOverflow.ellipsis,
                    ),
                  ],
                ),
              ),
              IconButton(
                key: const Key('iot_manual_refresh_button'),
                onPressed: isRefreshing ? null : onRefresh,
                tooltip: AppLocalizations.translate('iot_refresh_btn'),
                icon: isRefreshing
                    ? const SizedBox(
                        width: 18,
                        height: 18,
                        child: CircularProgressIndicator(
                          strokeWidth: 2,
                          color: Colors.white,
                        ),
                      )
                    : const Icon(Icons.refresh_rounded, color: Colors.white),
              ),
            ],
          ),
          const SizedBox(height: 12),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              _metaPill(
                label: 'Nguồn: $powerStatus',
                bg: statusBg,
                fg: statusFg,
              ),
              if (batteryLevel != null)
                _metaPill(
                  label: 'Pin: ${_fmtNum(batteryLevel)}%',
                  bg: Colors.white.withOpacity(0.12),
                  fg: Colors.white,
                )
              else if (batteryVoltage != null)
                _metaPill(
                  label: 'Áp pin: ${_fmtNum(batteryVoltage)}V',
                  bg: Colors.white.withOpacity(0.12),
                  fg: Colors.white,
                ),
              if (signalDbm != null)
                _metaPill(
                  label: 'Tín hiệu: ${_fmtNum(signalDbm)} dBm',
                  bg: Colors.white.withOpacity(0.12),
                  fg: Colors.white,
                ),
              if (apiPage['render_mode'] != null)
                _metaPill(
                  label: 'Chế độ: ${apiPage['render_mode']}',
                  bg: Colors.white.withOpacity(0.12),
                  fg: Colors.white,
                ),
            ],
          ),
          if (lastReported.isNotEmpty) ...[
            const SizedBox(height: 10),
            Text(
              'Cập nhật gần nhất: $lastReported',
              style: const TextStyle(
                color: Color(0xFFCBD5E1),
                fontSize: 11,
              ),
            ),
          ],
        ],
      ),
    );
  }

  Widget _metaPill({
    required String label,
    required Color bg,
    required Color fg,
  }) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
      decoration: BoxDecoration(
        color: bg,
        borderRadius: BorderRadius.circular(20),
      ),
      child: Text(
        label,
        style: TextStyle(
          color: fg,
          fontSize: 11,
          fontWeight: FontWeight.w600,
        ),
      ),
    );
  }

  Widget _buildViewModeToggle(bool showingWebView) {
    return Container(
      padding: const EdgeInsets.all(4),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: AppTheme.fluentBorder),
      ),
      child: Row(
        children: [
          Expanded(
            child: GestureDetector(
              onTap: () => onToggleViewMode?.call(false),
              child: Container(
                padding: const EdgeInsets.symmetric(vertical: 10),
                decoration: BoxDecoration(
                  color: showingWebView ? AppTheme.fluentEmerald : Colors.transparent,
                  borderRadius: BorderRadius.circular(10),
                ),
                alignment: Alignment.center,
                child: Text(
                  AppLocalizations.translate('iot_view_page_mode'),
                  style: TextStyle(
                    fontSize: 12.5,
                    fontWeight: FontWeight.bold,
                    color: showingWebView ? Colors.white : AppTheme.fluentTextMuted,
                  ),
                ),
              ),
            ),
          ),
          Expanded(
            child: GestureDetector(
              onTap: () => onToggleViewMode?.call(true),
              child: Container(
                padding: const EdgeInsets.symmetric(vertical: 10),
                decoration: BoxDecoration(
                  color: !showingWebView ? AppTheme.fluentEmerald : Colors.transparent,
                  borderRadius: BorderRadius.circular(10),
                ),
                alignment: Alignment.center,
                child: Text(
                  AppLocalizations.translate('iot_view_telemetry_mode'),
                  style: TextStyle(
                    fontSize: 12.5,
                    fontWeight: FontWeight.bold,
                    color: !showingWebView ? Colors.white : AppTheme.fluentTextMuted,
                  ),
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildFallbackBanner(Map<String, dynamic> apiPage) {
    final reason = (webViewErrorReason ?? apiPage['block_reason'] ?? '').toString().trim();
    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: AppTheme.butterPastel,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: AppTheme.butterText.withOpacity(0.3)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              const Icon(
                Icons.info_outline_rounded,
                color: AppTheme.butterText,
                size: 18,
              ),
              const SizedBox(width: 8),
              Expanded(
                child: Text(
                  AppLocalizations.translate('iot_fallback_notice'),
                  style: const TextStyle(
                    fontSize: 12.5,
                    fontWeight: FontWeight.w600,
                    color: AppTheme.butterText,
                  ),
                ),
              ),
            ],
          ),
          if (reason.isNotEmpty) ...[
            const SizedBox(height: 6),
            Text(
              'Mã chẩn đoán: $reason',
              style: const TextStyle(
                fontSize: 11.5,
                color: AppTheme.fluentTextSecondary,
              ),
            ),
          ],
          if (webViewFallback && onRetryWebView != null) ...[
            const SizedBox(height: 8),
            TextButton.icon(
              onPressed: onRetryWebView,
              icon: const Icon(Icons.open_in_browser_rounded, size: 16),
              label: Text(AppLocalizations.translate('iot_retry_load_page')),
              style: TextButton.styleFrom(
                foregroundColor: AppTheme.butterText,
                padding: EdgeInsets.zero,
                tapTargetSize: MaterialTapTargetSize.shrinkWrap,
              ),
            ),
          ],
        ],
      ),
    );
  }

  Widget _buildEmbeddedWebViewCard(Map<String, dynamic> apiPage) {
    final pageUrl = (apiPage['page_url'] ?? '').toString().trim();
    final parsedHost = Uri.tryParse(pageUrl)?.host ?? '';
    return FluentCard(
      padding: const EdgeInsets.all(12),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              const Icon(
                Icons.language_rounded,
                size: 18,
                color: AppTheme.fluentEmerald,
              ),
              const SizedBox(width: 8),
              Expanded(
                child: Text(
                  AppLocalizations.translate('iot_api_page_title'),
                  style: const TextStyle(
                    fontSize: 14,
                    fontWeight: FontWeight.bold,
                    color: AppTheme.fluentTextMain,
                  ),
                ),
              ),
              if (parsedHost.isNotEmpty)
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                  decoration: BoxDecoration(
                    color: AppTheme.mintPastel,
                    borderRadius: BorderRadius.circular(8),
                  ),
                  child: Text(
                    parsedHost,
                    style: const TextStyle(
                      fontSize: 10.5,
                      fontWeight: FontWeight.bold,
                      color: AppTheme.mintText,
                    ),
                  ),
                ),
            ],
          ),
          const SizedBox(height: 10),
          Container(
            height: 520,
            decoration: BoxDecoration(
              borderRadius: BorderRadius.circular(14),
              border: Border.all(color: AppTheme.fluentBorder),
            ),
            clipBehavior: Clip.antiAlias,
            child: webViewWidget,
          ),
        ],
      ),
    );
  }

  Widget _buildConnectedNoTelemetryCard() {
    return FluentCard(
      padding: const EdgeInsets.all(20),
      child: Column(
        children: [
          const Icon(
            Icons.hourglass_empty_rounded,
            size: 36,
            color: AppTheme.fluentTextMuted,
          ),
          const SizedBox(height: 12),
          Text(
            AppLocalizations.translate('iot_no_readings'),
            textAlign: TextAlign.center,
            style: const TextStyle(
              fontSize: 14,
              fontWeight: FontWeight.bold,
              color: AppTheme.fluentTextMain,
            ),
          ),
          const SizedBox(height: 14),
          ElevatedButton.icon(
            onPressed: isRefreshing ? null : onRefresh,
            icon: const Icon(Icons.refresh_rounded, size: 18),
            label: Text(AppLocalizations.translate('iot_refresh_btn')),
          ),
        ],
      ),
    );
  }

  Widget _buildAirTelemetryCard(
    Map<String, dynamic> air,
    List<Map<String, dynamic>> readings,
  ) {
    final temp = air['temperature'] ?? air['temp'];
    final humidity = air['humidity'];
    final pressure = air['pressure'];
    final uv = air['uv_index'];
    final solar = air['solar_radiation'];
    final dewPoint = air['dew_point'];
    final co2 = air['co2'];
    final illumination = air['illumination'];

    return _buildFluentSectionCard(
      title: AppLocalizations.translate('iot_air_env'),
      icon: Icons.air_rounded,
      headerColor: const Color(0xFF0284C7),
      badgeText: _findUnit(readings, const ['air_temp'], '°C'),
      badgeBg: const Color(0xFFE0F2FE),
      badgeFg: const Color(0xFF0369A1),
      children: [
        Row(
          children: [
            Expanded(
              child: _buildFluentMetricTile(
                'Nhiệt độ không khí',
                _fmtWithUnit(temp, '°C'),
                Icons.thermostat_rounded,
                const Color(0xFFEF4444),
              ),
            ),
            const SizedBox(width: 10),
            Expanded(
              child: _buildFluentMetricTile(
                'Độ ẩm không khí',
                _fmtWithUnit(humidity, '%'),
                Icons.water_drop_rounded,
                const Color(0xFF0284C7),
              ),
            ),
          ],
        ),
        const SizedBox(height: 10),
        Row(
          children: [
            Expanded(
              child: _buildFluentMetricTile(
                'Tốc độ & Hướng gió',
                _formatWind(air, readings),
                Icons.wind_power_rounded,
                const Color(0xFF3B82F6),
              ),
            ),
            const SizedBox(width: 10),
            Expanded(
              child: _buildFluentMetricTile(
                'Lượng & Cường độ mưa',
                _formatRainfall(air),
                Icons.umbrella_rounded,
                const Color(0xFF0284C7),
              ),
            ),
          ],
        ),
        const SizedBox(height: 10),
        Row(
          children: [
            Expanded(
              child: _buildFluentMetricTile(
                'Chỉ số UV',
                _fmtNum(uv),
                Icons.wb_sunny_rounded,
                const Color(0xFFF59E0B),
              ),
            ),
            const SizedBox(width: 10),
            Expanded(
              child: _buildFluentMetricTile(
                'Bức xạ mặt trời',
                _fmtWithUnit(solar, 'W/m²'),
                Icons.solar_power_rounded,
                const Color(0xFFEA580C),
              ),
            ),
          ],
        ),
        if (pressure != null || dewPoint != null || co2 != null || illumination != null) ...[
          const SizedBox(height: 10),
          Row(
            children: [
              Expanded(
                child: _buildFluentMetricTile(
                  pressure != null ? 'Áp suất khí quyển' : 'Điểm sương',
                  pressure != null
                      ? _fmtWithUnit(pressure, 'hPa')
                      : _fmtWithUnit(dewPoint, '°C'),
                  Icons.speed_rounded,
                  const Color(0xFF6366F1),
                ),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: _buildFluentMetricTile(
                  co2 != null ? 'Nồng độ CO₂' : 'Cường độ ánh sáng',
                  co2 != null
                      ? _fmtWithUnit(co2, 'ppm')
                      : _fmtWithUnit(illumination, 'lux'),
                  Icons.light_mode_rounded,
                  const Color(0xFF0EA5E9),
                ),
              ),
            ],
          ),
        ],
      ],
    );
  }

  Widget _buildSoilTelemetryCard(
    Map<String, dynamic> soil,
    List<Map<String, dynamic>> readings,
  ) {
    final List<int> availableDepths = <int>[];
    final depthPattern = RegExp(r'^depth_(\d+)cm$');
    for (final key in soil.keys) {
      final match = depthPattern.firstMatch(key);
      if (match != null && soil[key] is Map) {
        final depth = int.tryParse(match.group(1) ?? '');
        if (depth != null) availableDepths.add(depth);
      }
    }
    availableDepths.sort();

    final int? activeDepth = availableDepths.isEmpty
        ? null
        : (availableDepths.contains(selectedSoilDepth)
            ? selectedSoilDepth
            : availableDepths.first);

    final Map<String, dynamic> levelData = activeDepth != null
        ? (_asMap(soil['depth_${activeDepth}cm']) ?? <String, dynamic>{})
        : soil;

    final ecUnit = _findUnit(readings, const ['soil_ec', 'ec'], 'µS/cm');
    final salinityUnit = _findUnit(readings, const ['soil_salinity', 'salinity'], 'ppm');
    final depthLabel = activeDepth != null ? ' (${activeDepth}cm)' : '';

    return _buildFluentSectionCard(
      title: AppLocalizations.translate('iot_soil_env'),
      icon: Icons.layers_rounded,
      headerColor: const Color(0xFFD97706),
      badgeText: activeDepth != null ? '${activeDepth}cm' : 'Telemetry',
      badgeBg: const Color(0xFFFEF3C7),
      badgeFg: const Color(0xFF92400E),
      headerAction: availableDepths.isEmpty
          ? null
          : Container(
              margin: const EdgeInsets.only(top: 8, bottom: 4),
              child: Row(
                children: availableDepths.map((depth) {
                  final bool active = depth == activeDepth;
                  return Expanded(
                    child: Padding(
                      padding: EdgeInsets.only(
                        right: depth == availableDepths.last ? 0 : 6,
                      ),
                      child: GestureDetector(
                        onTap: () => onSelectSoilDepth(depth),
                        child: Container(
                          padding: const EdgeInsets.symmetric(vertical: 6),
                          decoration: BoxDecoration(
                            color: active ? const Color(0xFFFEF3C7) : Colors.white,
                            borderRadius: BorderRadius.circular(8),
                            border: Border.all(
                              color: active
                                  ? const Color(0xFFD97706)
                                  : const Color(0xFFFDE68A),
                            ),
                          ),
                          child: Center(
                            child: Text(
                              'Tầng $depth cm',
                              style: TextStyle(
                                color: active
                                    ? const Color(0xFF78350F)
                                    : const Color(0xFF854D0E),
                                fontSize: 11,
                                fontWeight:
                                    active ? FontWeight.bold : FontWeight.w600,
                              ),
                            ),
                          ),
                        ),
                      ),
                    ),
                  );
                }).toList(),
              ),
            ),
      children: [
        Row(
          children: [
            Expanded(
              child: _buildFluentMetricTile(
                'Độ ẩm đất$depthLabel',
                _fmtWithUnit(levelData['moisture'], '%'),
                Icons.water_drop_rounded,
                const Color(0xFFD97706),
              ),
            ),
            const SizedBox(width: 10),
            Expanded(
              child: _buildFluentMetricTile(
                'Nhiệt độ đất$depthLabel',
                _fmtWithUnit(levelData['temperature'], '°C'),
                Icons.thermostat_rounded,
                const Color(0xFFD97706),
              ),
            ),
          ],
        ),
        const SizedBox(height: 10),
        Row(
          children: [
            Expanded(
              child: _buildFluentMetricTile(
                'Độ pH Đất',
                _fmtNum(levelData['ph']),
                Icons.science_rounded,
                const Color(0xFFD97706),
              ),
            ),
            const SizedBox(width: 10),
            Expanded(
              child: _buildFluentMetricTile(
                'Độ EC',
                _fmtWithUnit(levelData['ec'], ecUnit),
                Icons.bolt_rounded,
                const Color(0xFFD97706),
              ),
            ),
          ],
        ),
        const SizedBox(height: 10),
        Row(
          children: [
            Expanded(
              child: _buildFluentMetricTile(
                'Độ mặn',
                _fmtWithUnit(levelData['salinity'], salinityUnit),
                Icons.grain_rounded,
                const Color(0xFFD97706),
              ),
            ),
            const SizedBox(width: 10),
            Expanded(
              child: _buildFluentMetricTile(
                'Dinh dưỡng N-P-K',
                _formatNpk(levelData['npk']),
                Icons.eco_rounded,
                const Color(0xFFD97706),
              ),
            ),
          ],
        ),
      ],
    );
  }

  Widget _buildWaterTelemetryCard(
    Map<String, dynamic> water,
    List<Map<String, dynamic>> readings,
  ) {
    final levelUnit = water['full_pct'] != null
        ? '%'
        : _findUnit(readings, const ['water_level'], 'm');
    final levelVal = water['full_pct'] ?? water['level'];
    final ecUnit = _findUnit(readings, const ['water_ec'], 'µS/cm');

    return _buildFluentSectionCard(
      title: AppLocalizations.translate('iot_water_env'),
      icon: Icons.water_rounded,
      headerColor: const Color(0xFF059669),
      badgeText: 'Telemetry',
      badgeBg: const Color(0xFFDCFCE7),
      badgeFg: const Color(0xFF15803D),
      children: [
        Row(
          children: [
            Expanded(
              child: _buildFluentMetricTile(
                'pH Nước tưới',
                _fmtNum(water['ph']),
                Icons.science_rounded,
                const Color(0xFF059669),
              ),
            ),
            const SizedBox(width: 10),
            Expanded(
              child: _buildFluentMetricTile(
                'Oxy hòa tan (DO)',
                _fmtWithUnit(water['do'], 'mg/L'),
                Icons.air_rounded,
                const Color(0xFF059669),
              ),
            ),
          ],
        ),
        const SizedBox(height: 10),
        Row(
          children: [
            Expanded(
              child: _buildFluentMetricTile(
                'Độ đục nước',
                _fmtWithUnit(water['turbidity'], 'NTU'),
                Icons.water_damage_rounded,
                const Color(0xFF059669),
              ),
            ),
            const SizedBox(width: 10),
            Expanded(
              child: _buildFluentMetricTile(
                'Mực nước',
                _fmtWithUnit(levelVal, levelUnit),
                Icons.inventory_2_rounded,
                const Color(0xFF059669),
              ),
            ),
          ],
        ),
        if (water['ec'] != null ||
            water['temperature'] != null ||
            water['flow_volume'] != null ||
            water['cumulative_water'] != null) ...[
          const SizedBox(height: 10),
          Row(
            children: [
              Expanded(
                child: _buildFluentMetricTile(
                  water['flow_volume'] != null ? 'Lưu lượng tưới' : 'Độ EC nước',
                  water['flow_volume'] != null
                      ? _fmtWithUnit(water['flow_volume'], 'L/min')
                      : _fmtWithUnit(water['ec'], ecUnit),
                  Icons.waves_rounded,
                  const Color(0xFF059669),
                ),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: _buildFluentMetricTile(
                  water['cumulative_water'] != null
                      ? 'Tổng lượng nước'
                      : 'Nhiệt độ nước',
                  water['cumulative_water'] != null
                      ? _fmtWithUnit(water['cumulative_water'], 'm³')
                      : _fmtWithUnit(water['temperature'], '°C'),
                  Icons.thermostat_rounded,
                  const Color(0xFF059669),
                ),
              ),
            ],
          ),
        ],
      ],
    );
  }

  Widget _buildNormalizedReadingsCard(List<Map<String, dynamic>> readings) {
    return _buildFluentSectionCard(
      title: AppLocalizations.translate('iot_other_metrics'),
      icon: Icons.table_chart_rounded,
      headerColor: AppTheme.fluentEmeraldDark,
      badgeText: '${readings.length} chỉ số',
      badgeBg: AppTheme.mintPastel,
      badgeFg: AppTheme.mintText,
      children: readings.map((item) {
        final label = (item['label'] ?? item['metric_key'] ?? '').toString().trim();
        final unit = (item['unit'] ?? '').toString().trim();
        final value = _fmtWithUnit(item['value'], unit);
        final depthCm = item['depth_cm'];
        final vendor = (item['source_vendor'] ?? '').toString().trim();
        final recordedAt = (item['recorded_at_utc'] ?? '').toString().trim();
        final subtitleParts = <String>[
          if (depthCm != null) '${depthCm}cm',
          if (vendor.isNotEmpty) vendor,
          if (recordedAt.isNotEmpty) recordedAt,
        ];

        return Container(
          margin: const EdgeInsets.only(bottom: 8),
          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
          decoration: BoxDecoration(
            color: const Color(0xFFF8FAFC),
            borderRadius: BorderRadius.circular(10),
            border: Border.all(color: const Color(0xFFE2E8F0)),
          ),
          child: Row(
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      label.isEmpty ? '--' : label,
                      style: const TextStyle(
                        fontSize: 13,
                        fontWeight: FontWeight.w600,
                        color: AppTheme.fluentTextMain,
                      ),
                    ),
                    if (subtitleParts.isNotEmpty) ...[
                      const SizedBox(height: 2),
                      Text(
                        subtitleParts.join(' · '),
                        style: const TextStyle(
                          fontSize: 11,
                          color: AppTheme.fluentTextMuted,
                        ),
                        overflow: TextOverflow.ellipsis,
                      ),
                    ],
                  ],
                ),
              ),
              const SizedBox(width: 12),
              Text(
                value,
                style: const TextStyle(
                  fontSize: 14,
                  fontWeight: FontWeight.bold,
                  color: AppTheme.fluentEmeraldDark,
                ),
              ),
            ],
          ),
        );
      }).toList(),
    );
  }

  Widget _buildFluentSectionCard({
    required String title,
    required IconData icon,
    required Color headerColor,
    required String badgeText,
    required Color badgeBg,
    required Color badgeFg,
    Widget? headerAction,
    required List<Widget> children,
  }) {
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: const Color(0xFFE2E8F0)),
        boxShadow: [
          BoxShadow(
            color: Colors.black.withOpacity(0.03),
            blurRadius: 10,
            offset: const Offset(0, 3),
          ),
        ],
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Expanded(
                child: Row(
                  children: [
                    Icon(icon, color: headerColor, size: 20),
                    const SizedBox(width: 8),
                    Expanded(
                      child: Text(
                        title,
                        style: TextStyle(
                          fontSize: 14.5,
                          fontWeight: FontWeight.bold,
                          color: headerColor,
                        ),
                        overflow: TextOverflow.ellipsis,
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(width: 8),
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                decoration: BoxDecoration(
                  color: badgeBg,
                  borderRadius: BorderRadius.circular(8),
                  border: Border.all(color: badgeFg.withOpacity(0.3)),
                ),
                child: Text(
                  badgeText,
                  style: TextStyle(
                    fontSize: 10.5,
                    fontWeight: FontWeight.bold,
                    color: badgeFg,
                  ),
                ),
              ),
            ],
          ),
          if (headerAction != null) headerAction,
          const SizedBox(height: 12),
          ...children,
        ],
      ),
    );
  }

  Widget _buildFluentMetricTile(
    String label,
    String value,
    IconData icon,
    Color color,
  ) {
    return Container(
      padding: const EdgeInsets.all(10),
      decoration: BoxDecoration(
        color: const Color(0xFFF8FAFC),
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: const Color(0xFFE2E8F0)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Icon(icon, size: 14, color: color),
              const SizedBox(width: 4),
              Expanded(
                child: Text(
                  label,
                  style: const TextStyle(
                    fontSize: 10.5,
                    color: Color(0xFF64748B),
                    fontWeight: FontWeight.w600,
                  ),
                  overflow: TextOverflow.ellipsis,
                ),
              ),
            ],
          ),
          const SizedBox(height: 6),
          Text(
            value,
            style: const TextStyle(
              fontSize: 15.5,
              fontWeight: FontWeight.w900,
              color: Color(0xFF0F172A),
            ),
            overflow: TextOverflow.ellipsis,
          ),
        ],
      ),
    );
  }
}
