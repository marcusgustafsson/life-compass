-- Keep the original ingredient validator and allow one optional confirmed shopping identity.
CREATE FUNCTION kompass.valid_meal_recipe(doc jsonb) RETURNS boolean LANGUAGE plpgsql IMMUTABLE STRICT SET search_path=pg_catalog AS $$
DECLARE item jsonb; stripped jsonb := '[]'::jsonb;
BEGIN
 IF jsonb_typeof(doc->'ingredients') IS DISTINCT FROM 'array' OR jsonb_array_length(doc->'ingredients') NOT BETWEEN 1 AND 50 THEN RETURN false; END IF;
 FOR item IN SELECT * FROM jsonb_array_elements(doc->'ingredients') LOOP
  IF jsonb_typeof(item)<>'object' THEN RETURN false; END IF;
  IF item ? 'shoppingName' AND (jsonb_typeof(item->'shoppingName')<>'string' OR length(item->>'shoppingName')>100 OR (item->>'shoppingName') !~ '[^[:space:]]') THEN RETURN false; END IF;
  stripped := stripped || jsonb_build_array(item-'shoppingName');
 END LOOP;
 RETURN kompass.valid_recipe(jsonb_set(doc,'{ingredients}',stripped));
END $$;
REVOKE ALL ON FUNCTION kompass.valid_meal_recipe(jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION kompass.valid_meal_recipe(jsonb) TO kompass_app;
ALTER TABLE kompass.recipes DROP CONSTRAINT valid_recipe_document,
 ADD CONSTRAINT valid_recipe_document CHECK(kompass.valid_meal_recipe(content));
--> statement-breakpoint
CREATE TABLE kompass.meal_recipe_versions (
 workspace_id uuid NOT NULL, recipe_id uuid NOT NULL, version integer NOT NULL CHECK(version>0),
 content jsonb NOT NULL CHECK(kompass.valid_meal_recipe(content)),
 PRIMARY KEY(workspace_id,recipe_id,version),
 FOREIGN KEY(workspace_id,recipe_id) REFERENCES kompass.recipes(workspace_id,id)
);
CREATE TABLE kompass.planned_meals (
 workspace_id uuid NOT NULL REFERENCES kompass.workspaces(id),
 day date NOT NULL CHECK(day BETWEEN DATE '1900-01-01' AND DATE '2200-12-28'),
 meal_type text NOT NULL DEFAULT 'dinner' CHECK(meal_type='dinner'),
 revision uuid NOT NULL DEFAULT gen_random_uuid(),
 kind text NOT NULL CHECK(kind IN ('recipe','text','leftovers','out')),
 title text NOT NULL DEFAULT '' CHECK(length(title)<=100 AND (kind<>'text' OR title ~ '[^[:space:]]')),
 servings integer NOT NULL CHECK(servings BETWEEN 1 AND 100),
 recipe_id uuid, recipe_version integer,
 CHECK((kind='recipe' AND recipe_id IS NOT NULL AND recipe_version IS NOT NULL AND title='') OR
 (kind<>'recipe' AND recipe_id IS NULL AND recipe_version IS NULL)),
 PRIMARY KEY(workspace_id,day,meal_type),
 FOREIGN KEY(workspace_id,recipe_id,recipe_version) REFERENCES kompass.meal_recipe_versions(workspace_id,recipe_id,version)
);
CREATE INDEX recent_dinners ON kompass.planned_meals(workspace_id,recipe_id,day DESC) WHERE recipe_id IS NOT NULL;
DO $$ DECLARE t text; BEGIN
 FOREACH t IN ARRAY ARRAY['meal_recipe_versions','planned_meals'] LOOP
  EXECUTE format('ALTER TABLE kompass.%I ENABLE ROW LEVEL SECURITY',t);
  EXECUTE format('ALTER TABLE kompass.%I FORCE ROW LEVEL SECURITY',t);
  EXECUTE format('CREATE POLICY member_access ON kompass.%I TO kompass_app USING(EXISTS(SELECT 1 FROM kompass.workspaces w WHERE w.id=workspace_id)) WITH CHECK(EXISTS(SELECT 1 FROM kompass.workspaces w WHERE w.id=workspace_id))',t);
  EXECUTE format('CREATE POLICY maintenance ON kompass.%I TO %I USING(true) WITH CHECK(true)',t,current_user);
 END LOOP;
END $$;
GRANT SELECT, INSERT(workspace_id,recipe_id,version) ON kompass.meal_recipe_versions TO kompass_app;
GRANT SELECT, DELETE, INSERT(workspace_id,day,kind,title,servings,recipe_id,recipe_version) ON kompass.planned_meals TO kompass_app;
--> statement-breakpoint
-- The runtime may request a version but never supply or edit its document.
CREATE FUNCTION kompass.capture_meal_recipe() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog AS $$
DECLARE original kompass.recipes%ROWTYPE;
BEGIN
 IF current_user<>'kompass_app' THEN RETURN NEW; END IF;
 PERFORM kompass.lock_content_workspace(NEW.workspace_id);
 SELECT * INTO original FROM kompass.recipes WHERE workspace_id=NEW.workspace_id AND id=NEW.recipe_id;
 IF NOT FOUND THEN RAISE EXCEPTION 'NOT_FOUND'; END IF;
 IF original.archived OR NEW.version<>original.version THEN RAISE EXCEPTION 'CONFLICT'; END IF;
 NEW.content := original.content;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION kompass.capture_meal_recipe() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION kompass.capture_meal_recipe() TO kompass_app;
CREATE TRIGGER capture_meal_recipe BEFORE INSERT ON kompass.meal_recipe_versions FOR EACH ROW EXECUTE FUNCTION kompass.capture_meal_recipe();
