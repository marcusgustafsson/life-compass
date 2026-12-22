CREATE TABLE kompass.shopping_additions (
 workspace_id uuid NOT NULL REFERENCES kompass.workspaces(id),
 week_start date NOT NULL CHECK(extract(isodow FROM week_start)=1 AND week_start BETWEEN DATE '1900-01-01' AND DATE '2200-12-22'),
 id uuid NOT NULL, revision uuid NOT NULL DEFAULT gen_random_uuid(),
 name text CHECK(length(name)<=100 AND name ~ '[^[:space:]]'),
 category text CHECK(length(category)<=60 AND category ~ '[^[:space:]]'),
 shopping_name text CHECK(length(shopping_name)<=100 AND shopping_name ~ '[^[:space:]]'),
 quantity text CHECK(quantity ~ '^(0|[1-9][0-9]{0,5})([.][0-9]{1,4})?$' AND quantity ~ '[1-9]'),
 unit text CHECK(unit IN ('g','kg','ml','dl','l','tsp','tbsp','piece','package')),
 recipe_id uuid, recipe_version integer, servings integer CHECK(servings BETWEEN 1 AND 100),
 CHECK((unit IS NULL)=(quantity IS NULL)),
 CHECK((name IS NOT NULL AND category IS NOT NULL AND recipe_id IS NULL AND recipe_version IS NULL AND servings IS NULL)
 OR (name IS NULL AND category IS NULL AND shopping_name IS NULL AND quantity IS NULL AND recipe_id IS NOT NULL AND recipe_version IS NOT NULL AND servings IS NOT NULL)),
 PRIMARY KEY(workspace_id,week_start,id),
 FOREIGN KEY(workspace_id,recipe_id,recipe_version) REFERENCES kompass.meal_recipe_versions(workspace_id,recipe_id,version)
);
CREATE TABLE kompass.shopping_marks (
 workspace_id uuid NOT NULL REFERENCES kompass.workspaces(id),
 week_start date NOT NULL CHECK(extract(isodow FROM week_start)=1 AND week_start BETWEEN DATE '1900-01-01' AND DATE '2200-12-22'),
 item_key text NOT NULL CHECK(item_key ~ '^[0-9a-f]{64}$'),
 requirement text NOT NULL CHECK(requirement ~ '^[0-9a-f]{64}$'),
 state text NOT NULL CHECK(state IN ('open','purchased','home','cleared')),
 revision uuid NOT NULL DEFAULT gen_random_uuid(),
 PRIMARY KEY(workspace_id,week_start,item_key)
);
CREATE TABLE kompass.shopping_requests (
 workspace_id uuid NOT NULL REFERENCES kompass.workspaces(id),
 week_start date NOT NULL CHECK(extract(isodow FROM week_start)=1 AND week_start BETWEEN DATE '1900-01-01' AND DATE '2200-12-22'),
 request_id uuid NOT NULL, actor uuid NOT NULL DEFAULT kompass.actor_id() REFERENCES kompass.users(id),
 fingerprint text NOT NULL CHECK(fingerprint ~ '^[0-9a-f]{64}$'),
 PRIMARY KEY(workspace_id,week_start,request_id)
);
--> statement-breakpoint
DO $$ DECLARE t text; BEGIN
 FOREACH t IN ARRAY ARRAY['shopping_additions','shopping_marks','shopping_requests'] LOOP
  EXECUTE format('ALTER TABLE kompass.%I ENABLE ROW LEVEL SECURITY',t);
  EXECUTE format('ALTER TABLE kompass.%I FORCE ROW LEVEL SECURITY',t);
  EXECUTE format('CREATE POLICY member_access ON kompass.%I TO kompass_app USING(EXISTS(SELECT 1 FROM kompass.workspaces w WHERE w.id=workspace_id)) WITH CHECK(EXISTS(SELECT 1 FROM kompass.workspaces w WHERE w.id=workspace_id))',t);
  EXECUTE format('CREATE POLICY maintenance ON kompass.%I TO %I USING(true) WITH CHECK(true)',t,current_user);
 END LOOP;
END $$;
CREATE POLICY own_requests ON kompass.shopping_requests AS RESTRICTIVE TO kompass_app
 USING(actor=kompass.actor_id()) WITH CHECK(actor=kompass.actor_id());
GRANT SELECT, DELETE, INSERT(workspace_id,week_start,id,name,category,shopping_name,quantity,unit,recipe_id,recipe_version,servings) ON kompass.shopping_additions TO kompass_app;
GRANT SELECT, DELETE, INSERT(workspace_id,week_start,item_key,requirement,state) ON kompass.shopping_marks TO kompass_app;
GRANT SELECT, INSERT(workspace_id,week_start,request_id,fingerprint) ON kompass.shopping_requests TO kompass_app;
