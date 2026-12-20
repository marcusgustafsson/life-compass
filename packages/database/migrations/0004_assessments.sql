CREATE TABLE kompass.assessments (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 workspace_id uuid NOT NULL REFERENCES kompass.workspaces(id),
 title text NOT NULL CHECK(length(btrim(title)) BETWEEN 1 AND 80),
 assessed_on date NOT NULL,
 recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 capture_transaction xid8 NOT NULL DEFAULT pg_current_xact_id(),
 UNIQUE(workspace_id,id)
);
CREATE TABLE kompass.assessment_entries (
 workspace_id uuid NOT NULL,
 assessment_id uuid NOT NULL,
 area_id uuid NOT NULL,
 area_title text NOT NULL CHECK(length(area_title) BETWEEN 1 AND 80),
 satisfaction integer NOT NULL CHECK(satisfaction BETWEEN 1 AND 10),
 importance integer NOT NULL CHECK(importance BETWEEN 1 AND 10),
 desired text NOT NULL DEFAULT '' CHECK(length(desired)<=2000),
 priority text NOT NULL DEFAULT '' CHECK(length(priority)<=2000),
 reflection text NOT NULL DEFAULT '' CHECK(length(reflection)<=2000),
 improvement text NOT NULL DEFAULT '' CHECK(length(improvement)<=2000),
 PRIMARY KEY(workspace_id,assessment_id,area_id),
 FOREIGN KEY(workspace_id,assessment_id) REFERENCES kompass.assessments(workspace_id,id),
 FOREIGN KEY(workspace_id,area_id) REFERENCES kompass.compass_items(workspace_id,id)
);
CREATE INDEX assessments_history ON kompass.assessments(workspace_id,assessed_on DESC,recorded_at DESC);
--> statement-breakpoint
DO $$ DECLARE t text; BEGIN
 FOREACH t IN ARRAY ARRAY['assessments','assessment_entries'] LOOP
  EXECUTE format('ALTER TABLE kompass.%I ENABLE ROW LEVEL SECURITY',t);
  EXECUTE format('ALTER TABLE kompass.%I FORCE ROW LEVEL SECURITY',t);
  EXECUTE format('CREATE POLICY authorized_content ON kompass.%I TO kompass_app USING (EXISTS(SELECT 1 FROM kompass.workspaces w WHERE w.id=workspace_id)) WITH CHECK (EXISTS(SELECT 1 FROM kompass.workspaces w WHERE w.id=workspace_id))',t);
  EXECUTE format('CREATE POLICY maintenance ON kompass.%I TO %I USING(true) WITH CHECK(true)',t,current_user);
  EXECUTE format('GRANT SELECT ON kompass.%I TO kompass_app',t);
 END LOOP;
END $$;
GRANT INSERT(workspace_id,title,assessed_on) ON kompass.assessments TO kompass_app;
GRANT INSERT ON kompass.assessment_entries TO kompass_app;
--> statement-breakpoint
-- The runtime can populate a snapshot only in its creation transaction.
-- Maintenance/restore runs as the separate owner, never as the runtime.
CREATE FUNCTION kompass.guard_assessment_entry() RETURNS trigger LANGUAGE plpgsql
SET search_path=pg_catalog,kompass AS $$
BEGIN
 IF current_user='kompass_app' AND NOT EXISTS(
  SELECT 1 FROM kompass.assessments WHERE id=NEW.assessment_id
   AND workspace_id=NEW.workspace_id AND capture_transaction=pg_current_xact_id()
 ) THEN RAISE EXCEPTION 'IMMUTABLE_ASSESSMENT'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER immutable_assessment_entries BEFORE INSERT ON kompass.assessment_entries
 FOR EACH ROW EXECUTE FUNCTION kompass.guard_assessment_entry();
