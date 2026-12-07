-- +migrate Up

CREATE EXTENSION IF NOT EXISTS pgcrypto;

ALTER TABLE public.users ADD COLUMN IF NOT EXISTS phone_bidx VARCHAR(64);
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS email_bidx VARCHAR(64);

CREATE INDEX IF NOT EXISTS idx_users_phone_bidx
  ON public.users (phone_bidx)
  WHERE phone_bidx IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_users_email_bidx
  ON public.users (email_bidx)
  WHERE email_bidx IS NOT NULL;

CREATE OR REPLACE FUNCTION public.prevent_audit_mutation()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  RAISE EXCEPTION 'Audit logs are immutable (Append-Only): % on % is prohibited', TG_OP, TG_TABLE_NAME
    USING ERRCODE = 'insufficient_privilege';
END;
$$;

DROP TRIGGER IF EXISTS trg_audit_logs_immutable ON public.audit_logs;
CREATE TRIGGER trg_audit_logs_immutable
  BEFORE UPDATE OR DELETE ON public.audit_logs
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_audit_mutation();

DROP TRIGGER IF EXISTS trg_data_audit_logs_immutable ON public.data_audit_logs;
CREATE TRIGGER trg_data_audit_logs_immutable
  BEFORE UPDATE OR DELETE ON public.data_audit_logs
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_audit_mutation();

DROP TRIGGER IF EXISTS trg_nfc_security_audit_logs_immutable ON public.nfc_security_audit_logs;
CREATE TRIGGER trg_nfc_security_audit_logs_immutable
  BEFORE UPDATE OR DELETE ON public.nfc_security_audit_logs
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_audit_mutation();

CREATE OR REPLACE FUNCTION public.trg_fn_nfc_anti_replay()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF OLD.last_counter IS NOT NULL AND NEW.last_counter IS NOT NULL AND NEW.last_counter < OLD.last_counter THEN
    RAISE EXCEPTION 'NFC Replay Attack Detected: counter rollback (% -> %) on tag %',
      OLD.last_counter, NEW.last_counter, OLD.nfc_uid
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_nfc_anti_replay ON public.nfc_tags_inventory;
CREATE TRIGGER trg_nfc_anti_replay
  BEFORE UPDATE ON public.nfc_tags_inventory
  FOR EACH ROW
  EXECUTE FUNCTION public.trg_fn_nfc_anti_replay();

CREATE OR REPLACE FUNCTION public.trg_fn_plant_logs_hash_chain()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, extensions
AS $$
DECLARE
  v_prev_hash text;
BEGIN
  IF NEW.prev_log_hash IS NULL OR NEW.prev_log_hash = '' THEN
    SELECT record_hash INTO v_prev_hash
    FROM public.plant_logs
    WHERE plant_id IS NOT DISTINCT FROM NEW.plant_id
      AND record_hash IS NOT NULL
    ORDER BY id DESC
    LIMIT 1;

    NEW.prev_log_hash := COALESCE(
      v_prev_hash,
      'GENESIS_00000000000000000000000000000000000000000000000000000000'
    );
  END IF;

  IF NEW.record_hash IS NULL OR NEW.record_hash = '' THEN
    NEW.record_hash := encode(
      digest(
        concat_ws(
          '|',
          COALESCE(NEW.plant_id::text, ''),
          COALESCE(NEW.log_date::text, ''),
          COALESCE(NEW.log_type, ''),
          COALESCE(NEW.note, ''),
          COALESCE(NEW.batch_code, ''),
          NEW.prev_log_hash
        ),
        'sha256'
      ),
      'hex'
    );
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_plant_logs_hash_chain ON public.plant_logs;
CREATE TRIGGER trg_plant_logs_hash_chain
  BEFORE INSERT ON public.plant_logs
  FOR EACH ROW
  EXECUTE FUNCTION public.trg_fn_plant_logs_hash_chain();

UPDATE public.plants
SET latitude = NULL, longitude = NULL
WHERE (latitude IS NOT NULL AND (latitude < -90 OR latitude > 90))
   OR (longitude IS NOT NULL AND (longitude < -180 OR longitude > 180));

UPDATE public.farms
SET latitude = NULL, longitude = NULL
WHERE (latitude IS NOT NULL AND (latitude < -90 OR latitude > 90))
   OR (longitude IS NOT NULL AND (longitude < -180 OR longitude > 180));

ALTER TABLE public.plants DROP CONSTRAINT IF EXISTS chk_plants_wgs84_lat;
ALTER TABLE public.plants
  ADD CONSTRAINT chk_plants_wgs84_lat CHECK (latitude IS NULL OR (latitude >= -90 AND latitude <= 90));

ALTER TABLE public.plants DROP CONSTRAINT IF EXISTS chk_plants_wgs84_lng;
ALTER TABLE public.plants
  ADD CONSTRAINT chk_plants_wgs84_lng CHECK (longitude IS NULL OR (longitude >= -180 AND longitude <= 180));

ALTER TABLE public.farms DROP CONSTRAINT IF EXISTS chk_farms_wgs84_lat;
ALTER TABLE public.farms
  ADD CONSTRAINT chk_farms_wgs84_lat CHECK (latitude IS NULL OR (latitude >= -90 AND latitude <= 90));

ALTER TABLE public.farms DROP CONSTRAINT IF EXISTS chk_farms_wgs84_lng;
ALTER TABLE public.farms
  ADD CONSTRAINT chk_farms_wgs84_lng CHECK (longitude IS NULL OR (longitude >= -180 AND longitude <= 180));

ALTER TABLE public.supplies ADD COLUMN IF NOT EXISTS currency_code char(3) NOT NULL DEFAULT 'VND';
ALTER TABLE public.supply_usages ADD COLUMN IF NOT EXISTS currency_code char(3) NOT NULL DEFAULT 'VND';
ALTER TABLE public.fixed_assets ADD COLUMN IF NOT EXISTS currency_code char(3) NOT NULL DEFAULT 'VND';

ALTER TABLE public.supplies DROP CONSTRAINT IF EXISTS chk_supplies_currency_iso4217;
ALTER TABLE public.supplies ADD CONSTRAINT chk_supplies_currency_iso4217 CHECK (currency_code ~ '^[A-Z]{3}$');

ALTER TABLE public.supply_usages DROP CONSTRAINT IF EXISTS chk_supply_usages_currency_iso4217;
ALTER TABLE public.supply_usages ADD CONSTRAINT chk_supply_usages_currency_iso4217 CHECK (currency_code ~ '^[A-Z]{3}$');

ALTER TABLE public.fixed_assets DROP CONSTRAINT IF EXISTS chk_fixed_assets_currency_iso4217;
ALTER TABLE public.fixed_assets ADD CONSTRAINT chk_fixed_assets_currency_iso4217 CHECK (currency_code ~ '^[A-Z]{3}$');

ALTER TABLE public.supplies DROP CONSTRAINT IF EXISTS chk_supplies_non_negative;
ALTER TABLE public.supplies ADD CONSTRAINT chk_supplies_non_negative
  CHECK (
    unit_price >= 0
    AND COALESCE(stock_quantity, 0) >= 0
    AND COALESCE(package_qty, 0) >= 0
    AND COALESCE(package_price, 0) >= 0
  );

ALTER TABLE public.supply_usages DROP CONSTRAINT IF EXISTS chk_supply_usages_non_negative;
ALTER TABLE public.supply_usages ADD CONSTRAINT chk_supply_usages_non_negative
  CHECK (quantity >= 0 AND unit_price >= 0 AND total_cost >= 0);

ALTER TABLE public.fixed_assets DROP CONSTRAINT IF EXISTS chk_fixed_assets_non_negative;
ALTER TABLE public.fixed_assets ADD CONSTRAINT chk_fixed_assets_non_negative
  CHECK (cost >= 0 AND life > 0);

ALTER TABLE public.farms DROP CONSTRAINT IF EXISTS chk_farms_w3c_did;
ALTER TABLE public.farms ADD CONSTRAINT chk_farms_w3c_did
  CHECK (global_did IS NULL OR global_did ~ '^did:[a-z0-9]+:');

ALTER TABLE public.plants DROP CONSTRAINT IF EXISTS chk_plants_w3c_did;
ALTER TABLE public.plants ADD CONSTRAINT chk_plants_w3c_did
  CHECK (global_did IS NULL OR global_did ~ '^did:[a-z0-9]+:');

CREATE INDEX IF NOT EXISTS idx_ai_knowledge_articles_created_by ON public.ai_knowledge_articles (created_by);
CREATE INDEX IF NOT EXISTS idx_ai_training_logs_admin_id ON public.ai_training_logs (admin_id);
CREATE INDEX IF NOT EXISTS idx_ai_training_qa_created_by ON public.ai_training_qa (created_by);
CREATE INDEX IF NOT EXISTS idx_ai_unanswered_queries_user_id ON public.ai_unanswered_queries (user_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_user_id ON public.audit_logs (user_id);
CREATE INDEX IF NOT EXISTS idx_data_audit_logs_user_id ON public.data_audit_logs (user_id);
CREATE INDEX IF NOT EXISTS idx_devices_farm_id ON public.devices (farm_id);
CREATE INDEX IF NOT EXISTS idx_farms_created_by ON public.farms (created_by);
CREATE INDEX IF NOT EXISTS idx_fixed_assets_user_id ON public.fixed_assets (user_id);
CREATE INDEX IF NOT EXISTS idx_nfc_security_audit_logs_farm_id ON public.nfc_security_audit_logs (farm_id);
CREATE INDEX IF NOT EXISTS idx_nfc_security_audit_logs_plant_id ON public.nfc_security_audit_logs (plant_id);
CREATE INDEX IF NOT EXISTS idx_nfc_security_audit_logs_scanned_by ON public.nfc_security_audit_logs (scanned_by);
CREATE INDEX IF NOT EXISTS idx_nfc_tags_inventory_created_by ON public.nfc_tags_inventory (created_by);
CREATE INDEX IF NOT EXISTS idx_nfc_tags_inventory_plant_id ON public.nfc_tags_inventory (plant_id);
CREATE INDEX IF NOT EXISTS idx_password_reset_requests_user_id ON public.password_reset_requests (user_id);
CREATE INDEX IF NOT EXISTS idx_plant_logs_created_by ON public.plant_logs (created_by);
CREATE INDEX IF NOT EXISTS idx_plant_media_plant_id ON public.plant_media (plant_id);
CREATE INDEX IF NOT EXISTS idx_plant_schemas_created_by ON public.plant_schemas (created_by);
CREATE INDEX IF NOT EXISTS idx_plants_assigned_to_user_id ON public.plants (assigned_to_user_id);
CREATE INDEX IF NOT EXISTS idx_plants_created_by ON public.plants (created_by);
CREATE INDEX IF NOT EXISTS idx_plants_nfc_tagged_by ON public.plants (nfc_tagged_by);
CREATE INDEX IF NOT EXISTS idx_plants_schema_id ON public.plants (schema_id);
CREATE INDEX IF NOT EXISTS idx_supplies_farm_id ON public.supplies (farm_id);
CREATE INDEX IF NOT EXISTS idx_supplies_user_id ON public.supplies (user_id);
CREATE INDEX IF NOT EXISTS idx_supply_usages_plant_id ON public.supply_usages (plant_id);
CREATE INDEX IF NOT EXISTS idx_supply_usages_supply_id ON public.supply_usages (supply_id);
CREATE INDEX IF NOT EXISTS idx_supply_usages_user_id ON public.supply_usages (user_id);
CREATE INDEX IF NOT EXISTS idx_user_activities_user_id ON public.user_activities (user_id);
CREATE INDEX IF NOT EXISTS idx_user_alert_rules_farm_id ON public.user_alert_rules (farm_id);
CREATE INDEX IF NOT EXISTS idx_user_alert_rules_user_id ON public.user_alert_rules (user_id);
CREATE INDEX IF NOT EXISTS idx_user_notifications_farm_id ON public.user_notifications (farm_id);
CREATE INDEX IF NOT EXISTS idx_user_notifications_user_id ON public.user_notifications (user_id);
CREATE INDEX IF NOT EXISTS idx_users_farm_id ON public.users (farm_id);
CREATE INDEX IF NOT EXISTS idx_users_parent_user_id ON public.users (parent_user_id);

CREATE INDEX IF NOT EXISTS idx_plants_farm_active_cursor
  ON public.plants (farm_id, id DESC)
  INCLUDE (tree_code, plot_code, health_status, public_slug)
  WHERE is_deleted IS NOT TRUE;

CREATE INDEX IF NOT EXISTS idx_plant_logs_phi_timeline
  ON public.plant_logs (plant_id, log_date DESC, id DESC)
  INCLUDE (log_type, record_hash)
  WHERE is_deleted IS NOT TRUE;

CREATE UNIQUE INDEX IF NOT EXISTS idx_plants_public_slug_active
  ON public.plants (public_slug)
  WHERE is_deleted IS NOT TRUE AND is_public = true;
