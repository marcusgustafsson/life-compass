CREATE TABLE kompass.savings_plans (
 id uuid PRIMARY KEY, workspace_id uuid NOT NULL REFERENCES kompass.workspaces(id),
 title text NOT NULL CHECK(length(btrim(title)) BETWEEN 1 AND 80),
 note text NOT NULL CHECK(length(note)<=2000),
 currency text NOT NULL CHECK(currency IN('SEK','EUR','USD')),
 -- No typmod: reject excess precision before it can be rounded.
 amount numeric NOT NULL CHECK(amount>=0 AND amount<=9999999999999.99 AND scale(amount)<=2),
 start_month text NOT NULL CHECK(start_month ~ '^[0-9]{4}-(0[1-9]|1[0-2])$' AND start_month BETWEEN '1900-01' AND '2200-12'),
 end_month text CHECK(end_month ~ '^[0-9]{4}-(0[1-9]|1[0-2])$' AND end_month BETWEEN '1900-01' AND '2200-12' AND end_month>=start_month),
 paused boolean NOT NULL DEFAULT false,
 archived boolean NOT NULL DEFAULT false,
 version integer NOT NULL DEFAULT 1 CHECK(version>0),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp() CHECK(isfinite(created_at)),
 initial_payload jsonb NOT NULL CHECK(jsonb_typeof(initial_payload)='object'),
 UNIQUE(workspace_id,id)
);
CREATE INDEX savings_plans_archive_page ON kompass.savings_plans(workspace_id,created_at DESC,id DESC) WHERE archived;
ALTER TABLE kompass.savings_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE kompass.savings_plans FORCE ROW LEVEL SECURITY;
CREATE POLICY visible_planning ON kompass.savings_plans FOR SELECT TO kompass_app
 USING(EXISTS(SELECT 1 FROM kompass.workspaces w WHERE w.id=workspace_id));
CREATE POLICY insert_planning ON kompass.savings_plans FOR INSERT TO kompass_app
 WITH CHECK(EXISTS(SELECT 1 FROM kompass.workspaces w WHERE w.id=workspace_id));
CREATE POLICY update_planning ON kompass.savings_plans FOR UPDATE TO kompass_app
 USING(EXISTS(SELECT 1 FROM kompass.workspaces w WHERE w.id=workspace_id))
 WITH CHECK(EXISTS(SELECT 1 FROM kompass.workspaces w WHERE w.id=workspace_id));
DO $$ BEGIN EXECUTE format('CREATE POLICY maintenance ON kompass.savings_plans TO %I USING(true) WITH CHECK(true)',current_user); END $$;
GRANT SELECT ON kompass.savings_plans TO kompass_app;
GRANT INSERT(id,workspace_id,title,note,currency,amount,initial_payload,start_month,end_month) ON kompass.savings_plans TO kompass_app;
GRANT UPDATE(title,note,amount,archived,version,start_month,end_month,paused) ON kompass.savings_plans TO kompass_app;

--> statement-breakpoint
CREATE FUNCTION kompass.guard_savings_plans() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog AS $$
BEGIN
 IF current_user<>'kompass_app' THEN RETURN NEW; END IF;
 PERFORM kompass.lock_content_workspace(NEW.workspace_id);
 IF TG_OP='UPDATE' AND NEW.version<>OLD.version+1 THEN RAISE EXCEPTION 'CONFLICT' USING ERRCODE='23514'; END IF;
 IF NOT NEW.archived AND (TG_OP='INSERT' OR OLD.archived) AND
  (SELECT count(*) FROM kompass.savings_plans WHERE workspace_id=NEW.workspace_id AND NOT archived)>=100 THEN
  RAISE EXCEPTION 'RANGE_TOO_LARGE' USING ERRCODE='23514';
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION kompass.guard_savings_plans() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION kompass.guard_savings_plans() TO kompass_app;
CREATE TRIGGER planning_write BEFORE INSERT OR UPDATE ON kompass.savings_plans FOR EACH ROW EXECUTE FUNCTION kompass.guard_savings_plans();

--> statement-breakpoint
CREATE TABLE kompass.planned_expenses (
 id uuid PRIMARY KEY, workspace_id uuid NOT NULL REFERENCES kompass.workspaces(id),
 title text NOT NULL CHECK(length(btrim(title)) BETWEEN 1 AND 80),
 note text NOT NULL CHECK(length(note)<=2000),
 currency text NOT NULL CHECK(currency IN('SEK','EUR','USD')),
 -- No typmod: reject excess precision before it can be rounded.
 amount numeric NOT NULL CHECK(amount>=0 AND amount<=9999999999999.99 AND scale(amount)<=2),
 due_date date NOT NULL CHECK(due_date BETWEEN '1900-01-01'::date AND '2200-12-31'::date),
 completed boolean NOT NULL DEFAULT false,
 archived boolean NOT NULL DEFAULT false,
 version integer NOT NULL DEFAULT 1 CHECK(version>0),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp() CHECK(isfinite(created_at)),
 initial_payload jsonb NOT NULL CHECK(jsonb_typeof(initial_payload)='object'),
 UNIQUE(workspace_id,id)
);
CREATE INDEX planned_expenses_archive_page ON kompass.planned_expenses(workspace_id,created_at DESC,id DESC) WHERE archived;
ALTER TABLE kompass.planned_expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE kompass.planned_expenses FORCE ROW LEVEL SECURITY;
CREATE POLICY visible_planning ON kompass.planned_expenses FOR SELECT TO kompass_app
 USING(EXISTS(SELECT 1 FROM kompass.workspaces w WHERE w.id=workspace_id));
CREATE POLICY insert_planning ON kompass.planned_expenses FOR INSERT TO kompass_app
 WITH CHECK(EXISTS(SELECT 1 FROM kompass.workspaces w WHERE w.id=workspace_id));
CREATE POLICY update_planning ON kompass.planned_expenses FOR UPDATE TO kompass_app
 USING(EXISTS(SELECT 1 FROM kompass.workspaces w WHERE w.id=workspace_id))
 WITH CHECK(EXISTS(SELECT 1 FROM kompass.workspaces w WHERE w.id=workspace_id));
DO $$ BEGIN EXECUTE format('CREATE POLICY maintenance ON kompass.planned_expenses TO %I USING(true) WITH CHECK(true)',current_user); END $$;
GRANT SELECT ON kompass.planned_expenses TO kompass_app;
GRANT INSERT(id,workspace_id,title,note,currency,amount,initial_payload,due_date) ON kompass.planned_expenses TO kompass_app;
GRANT UPDATE(title,note,amount,archived,version,due_date,completed) ON kompass.planned_expenses TO kompass_app;

--> statement-breakpoint
CREATE FUNCTION kompass.guard_planned_expenses() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog AS $$
BEGIN
 IF current_user<>'kompass_app' THEN RETURN NEW; END IF;
 PERFORM kompass.lock_content_workspace(NEW.workspace_id);
 IF TG_OP='UPDATE' AND NEW.version<>OLD.version+1 THEN RAISE EXCEPTION 'CONFLICT' USING ERRCODE='23514'; END IF;
 IF NOT NEW.archived AND (TG_OP='INSERT' OR OLD.archived) AND
  (SELECT count(*) FROM kompass.planned_expenses WHERE workspace_id=NEW.workspace_id AND NOT archived)>=100 THEN
  RAISE EXCEPTION 'RANGE_TOO_LARGE' USING ERRCODE='23514';
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION kompass.guard_planned_expenses() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION kompass.guard_planned_expenses() TO kompass_app;
CREATE TRIGGER planning_write BEFORE INSERT OR UPDATE ON kompass.planned_expenses FOR EACH ROW EXECUTE FUNCTION kompass.guard_planned_expenses();
