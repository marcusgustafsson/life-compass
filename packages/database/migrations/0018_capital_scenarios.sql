CREATE TABLE kompass.capital_scenarios (
 id uuid PRIMARY KEY, workspace_id uuid NOT NULL REFERENCES kompass.workspaces(id),
 title text NOT NULL CHECK(length(btrim(title)) BETWEEN 1 AND 80),
 note text NOT NULL CHECK(length(note)<=2000),
 currency text NOT NULL CHECK(currency IN('SEK','EUR','USD')),
 -- No typmod: reject excess precision before it can be rounded.
 start_amount numeric NOT NULL CHECK(start_amount>=0 AND start_amount<=9999999999999.99 AND scale(start_amount)<=2),
 monthly_amount numeric NOT NULL CHECK(monthly_amount>=0 AND monthly_amount<=9999999999999.99 AND scale(monthly_amount)<=2),
 years integer NOT NULL CHECK(years BETWEEN 1 AND 50),
 rate_a integer NOT NULL CHECK(rate_a BETWEEN -5000 AND 5000),
 rate_b integer NOT NULL CHECK(rate_b BETWEEN -5000 AND 5000),
 inflation integer NOT NULL CHECK(inflation BETWEEN 0 AND 2000),
 model_version integer NOT NULL DEFAULT 1 CHECK(model_version=1),
 archived boolean NOT NULL DEFAULT false,
 version integer NOT NULL DEFAULT 1 CHECK(version>0),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp() CHECK(isfinite(created_at)),
 initial_payload jsonb NOT NULL CHECK(jsonb_typeof(initial_payload)='object'),
 UNIQUE(workspace_id,id)
);
CREATE INDEX capital_scenarios_archive_page ON kompass.capital_scenarios(workspace_id,created_at DESC,id DESC) WHERE archived;
ALTER TABLE kompass.capital_scenarios ENABLE ROW LEVEL SECURITY;
ALTER TABLE kompass.capital_scenarios FORCE ROW LEVEL SECURITY;
CREATE POLICY visible_planning ON kompass.capital_scenarios FOR SELECT TO kompass_app
 USING(EXISTS(SELECT 1 FROM kompass.workspaces w WHERE w.id=workspace_id));
CREATE POLICY insert_planning ON kompass.capital_scenarios FOR INSERT TO kompass_app
 WITH CHECK(EXISTS(SELECT 1 FROM kompass.workspaces w WHERE w.id=workspace_id));
CREATE POLICY update_planning ON kompass.capital_scenarios FOR UPDATE TO kompass_app
 USING(EXISTS(SELECT 1 FROM kompass.workspaces w WHERE w.id=workspace_id))
 WITH CHECK(EXISTS(SELECT 1 FROM kompass.workspaces w WHERE w.id=workspace_id));
DO $$ BEGIN EXECUTE format('CREATE POLICY maintenance ON kompass.capital_scenarios TO %I USING(true) WITH CHECK(true)',current_user); END $$;
GRANT SELECT ON kompass.capital_scenarios TO kompass_app;
GRANT INSERT(id,workspace_id,title,note,currency,start_amount,monthly_amount,years,rate_a,rate_b,inflation,initial_payload) ON kompass.capital_scenarios TO kompass_app;
GRANT UPDATE(title,note,currency,start_amount,monthly_amount,years,rate_a,rate_b,inflation,archived,version) ON kompass.capital_scenarios TO kompass_app;

--> statement-breakpoint
CREATE FUNCTION kompass.guard_capital_scenarios() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog AS $$
BEGIN
 IF current_user<>'kompass_app' THEN RETURN NEW; END IF;
 PERFORM kompass.lock_content_workspace(NEW.workspace_id);
 IF TG_OP='UPDATE' AND NEW.version<>OLD.version+1 THEN RAISE EXCEPTION 'CONFLICT' USING ERRCODE='23514'; END IF;
 IF NOT NEW.archived AND (TG_OP='INSERT' OR OLD.archived) AND
  (SELECT count(*) FROM kompass.capital_scenarios WHERE workspace_id=NEW.workspace_id AND NOT archived)>=100 THEN
  RAISE EXCEPTION 'RANGE_TOO_LARGE' USING ERRCODE='23514';
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION kompass.guard_capital_scenarios() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION kompass.guard_capital_scenarios() TO kompass_app;
CREATE TRIGGER planning_write BEFORE INSERT OR UPDATE ON kompass.capital_scenarios FOR EACH ROW EXECUTE FUNCTION kompass.guard_capital_scenarios();

