-- +migrate Up

CREATE TABLE IF NOT EXISTS public.farm_iot_modules (
  id SERIAL PRIMARY KEY,
  customer_id INTEGER REFERENCES public.users(id) ON DELETE SET NULL,
  farm_id INTEGER NOT NULL REFERENCES public.farms(id) ON DELETE CASCADE,
  device_id INTEGER REFERENCES public.devices(id) ON DELETE SET NULL,
  device_name VARCHAR(160) NOT NULL,
  device_type VARCHAR(80) NOT NULL DEFAULT 'weather_station',
  vendor_name VARCHAR(120) NOT NULL DEFAULT '',
  vendor_logo_url TEXT NOT NULL DEFAULT '',
  protocol_preset VARCHAR(40) NOT NULL DEFAULT 'custom',
  http_method VARCHAR(10) NOT NULL DEFAULT 'GET' CHECK (http_method IN ('GET', 'POST')),
  api_page_url TEXT NOT NULL,
  telemetry_api_url TEXT NOT NULL DEFAULT '',
  request_body_encrypted TEXT NOT NULL DEFAULT '',
  headers_encrypted TEXT NOT NULL DEFAULT '',
  poll_interval_sec INTEGER NOT NULL DEFAULT 300,
  render_mode VARCHAR(32) NOT NULL DEFAULT 'AUTO',
  iframe_blocked BOOLEAN NOT NULL DEFAULT false,
  last_response_type VARCHAR(64) NOT NULL DEFAULT '',
  last_http_status INTEGER,
  last_error TEXT NOT NULL DEFAULT '',
  last_pulled_at TIMESTAMPTZ,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_farm_iot_modules_farm_active
  ON public.farm_iot_modules (farm_id, is_active);

ALTER TABLE public.farm_iot_sensors
  ADD COLUMN IF NOT EXISTS normalized_readings JSONB DEFAULT '[]'::jsonb;

ALTER TABLE public.farm_iot_sensors
  ADD COLUMN IF NOT EXISTS device_meta JSONB DEFAULT '{}'::jsonb;

ALTER TABLE public.farm_iot_sensors
  ADD COLUMN IF NOT EXISTS source_module_id INTEGER REFERENCES public.farm_iot_modules(id) ON DELETE SET NULL;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'plantbook_app') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.farm_iot_modules TO plantbook_app;
    GRANT USAGE, SELECT ON SEQUENCE public.farm_iot_modules_id_seq TO plantbook_app;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'plantbook_migrator') THEN
    GRANT ALL PRIVILEGES ON TABLE public.farm_iot_modules TO plantbook_migrator;
    GRANT ALL PRIVILEGES ON SEQUENCE public.farm_iot_modules_id_seq TO plantbook_migrator;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'plantbook_readonly') THEN
    GRANT SELECT ON TABLE public.farm_iot_modules TO plantbook_readonly;
    GRANT SELECT ON SEQUENCE public.farm_iot_modules_id_seq TO plantbook_readonly;
  END IF;
END $$;
