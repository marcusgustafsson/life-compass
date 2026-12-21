CREATE FUNCTION kompass.valid_template_entries(items text[]) RETURNS boolean LANGUAGE plpgsql IMMUTABLE SET search_path=pg_catalog AS $$
DECLARE item text;
BEGIN
 IF coalesce(array_ndims(items),0)<>1 OR coalesce(array_length(items,1),0) NOT BETWEEN 1 AND 30 THEN RETURN false; END IF;
 FOREACH item IN ARRAY items LOOP
  IF item IS NULL OR length(btrim(item)) NOT BETWEEN 1 AND 200 THEN RETURN false; END IF;
 END LOOP;
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION kompass.valid_template_entries(text[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION kompass.valid_template_entries(text[]) TO kompass_app;
CREATE TABLE kompass.checklist_templates (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),workspace_id uuid NOT NULL REFERENCES kompass.workspaces(id),
 title text NOT NULL CHECK(length(btrim(title)) BETWEEN 1 AND 80),entries text[] NOT NULL CHECK(kompass.valid_template_entries(entries)),
 archived boolean NOT NULL DEFAULT false,version integer NOT NULL DEFAULT 1 CHECK(version>0),UNIQUE(workspace_id,id)
);
CREATE INDEX template_workspace ON kompass.checklist_templates(workspace_id,archived,title,id);
ALTER TABLE kompass.checklist_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE kompass.checklist_templates FORCE ROW LEVEL SECURITY;
CREATE POLICY authorized_content ON kompass.checklist_templates TO kompass_app
 USING(EXISTS(SELECT 1 FROM kompass.workspaces w WHERE w.id=workspace_id))
 WITH CHECK(EXISTS(SELECT 1 FROM kompass.workspaces w WHERE w.id=workspace_id));
DO $$ BEGIN EXECUTE format('CREATE POLICY maintenance ON kompass.checklist_templates TO %I USING(true) WITH CHECK(true)',current_user); END $$;
GRANT SELECT,INSERT ON kompass.checklist_templates TO kompass_app;
GRANT UPDATE(title,entries,archived,version) ON kompass.checklist_templates TO kompass_app;
