-- One source of editable text. History is an append-only snapshot of that source.
CREATE TABLE kompass.mission_versions (
  workspace_id uuid NOT NULL,
  item_id uuid NOT NULL,
  version integer NOT NULL CHECK (version > 0),
  title text NOT NULL,
  description text NOT NULL,
  desired text NOT NULL,
  principles text NOT NULL,
  archived boolean NOT NULL,
  recorded_at timestamptz,
  PRIMARY KEY(workspace_id,item_id,version),
  FOREIGN KEY(workspace_id,item_id) REFERENCES kompass.compass_items(workspace_id,id)
);
CREATE INDEX mission_chronology ON kompass.mission_versions(workspace_id, recorded_at DESC NULLS LAST);
ALTER TABLE kompass.mission_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE kompass.mission_versions FORCE ROW LEVEL SECURITY;
CREATE POLICY authorized_history ON kompass.mission_versions FOR SELECT TO kompass_app
 USING (EXISTS (SELECT 1 FROM kompass.workspaces w WHERE w.id=workspace_id));
DO $$ BEGIN EXECUTE format('CREATE POLICY maintenance ON kompass.mission_versions TO %I USING(true) WITH CHECK(true)',current_user); END $$;
GRANT SELECT ON kompass.mission_versions TO kompass_app;
--> statement-breakpoint
-- The legacy model had no change timestamp. Never infer one from migration time.
INSERT INTO kompass.mission_versions(workspace_id,item_id,version,title,description,desired,principles,archived)
 SELECT workspace_id,id,version,title,description,desired,principles,archived
 FROM kompass.compass_items WHERE kind='mission';
--> statement-breakpoint
CREATE FUNCTION kompass.record_mission_version() RETURNS trigger
 LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,kompass AS $$
BEGIN
 IF NEW.kind='mission' THEN
  INSERT INTO kompass.mission_versions(workspace_id,item_id,version,title,description,desired,principles,archived,recorded_at)
  VALUES(NEW.workspace_id,NEW.id,NEW.version,NEW.title,NEW.description,NEW.desired,NEW.principles,NEW.archived,clock_timestamp());
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION kompass.record_mission_version() FROM PUBLIC;
CREATE TRIGGER record_mission_version AFTER INSERT OR UPDATE ON kompass.compass_items
 FOR EACH ROW WHEN (NEW.kind='mission') EXECUTE FUNCTION kompass.record_mission_version();
--> statement-breakpoint
-- No trustworthy creation order exists for multiple active legacy missions.
-- Preserve every alternative and allow the owner or group to restore one.
UPDATE kompass.compass_items SET archived=true,version=version+1
 WHERE kind='mission' AND NOT archived AND workspace_id IN (
   SELECT workspace_id FROM kompass.compass_items WHERE kind='mission' AND NOT archived
   GROUP BY workspace_id HAVING count(*)>1
 );
CREATE UNIQUE INDEX one_active_mission ON kompass.compass_items(workspace_id)
 WHERE kind='mission' AND NOT archived;
