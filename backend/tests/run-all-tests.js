require('dotenv').config();
const { run } = require('./test-framework');

require('./suites/01_auth.test');
require('./suites/02_farms_gis.test');
require('./suites/03_plants_qr.test');
require('./suites/04_supplies.test');
require('./suites/05_vietgap.test');
require('./suites/06_iot_notifications.test');
require('./suites/07_html_integrity.test');
require('./suites/08_durian_ri6_sample_data.test');
require('./suites/09_phase1_phase2_verification.test');
require('./suites/10_meteo_weather_service.test');
require('./suites/11_nfc_gps_lifecycle.test');
require('./suites/12_nfc_security_geofence.test');
require('./suites/12_soft_delete_and_audit.test');
require('./suites/13_ai_training_security.test');
require('./suites/13_email_alert_and_data_scrubbing.test');
require('./suites/14_data_streaming_and_ingestion.test');
require('./suites/15_rate_limit_and_anti_freeze.test');
require('./suites/16_smart_performance_and_sync.test');
require('./suites/17_v135_hashchain_offline_migration.test');
require('./suites/18_flutter_mobile_v135_security_sync.test');
require('./suites/19_bi_analytics_and_i18n.test');
require('./suites/20_iso_hardening_compliance.test');
require('./suites/21_iso_29119_qc_qa_master.test');
require('./suites/22_iso_19115_gps_gis_compliance.test');
require('./suites/23_modular_architecture_and_schema_parity.test');
require('./suites/24_be_mam_agent_iso42001.test');
require('./suites/25_security_hardening_iso27001.test');
require('./suites/26_enterprise_erp_crypto_perf_iso.test');
require('./suites/27_iso_report_routing_offline_perf.test');
require('./suites/28_enterprise_e2e_pdf_apm_k6.test');
require('./suites/29_iso27001_zero_trust_mfa_dlp.test');
require('./suites/30_multichannel_notification_hub.test');
require('./suites/31_enterprise_ai_agent_v3.test');
require('./suites/32_cache_busting_area_audit_autorefresh.test');
require('./suites/33_iso_envelope_crypto_and_rotation.test');
require('./suites/34_network_ip_spoof_and_admin_cookie.test');
require('./suites/35_nas_pg16_parity_and_least_privilege.test');
require('./suites/36_redis_reconnect_auth_cache_and_streams.test');
require('./suites/37_nas_async_storage_magic_bytes_acl.test');
require('./suites/38_cursor_pagination_etag_and_perf_budget.test');
require('./suites/39_module7_8_admin_csrf_routes_media_acl.test');
require('./suites/40_module9_10_backup_crypto_and_mobile_p1.test');
require('./suites/43_iot_security_crypto_ssrf.test');
require('./suites/44_iot_pull_normalizer_api.test');
require('./suites/45_iot_ui_iso_seo_charts.test');
require('./suites/46_phase1_enterprise_hardening.test');
require('./suites/47_phase2_enterprise_engineering.test');
require('./suites/48_phase3_enterprise_governance.test');
require('./suites/49_phase4_over9_excellence.test');
require('./suites/50_xautoclaim_webpush_isolation.test');
require('./suites/51_phase5_fcm_dlq_partition_drill.test');
require('./suites/52_phase5_csp_alertmanager_chaos_a11y.test');
require('./suites/53_costs_image_and_iot_media_parity.test');
require('./suites/54_gs1_checkdigit_and_origin.test');
require('./suites/55_gs1_dualdb_rfid_api.test');
require('./suites/56_gs1_seo_ssr_resolver.test');
require('./suites/57_gs1_epcis_outbox_worker.test');
require('./suites/58_gs1_linktype_nfc_and_web_routers.test');
require('./suites/59_iot_commercial_qc_grid_2027.test');
require('./suites/60_alert_threshold_iso_gs1.test');
require('./suites/61_alert_dedup_fcm_parity.test');
require('./suites/62_legal_compliance_and_account_deletion.test');
require('./suites/63_pii_anonymization_and_worker_isolation.test');
require('./suites/64_web_lazy_modals_and_modules.test');
require('./suites/65_ws_pubsub_and_scale_readiness.test');
require('./suites/66_owasp_asvs_security_regression.test');
require('./suites/67_iot_devices_ssot_unification.test');
require('./suites/68_sprint1_lucian_v2_and_admin_lazy.test');
require('./suites/69_sprint2_user_strangler_and_ux.test');
require('./suites/70_sprint3_admin_strangler_and_gis.test');
require('./suites/71_iso_wcag_and_perf_certification_gate.test');
require('./suites/72_user_guide_sop_and_lucian_tour.test');
require('./suites/73_user_guide_integration_and_wcag_gate.test');
require('./suites/74_v2_public_strangler_and_ux.test');
require('./suites/75_v2_user_strangler_and_ux.test');
require('./suites/76_v2_admin_strangler_and_ux.test');
require('./suites/77_v2_release_version_parity_and_perf_gate.test');
require('./suites/78_be_mam_vercel_sdk_streaming_and_iot_tool.test');
require('./suites/79_backend_strangler_and_sub_gateway_gate.test');
require('./suites/80_mobile_sse_parity_and_a11y_gate.test');
require('./suites/81_owasp_pentest_and_load_gate.test');

async function main() {
  try {
    const results = await run(false);
    if (results.failed > 0) {
      process.exit(1);
    } else {
      process.exit(0);
    }
  } catch (err) {
    console.error('Fatal test execution failure:', err);
    process.exit(1);
  }
}

if (require.main === module) {
  main();
}

module.exports = { runAllTests: () => run(true) };
