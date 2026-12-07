const fs = require('fs');
const path = require('path');
const { describe, it, expect } = require('../test-framework');
const {
  IOT_QC_FLAGS,
  evaluateTelemetryQcFlag,
  quantizeToRegionGrid,
  buildAnonymizedTelemetryRecord,
} = require('../../modules/gs1/iot.commercial.qc');

describe('Suite 59: Phase 4 IoT Telemetry QC Flag, Regional Grid & 2027+ Commercial Prep', () => {
  it('59.1 [IOT-QC-FLAGS] classifies GOOD, BAD, SUSPECT, and MISSING sensor values deterministically', () => {
    expect(evaluateTelemetryQcFlag('temperature_c', 28.5)).toBe(IOT_QC_FLAGS.GOOD);
    expect(evaluateTelemetryQcFlag('soil_ph', 6.2)).toBe(IOT_QC_FLAGS.GOOD);
    expect(evaluateTelemetryQcFlag('soil_moisture_10cm', 140)).toBe(IOT_QC_FLAGS.BAD);
    expect(evaluateTelemetryQcFlag('soil_ph', 1.2)).toBe(IOT_QC_FLAGS.BAD);
    expect(evaluateTelemetryQcFlag('custom_lux', 2500000)).toBe(IOT_QC_FLAGS.SUSPECT);
    expect(evaluateTelemetryQcFlag('temperature_c', null)).toBe(IOT_QC_FLAGS.MISSING);
  });

  it('59.2 [REGION-GRID-ANON] quantizes WGS-84 coordinates into ~5.5km grids and strips farm/device identity', () => {
    const g1 = quantizeToRegionGrid(10.9234, 107.2411);
    const g2 = quantizeToRegionGrid(10.9489, 107.2012);
    expect(g1).toBe('VN-G5KM-10.90_107.20');
    expect(g2).toBe(g1);
    expect(quantizeToRegionGrid(95, 107)).toBe(null);

    const rec = buildAnonymizedTelemetryRecord({
      metricKey: 'soil_moisture_10cm',
      value: 64.5,
      lat: 10.9234,
      lng: 107.2411,
    });
    expect(rec.qc_flag).toBe(IOT_QC_FLAGS.GOOD);
    expect(rec.commercial_consent).toBe(false);
    expect(rec.region_grid_id).toBe('VN-G5KM-10.90_107.20');
    expect(rec.farm_id).toBe(undefined);
    expect(rec.device_id).toBe(undefined);
  });

  it('59.3 [DUAL-DB-VIEW-SPEC] verifies 029 migration k-anonymity (>=3 farms), partial index, and spec parity', () => {
    const sql = fs.readFileSync(
      path.join(__dirname, '../../db/migrations/029_iot_telemetry_qc_grid_commercial_2027.sql'),
      'utf8'
    );
    const spec = fs.readFileSync(
      path.join(__dirname, '../../../docs/IOT_COMMERCIAL_DATA_SPEC_2027.md'),
      'utf8'
    );
    expect(sql.includes('v_iot_regional_commercial_2027')).toBe(true);
    expect(sql.includes('HAVING COUNT(DISTINCT farm_id) >= 3')).toBe(true);
    expect(sql.includes('WHERE qc_flag = 1 AND commercial_consent = true')).toBe(true);
    expect(spec.includes('qc_flag')).toBe(true);
    expect(spec.includes('VN-G5KM')).toBe(true);
  });
});
