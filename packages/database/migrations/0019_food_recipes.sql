CREATE TABLE kompass.recipes (
 workspace_id uuid NOT NULL REFERENCES kompass.workspaces(id),
 id uuid NOT NULL,
 created_by uuid NOT NULL DEFAULT kompass.actor_id() REFERENCES kompass.users(id),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 archived boolean NOT NULL DEFAULT false,
 version integer NOT NULL DEFAULT 1 CHECK(version>0),
 initial_payload jsonb NOT NULL CHECK(jsonb_typeof(initial_payload)='object'),
 content jsonb NOT NULL CHECK(
   jsonb_typeof(content)='object' AND content ?& ARRAY['title','steps','servings','ingredients']
   AND jsonb_typeof(content->'title')='string' AND length(btrim(content->>'title')) BETWEEN 1 AND 100
   AND jsonb_typeof(content->'servings')='number' AND (content->>'servings')::integer BETWEEN 1 AND 100
   AND jsonb_typeof(content->'ingredients')='array' AND jsonb_array_length(content->'ingredients') BETWEEN 1 AND 50
   AND jsonb_typeof(content->'steps')='array' AND jsonb_array_length(content->'steps') BETWEEN 1 AND 30
 ),
 PRIMARY KEY(workspace_id,id)
);
CREATE TABLE kompass.recipe_favorites (
 workspace_id uuid NOT NULL,
 recipe_id uuid NOT NULL,
 user_id uuid NOT NULL DEFAULT kompass.actor_id() REFERENCES kompass.users(id),
 PRIMARY KEY(workspace_id,user_id,recipe_id),
 FOREIGN KEY(workspace_id,recipe_id) REFERENCES kompass.recipes(workspace_id,id)
);
--> statement-breakpoint
CREATE INDEX recipe_archive ON kompass.recipes(workspace_id,id) WHERE archived;
ALTER TABLE kompass.recipes ENABLE ROW LEVEL SECURITY;
ALTER TABLE kompass.recipes FORCE ROW LEVEL SECURITY;
ALTER TABLE kompass.recipe_favorites ENABLE ROW LEVEL SECURITY;
ALTER TABLE kompass.recipe_favorites FORCE ROW LEVEL SECURITY;
CREATE POLICY recipe_members ON kompass.recipes FOR ALL TO kompass_app
 USING(EXISTS(SELECT 1 FROM kompass.workspaces w WHERE w.id=workspace_id))
 WITH CHECK(EXISTS(SELECT 1 FROM kompass.workspaces w WHERE w.id=workspace_id));
CREATE POLICY own_favorites ON kompass.recipe_favorites FOR ALL TO kompass_app
 USING(user_id=kompass.actor_id() AND EXISTS(SELECT 1 FROM kompass.workspaces w WHERE w.id=workspace_id))
 WITH CHECK(user_id=kompass.actor_id() AND EXISTS(SELECT 1 FROM kompass.workspaces w WHERE w.id=workspace_id));
DO $$ BEGIN
 EXECUTE format('CREATE POLICY maintenance ON kompass.recipes TO %I USING(true) WITH CHECK(true)',current_user);
 EXECUTE format('CREATE POLICY maintenance ON kompass.recipe_favorites TO %I USING(true) WITH CHECK(true)',current_user);
END $$;
GRANT SELECT, INSERT(workspace_id,id,content,initial_payload),UPDATE(content,archived,version) ON kompass.recipes TO kompass_app;
GRANT SELECT, INSERT(workspace_id,recipe_id),DELETE ON kompass.recipe_favorites TO kompass_app;
--> statement-breakpoint
CREATE FUNCTION kompass.guard_recipe() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog AS $$
BEGIN
 IF current_user<>'kompass_app' THEN RETURN NEW; END IF;
 PERFORM kompass.lock_content_workspace(NEW.workspace_id);
 IF TG_OP='UPDATE' THEN
  IF NEW.version<>OLD.version+1 THEN RAISE EXCEPTION 'CONFLICT'; END IF;
  NEW.updated_at=clock_timestamp();
 ELSE
  IF NEW.initial_payload<>NEW.content THEN RAISE EXCEPTION 'INVALID_INPUT'; END IF;
 END IF;
 IF NOT NEW.archived AND (TG_OP='INSERT' OR OLD.archived) THEN
  IF (SELECT count(*) FROM kompass.recipes WHERE workspace_id=NEW.workspace_id AND NOT archived)>=200 THEN RAISE EXCEPTION 'RANGE_TOO_LARGE'; END IF;
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION kompass.guard_recipe() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION kompass.guard_recipe() TO kompass_app;
CREATE TRIGGER recipe_write BEFORE INSERT OR UPDATE ON kompass.recipes FOR EACH ROW EXECUTE FUNCTION kompass.guard_recipe();
--> statement-breakpoint
-- Bound nested values even on direct writes through the runtime role.
CREATE FUNCTION kompass.valid_recipe(doc jsonb) RETURNS boolean LANGUAGE plpgsql IMMUTABLE STRICT SET search_path=pg_catalog AS $$
DECLARE row_data jsonb; field text; label jsonb;
BEGIN
 IF NOT (doc ?& ARRAY['title','description','source','prep','cook','servings','categories','tags','ingredients','steps'])
    OR (SELECT count(*) FROM jsonb_object_keys(doc))<>10
    OR jsonb_typeof(doc->'description')<>'string' OR length(doc->>'description')>1000
    OR jsonb_typeof(doc->'source')<>'string' OR length(doc->>'source')>1500
    OR ((doc->>'source')<>'' AND (doc->>'source') !~* '^https://[^/@[:space:]]+([/?#]|$)')
    OR jsonb_typeof(doc->'prep')<>'number' OR jsonb_typeof(doc->'cook')<>'number'
    OR (doc->>'prep')::numeric NOT BETWEEN 0 AND 1440 OR (doc->>'cook')::numeric NOT BETWEEN 0 AND 1440
    OR (doc->>'prep')::numeric%1<>0 OR (doc->>'cook')::numeric%1<>0 THEN RETURN false; END IF;
 FOREACH field IN ARRAY ARRAY['categories','tags','steps'] LOOP
  IF jsonb_typeof(doc->field)<>'array' OR (field<>'steps' AND jsonb_array_length(doc->field)>12) THEN RETURN false; END IF;
  FOR label IN SELECT * FROM jsonb_array_elements(doc->field) LOOP
   IF jsonb_typeof(label)<>'string' OR (label#>>'{}') !~ '[^[:space:]]' OR length(label#>>'{}')>(CASE WHEN field='steps' THEN 1000 ELSE 40 END) THEN RETURN false; END IF;
  END LOOP;
 END LOOP;
 FOR row_data IN SELECT * FROM jsonb_array_elements(doc->'ingredients') LOOP
  IF jsonb_typeof(row_data)<>'object' OR NOT (row_data ?& ARRAY['name','quantity','unit','category','preparation','note','optional'])
    OR (SELECT count(*) FROM jsonb_object_keys(row_data))<>7
    OR jsonb_typeof(row_data->'name')<>'string' OR length(btrim(row_data->>'name')) NOT BETWEEN 1 AND 100
    OR jsonb_typeof(row_data->'category')<>'string' OR length(btrim(row_data->>'category')) NOT BETWEEN 1 AND 60
    OR jsonb_typeof(row_data->'preparation')<>'string' OR length(row_data->>'preparation')>160
    OR jsonb_typeof(row_data->'note')<>'string' OR length(row_data->>'note')>160
    OR jsonb_typeof(row_data->'optional')<>'boolean' THEN RETURN false; END IF;
  IF row_data->'quantity'='null'::jsonb THEN
   IF row_data->'unit'<>'null'::jsonb THEN RETURN false; END IF;
  ELSIF jsonb_typeof(row_data->'quantity')<>'string' OR (row_data->>'quantity') !~ '^(0|[1-9][0-9]{0,5})([.][0-9]{1,4})?$'
    OR (row_data->>'quantity') !~ '[1-9]' OR jsonb_typeof(row_data->'unit')<>'string'
    OR (row_data->>'unit') NOT IN ('g','kg','ml','dl','l','tsp','tbsp','piece','package') THEN RETURN false; END IF;
 END LOOP;
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION kompass.valid_recipe(jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION kompass.valid_recipe(jsonb) TO kompass_app;
ALTER TABLE kompass.recipes ADD CONSTRAINT valid_recipe_document CHECK(kompass.valid_recipe(content));
