-- +migrate Up

ALTER TABLE public.farm_iot_modules
  ADD COLUMN IF NOT EXISTS uid_bindings JSONB NOT NULL DEFAULT '[]'::jsonb;
