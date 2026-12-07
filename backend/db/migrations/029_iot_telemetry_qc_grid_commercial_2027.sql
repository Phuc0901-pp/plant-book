-- +migrate Up
-- Phase 4 (2027+ Prep): IoT Telemetry QC Flag, K-Anonymous Regional Grid & Opt-in Consent
-- Non-destructive on partitioned timeseries table; Dual-DB (NAS PostgreSQL <-> Supabase) compatible.

ALTER TABLE public.iot_telemetry_partitioned
  ADD COLUMN IF NOT EXISTS qc_flag SMALLINT NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS region_grid_id VARCHAR(32),
  ADD COLUMN IF NOT EXISTS commercial_consent BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE public.iot_telemetry_partitioned
  DROP CONSTRAINT IF EXISTS chk_iot_telemetry_qc_flag;

ALTER TABLE public.iot_telemetry_partitioned
  ADD CONSTRAINT chk_iot_telemetry_qc_flag CHECK (qc_flag IN (1, 2, 3, 9));

CREATE INDEX IF NOT EXISTS idx_iot_telemetry_commercial_grid
  ON public.iot_telemetry_partitioned (region_grid_id, metric_key, recorded_at DESC)
  WHERE qc_flag = 1 AND commercial_consent = true;

CREATE OR REPLACE VIEW public.v_iot_regional_commercial_2027 AS
SELECT
  region_grid_id,
  metric_key,
  date_trunc('hour', recorded_at) AS bucket_hour,
  COUNT(*)::bigint AS sample_count,
  COUNT(DISTINCT farm_id)::bigint AS farm_count,
  ROUND(AVG(metric_value)::numeric, 4) AS avg_value,
  MIN(metric_value) AS min_value,
  MAX(metric_value) AS max_value
FROM public.iot_telemetry_partitioned
WHERE qc_flag = 1
  AND commercial_consent = true
  AND region_grid_id IS NOT NULL
GROUP BY region_grid_id, metric_key, date_trunc('hour', recorded_at)
HAVING COUNT(DISTINCT farm_id) >= 3;
