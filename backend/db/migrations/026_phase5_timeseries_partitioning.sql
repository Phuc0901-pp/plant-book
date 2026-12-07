-- +migrate Up
-- Phase 5: Non-destructive Monthly Range Partitioning for High-Volume Time-Series Tables

CREATE TABLE IF NOT EXISTS public.iot_telemetry_partitioned (
  id BIGSERIAL,
  farm_id INT NOT NULL,
  device_id INT,
  metric_key VARCHAR(80) NOT NULL,
  metric_value NUMERIC(14,4),
  raw_payload JSONB DEFAULT '{}'::jsonb,
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (id, recorded_at)
) PARTITION BY RANGE (recorded_at);

CREATE TABLE IF NOT EXISTS public.iot_telemetry_partitioned_default
  PARTITION OF public.iot_telemetry_partitioned DEFAULT;

CREATE INDEX IF NOT EXISTS idx_iot_telemetry_part_farm_time
  ON public.iot_telemetry_partitioned (farm_id, recorded_at DESC);

CREATE TABLE IF NOT EXISTS public.audit_logs_partitioned (
  id BIGSERIAL,
  actor_user_id INT,
  action VARCHAR(120) NOT NULL,
  entity_type VARCHAR(80),
  entity_id VARCHAR(120),
  payload JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (id, created_at)
) PARTITION BY RANGE (created_at);

CREATE TABLE IF NOT EXISTS public.audit_logs_partitioned_default
  PARTITION OF public.audit_logs_partitioned DEFAULT;

CREATE INDEX IF NOT EXISTS idx_audit_logs_part_actor_time
  ON public.audit_logs_partitioned (actor_user_id, created_at DESC);

CREATE OR REPLACE FUNCTION public.ensure_monthly_partitions(months_ahead INT DEFAULT 3)
RETURNS INT
LANGUAGE plpgsql
AS $$
DECLARE
  v_ahead INT := LEAST(12, GREATEST(0, COALESCE(months_ahead, 3)));
  v_idx INT;
  v_start TIMESTAMPTZ;
  v_end TIMESTAMPTZ;
  v_suffix TEXT;
  v_ensured INT := 0;
BEGIN
  FOR v_idx IN 0..v_ahead LOOP
    v_start := date_trunc('month', NOW()) + make_interval(months => v_idx);
    v_end := v_start + INTERVAL '1 month';
    v_suffix := to_char(v_start, 'YYYY_MM');

    EXECUTE format(
      'CREATE TABLE IF NOT EXISTS public.iot_telemetry_partitioned_%s PARTITION OF public.iot_telemetry_partitioned FOR VALUES FROM (%L) TO (%L);',
      v_suffix, v_start, v_end
    );
    EXECUTE format(
      'CREATE TABLE IF NOT EXISTS public.audit_logs_partitioned_%s PARTITION OF public.audit_logs_partitioned FOR VALUES FROM (%L) TO (%L);',
      v_suffix, v_start, v_end
    );
    v_ensured := v_ensured + 2;
  END LOOP;

  RETURN v_ensured;
END;
$$;

SELECT public.ensure_monthly_partitions(3);
