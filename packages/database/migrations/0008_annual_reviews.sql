CREATE TABLE kompass.annual_contributions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),workspace_id uuid NOT NULL,plan_id uuid NOT NULL,
 period_type text NOT NULL CHECK(period_type IN ('monthly','quarterly','annual')),period_index integer NOT NULL CHECK(period_index BETWEEN 1 AND 12),
 CHECK(period_index<=CASE period_type WHEN 'monthly' THEN 12 WHEN 'quarterly' THEN 4 ELSE 1 END),
 author_id uuid NOT NULL DEFAULT kompass.actor_id() REFERENCES kompass.users(id),author_name text NOT NULL CHECK(length(btrim(author_name)) BETWEEN 1 AND 80),
 body text NOT NULL CHECK(length(body)<=4000),version integer NOT NULL DEFAULT 1 CHECK(version>0),
 FOREIGN KEY(workspace_id,plan_id) REFERENCES kompass.annual_plans(workspace_id,id),
 UNIQUE(workspace_id,plan_id,period_type,period_index,author_id)
);
CREATE TABLE kompass.annual_reviews (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),workspace_id uuid NOT NULL,plan_id uuid NOT NULL,
 period_type text NOT NULL CHECK(period_type IN ('monthly','quarterly','annual')),period_index integer NOT NULL CHECK(period_index BETWEEN 1 AND 12),
 CHECK(period_index<=CASE period_type WHEN 'monthly' THEN 12 WHEN 'quarterly' THEN 4 ELSE 1 END),
 period_start date NOT NULL,period_end date NOT NULL CHECK(period_end>=period_start),
 recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),revision integer NOT NULL CHECK(revision>0),
 author_id uuid NOT NULL DEFAULT kompass.actor_id() REFERENCES kompass.users(id),author_name text NOT NULL CHECK(length(btrim(author_name)) BETWEEN 1 AND 80),
 schema_version integer NOT NULL CHECK(schema_version=1),snapshot jsonb NOT NULL CHECK(jsonb_typeof(snapshot)='object'),
 FOREIGN KEY(workspace_id,plan_id) REFERENCES kompass.annual_plans(workspace_id,id),
 UNIQUE(workspace_id,plan_id,period_type,period_index,revision)
);
ALTER TABLE kompass.annual_contributions ENABLE ROW LEVEL SECURITY;
ALTER TABLE kompass.annual_contributions FORCE ROW LEVEL SECURITY;
CREATE POLICY visible_content ON kompass.annual_contributions FOR SELECT TO kompass_app USING(EXISTS(SELECT 1 FROM kompass.workspaces w WHERE w.id=workspace_id));
CREATE POLICY own_insert ON kompass.annual_contributions FOR INSERT TO kompass_app WITH CHECK(author_id=kompass.actor_id() AND EXISTS(SELECT 1 FROM kompass.workspaces w WHERE w.id=workspace_id));
DO $$ BEGIN EXECUTE format('CREATE POLICY maintenance ON kompass.annual_contributions TO %I USING(true) WITH CHECK(true)',current_user); END $$;
GRANT SELECT ON kompass.annual_contributions TO kompass_app;
ALTER TABLE kompass.annual_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE kompass.annual_reviews FORCE ROW LEVEL SECURITY;
CREATE POLICY visible_content ON kompass.annual_reviews FOR SELECT TO kompass_app USING(EXISTS(SELECT 1 FROM kompass.workspaces w WHERE w.id=workspace_id));
CREATE POLICY own_insert ON kompass.annual_reviews FOR INSERT TO kompass_app WITH CHECK(author_id=kompass.actor_id() AND EXISTS(SELECT 1 FROM kompass.workspaces w WHERE w.id=workspace_id));
DO $$ BEGIN EXECUTE format('CREATE POLICY maintenance ON kompass.annual_reviews TO %I USING(true) WITH CHECK(true)',current_user); END $$;
GRANT SELECT ON kompass.annual_reviews TO kompass_app;
CREATE POLICY own_update ON kompass.annual_contributions FOR UPDATE TO kompass_app USING(author_id=kompass.actor_id() AND EXISTS(SELECT 1 FROM kompass.workspaces w WHERE w.id=workspace_id)) WITH CHECK(author_id=kompass.actor_id() AND EXISTS(SELECT 1 FROM kompass.workspaces w WHERE w.id=workspace_id));
GRANT INSERT(workspace_id,plan_id,period_type,period_index,author_name,body) ON kompass.annual_contributions TO kompass_app;
GRANT UPDATE(body,author_name,version) ON kompass.annual_contributions TO kompass_app;
GRANT INSERT(workspace_id,plan_id,period_type,period_index,period_start,period_end,revision,author_name,schema_version,snapshot) ON kompass.annual_reviews TO kompass_app;
