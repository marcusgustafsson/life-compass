CREATE FUNCTION kompass.lock_content_workspace(w uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,kompass AS $$
DECLARE actor uuid := kompass.require_actor(); g uuid; owner uuid;
BEGIN
 SELECT group_id,owner_id INTO g,owner FROM kompass.workspaces WHERE id=w;
 IF NOT FOUND THEN RAISE EXCEPTION 'NOT_FOUND'; END IF;
 IF g IS NOT NULL THEN
  PERFORM 1 FROM kompass.groups WHERE id=g FOR SHARE;
  IF NOT kompass.is_group_member(g) THEN RAISE EXCEPTION 'NOT_FOUND'; END IF;
 ELSIF owner<>actor THEN RAISE EXCEPTION 'NOT_FOUND'; END IF;
 PERFORM 1 FROM kompass.workspaces WHERE id=w FOR UPDATE;
END $$;
REVOKE ALL ON FUNCTION kompass.lock_content_workspace(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION kompass.lock_content_workspace(uuid) TO kompass_app;
--> statement-breakpoint
CREATE TABLE kompass.compass_items (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 workspace_id uuid NOT NULL REFERENCES kompass.workspaces(id),
 kind text NOT NULL CHECK (kind IN ('area','role','mission','value','principle','boundary','vision','more','less')),
 title text NOT NULL CHECK (length(btrim(title)) BETWEEN 1 AND 80),
 description text NOT NULL DEFAULT '' CHECK (length(description)<=4000),
 desired text NOT NULL DEFAULT '' CHECK (length(desired)<=2000),
 principles text NOT NULL DEFAULT '' CHECK (length(principles)<=2000),
 archived boolean NOT NULL DEFAULT false,
 version integer NOT NULL DEFAULT 1 CHECK (version>0),
 UNIQUE(workspace_id,id)
);
ALTER TABLE kompass.compass_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE kompass.compass_items FORCE ROW LEVEL SECURITY;
CREATE POLICY authorized_content ON kompass.compass_items TO kompass_app
 USING (EXISTS(SELECT 1 FROM kompass.workspaces w WHERE w.id=workspace_id))
 WITH CHECK (EXISTS(SELECT 1 FROM kompass.workspaces w WHERE w.id=workspace_id));
DO $$ BEGIN EXECUTE format('CREATE POLICY maintenance ON kompass.compass_items TO %I USING (true) WITH CHECK (true)',current_user); END $$;
GRANT SELECT,INSERT ON kompass.compass_items TO kompass_app;
GRANT UPDATE(kind,title,description,desired,principles,archived,version) ON kompass.compass_items TO kompass_app;
