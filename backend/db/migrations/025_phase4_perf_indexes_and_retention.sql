-- +migrate Up
-- Phase 4: Time-Series Performance Indexes & Data Retention Policy (NĐ 13/2023 & ISO 25012)

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'audit_logs') THEN
    CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON public.audit_logs (created_at DESC);
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'data_audit_logs') THEN
    CREATE INDEX IF NOT EXISTS idx_data_audit_logs_created_at ON public.data_audit_logs (created_at DESC);
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'iot_readings') THEN
    CREATE INDEX IF NOT EXISTS idx_iot_readings_device_metric_time ON public.iot_readings (device_id, metric_key, recorded_at DESC);
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'farm_iot_sensors') THEN
    CREATE INDEX IF NOT EXISTS idx_farm_iot_sensors_module_updated ON public.farm_iot_sensors (source_module_id, updated_at DESC);
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.purge_expired_operational_data(retention_days INT DEFAULT 90)
RETURNS INT
LANGUAGE plpgsql
AS $$
DECLARE
  deleted_total INT := 0;
  v_count INT := 0;
  v_days INT := GREATEST(30, COALESCE(retention_days, 90));
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'iot_readings') THEN
    DELETE FROM public.iot_readings
    WHERE recorded_at < NOW() - make_interval(days => v_days);
    GET DIAGNOSTICS v_count = ROW_COUNT;
    deleted_total := deleted_total + v_count;
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'user_notifications') THEN
    DELETE FROM public.user_notifications
    WHERE (is_read = true OR is_archived = true)
      AND severity <> 'danger'
      AND created_at < NOW() - make_interval(days => v_days);
    GET DIAGNOSTICS v_count = ROW_COUNT;
    deleted_total := deleted_total + v_count;
  END IF;

  RETURN deleted_total;
END;
$$;
