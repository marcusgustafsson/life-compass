CREATE TABLE kompass.weekly_plans (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), workspace_id uuid NOT NULL REFERENCES kompass.workspaces(id),
 week_start date NOT NULL CHECK(extract(isodow FROM week_start)=1 AND week_start>='1900-01-01'::date AND week_start+6<='2200-12-31'::date),
 reflection text NOT NULL CHECK(length(reflection)<=4000), focus text NOT NULL CHECK(length(focus)<=4000), recovery text NOT NULL CHECK(length(recovery)<=4000),
 version integer NOT NULL DEFAULT 1 CHECK(version>0), UNIQUE(workspace_id,id), UNIQUE(workspace_id,week_start)
);
CREATE TABLE kompass.weekly_priorities (
 workspace_id uuid NOT NULL, plan_id uuid NOT NULL, id uuid NOT NULL,
 position integer NOT NULL CHECK(position BETWEEN 0 AND 6),
 title text NOT NULL CHECK(length(btrim(title)) BETWEEN 1 AND 80), why text NOT NULL CHECK(length(why)<=4000),
 area_id uuid, role_id uuid, value_id uuid, goal_id uuid,
 PRIMARY KEY(workspace_id,plan_id,id),
 UNIQUE(workspace_id,plan_id,position) DEFERRABLE INITIALLY DEFERRED,
 FOREIGN KEY(workspace_id,plan_id) REFERENCES kompass.weekly_plans(workspace_id,id),
 FOREIGN KEY(workspace_id,area_id) REFERENCES kompass.compass_items(workspace_id,id),
 FOREIGN KEY(workspace_id,role_id) REFERENCES kompass.compass_items(workspace_id,id),
 FOREIGN KEY(workspace_id,value_id) REFERENCES kompass.compass_items(workspace_id,id),
 FOREIGN KEY(workspace_id,goal_id) REFERENCES kompass.goals(workspace_id,id)
);
CREATE TABLE kompass.weekly_contributions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), workspace_id uuid NOT NULL, plan_id uuid NOT NULL,
 author_id uuid NOT NULL DEFAULT kompass.actor_id() REFERENCES kompass.users(id),
 recorded_name text NOT NULL CHECK(length(btrim(recorded_name)) BETWEEN 1 AND 80), body text NOT NULL CHECK(length(body)<=4000),
 version integer NOT NULL DEFAULT 1 CHECK(version>0),
 FOREIGN KEY(workspace_id,plan_id) REFERENCES kompass.weekly_plans(workspace_id,id),
 UNIQUE(workspace_id,plan_id,author_id)
);
DO $$ DECLARE t text; BEGIN
 FOREACH t IN ARRAY ARRAY['weekly_plans','weekly_priorities','weekly_contributions'] LOOP
  EXECUTE format('ALTER TABLE kompass.%I ENABLE ROW LEVEL SECURITY',t);
  EXECUTE format('ALTER TABLE kompass.%I FORCE ROW LEVEL SECURITY',t);
  EXECUTE format('CREATE POLICY visible_content ON kompass.%I FOR SELECT TO kompass_app USING(EXISTS(SELECT 1 FROM kompass.workspaces w WHERE w.id=workspace_id))',t);
  EXECUTE format('CREATE POLICY maintenance ON kompass.%I TO %I USING(true) WITH CHECK(true)',t,current_user);
  EXECUTE format('GRANT SELECT ON kompass.%I TO kompass_app',t);
 END LOOP;
 FOREACH t IN ARRAY ARRAY['weekly_plans','weekly_priorities'] LOOP
  EXECUTE format('CREATE POLICY authorized_insert ON kompass.%I FOR INSERT TO kompass_app WITH CHECK(EXISTS(SELECT 1 FROM kompass.workspaces w WHERE w.id=workspace_id))',t);
  EXECUTE format('CREATE POLICY authorized_update ON kompass.%I FOR UPDATE TO kompass_app USING(EXISTS(SELECT 1 FROM kompass.workspaces w WHERE w.id=workspace_id)) WITH CHECK(EXISTS(SELECT 1 FROM kompass.workspaces w WHERE w.id=workspace_id))',t);
 END LOOP;
END $$;
CREATE POLICY authorized_delete ON kompass.weekly_priorities FOR DELETE TO kompass_app USING(EXISTS(SELECT 1 FROM kompass.workspaces w WHERE w.id=workspace_id));
CREATE POLICY own_insert ON kompass.weekly_contributions FOR INSERT TO kompass_app WITH CHECK(author_id=kompass.actor_id() AND EXISTS(SELECT 1 FROM kompass.workspaces w WHERE w.id=workspace_id));
CREATE POLICY own_update ON kompass.weekly_contributions FOR UPDATE TO kompass_app USING(author_id=kompass.actor_id() AND EXISTS(SELECT 1 FROM kompass.workspaces w WHERE w.id=workspace_id)) WITH CHECK(author_id=kompass.actor_id() AND EXISTS(SELECT 1 FROM kompass.workspaces w WHERE w.id=workspace_id));
GRANT INSERT(workspace_id,week_start,reflection,focus,recovery) ON kompass.weekly_plans TO kompass_app;
GRANT UPDATE(reflection,focus,recovery,version) ON kompass.weekly_plans TO kompass_app;
GRANT INSERT(workspace_id,plan_id,id,position,title,why,area_id,role_id,value_id,goal_id),DELETE ON kompass.weekly_priorities TO kompass_app;
GRANT UPDATE(position,title,why,area_id,role_id,value_id,goal_id) ON kompass.weekly_priorities TO kompass_app;
GRANT INSERT(workspace_id,plan_id,recorded_name,body) ON kompass.weekly_contributions TO kompass_app;
GRANT UPDATE(recorded_name,body,version) ON kompass.weekly_contributions TO kompass_app;

--> statement-breakpoint
CREATE FUNCTION kompass.guard_weekly_priority() RETURNS trigger
LANGUAGE plpgsql SET search_path=pg_catalog AS $$
DECLARE field text; ref_uuid uuid; expected_kind text;
BEGIN
 IF current_user='kompass_app' THEN PERFORM kompass.lock_content_workspace(NEW.workspace_id); END IF;
 FOREACH field IN ARRAY ARRAY['area_id','role_id','value_id','goal_id'] LOOP
  ref_uuid:=(to_jsonb(NEW)->>field)::uuid;
  IF ref_uuid IS NOT NULL AND (TG_OP='INSERT' OR to_jsonb(NEW)->>field IS DISTINCT FROM to_jsonb(OLD)->>field) THEN
   IF field='goal_id' THEN
    IF NOT EXISTS(SELECT 1 FROM kompass.goals WHERE workspace_id=NEW.workspace_id AND id=ref_uuid AND NOT archived) THEN
     RAISE EXCEPTION 'Invalid weekly goal' USING ERRCODE='23514';
    END IF;
   ELSE
    expected_kind:=replace(field,'_id','');
    IF NOT EXISTS(SELECT 1 FROM kompass.compass_items WHERE workspace_id=NEW.workspace_id AND id=ref_uuid AND kind=expected_kind AND NOT archived) THEN
     RAISE EXCEPTION 'Invalid weekly compass reference' USING ERRCODE='23514';
    END IF;
   END IF;
  END IF;
 END LOOP;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION kompass.guard_weekly_priority() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION kompass.guard_weekly_priority() TO kompass_app;
CREATE TRIGGER weekly_priority_scope BEFORE INSERT OR UPDATE OF area_id,role_id,value_id,goal_id ON kompass.weekly_priorities FOR EACH ROW EXECUTE FUNCTION kompass.guard_weekly_priority();

--> statement-breakpoint
CREATE TABLE kompass.weekly_reviews (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), workspace_id uuid NOT NULL, plan_id uuid NOT NULL,
 revision integer NOT NULL CHECK(revision>0), schema_version integer NOT NULL CHECK(schema_version=1),
 recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 author_id uuid NOT NULL DEFAULT kompass.actor_id() REFERENCES kompass.users(id),
 recorded_name text NOT NULL CHECK(length(btrim(recorded_name)) BETWEEN 1 AND 80),
 snapshot jsonb NOT NULL CHECK(jsonb_typeof(snapshot)='object'),
 FOREIGN KEY(workspace_id,plan_id) REFERENCES kompass.weekly_plans(workspace_id,id),
 UNIQUE(workspace_id,id), UNIQUE(workspace_id,plan_id,revision)
);
CREATE TABLE kompass.weekly_review_requests (
 workspace_id uuid NOT NULL,request_id uuid NOT NULL,review_id uuid NOT NULL,
 payload jsonb NOT NULL CHECK(jsonb_typeof(payload)='object'),
 PRIMARY KEY(workspace_id,request_id),
 FOREIGN KEY(workspace_id,review_id) REFERENCES kompass.weekly_reviews(workspace_id,id)
);
DO $$ DECLARE t text; BEGIN
 FOREACH t IN ARRAY ARRAY['weekly_reviews','weekly_review_requests'] LOOP
  EXECUTE format('ALTER TABLE kompass.%I ENABLE ROW LEVEL SECURITY',t);
  EXECUTE format('ALTER TABLE kompass.%I FORCE ROW LEVEL SECURITY',t);
  EXECUTE format('CREATE POLICY visible_content ON kompass.%I FOR SELECT TO kompass_app USING(EXISTS(SELECT 1 FROM kompass.workspaces w WHERE w.id=workspace_id))',t);
  EXECUTE format('CREATE POLICY maintenance ON kompass.%I TO %I USING(true) WITH CHECK(true)',t,current_user);
  EXECUTE format('GRANT SELECT ON kompass.%I TO kompass_app',t);
 END LOOP;
END $$;
CREATE POLICY own_insert ON kompass.weekly_reviews FOR INSERT TO kompass_app WITH CHECK(author_id=kompass.actor_id() AND EXISTS(SELECT 1 FROM kompass.workspaces w WHERE w.id=workspace_id));
CREATE POLICY authorized_insert ON kompass.weekly_review_requests FOR INSERT TO kompass_app WITH CHECK(EXISTS(SELECT 1 FROM kompass.workspaces w WHERE w.id=workspace_id));
GRANT INSERT(workspace_id,plan_id,revision,schema_version,recorded_name,snapshot) ON kompass.weekly_reviews TO kompass_app;
GRANT INSERT(workspace_id,request_id,review_id,payload) ON kompass.weekly_review_requests TO kompass_app;
