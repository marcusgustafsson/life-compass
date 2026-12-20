CREATE TABLE kompass.annual_plans (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), workspace_id uuid NOT NULL REFERENCES kompass.workspaces(id),
 year integer NOT NULL CHECK(year BETWEEN 1900 AND 2200), time_zone text NOT NULL CHECK(length(time_zone) BETWEEN 1 AND 80),
 vision text NOT NULL CHECK(length(vision)<=4000), theme text NOT NULL CHECK(length(theme)<=4000), priorities text NOT NULL CHECK(length(priorities)<=4000), more text NOT NULL CHECK(length(more)<=4000), less text NOT NULL CHECK(length(less)<=4000),
 quarters jsonb NOT NULL CHECK(jsonb_typeof(quarters)='array' AND jsonb_array_length(quarters)=4),
 version integer NOT NULL DEFAULT 1 CHECK(version>0), UNIQUE(workspace_id,id), UNIQUE(workspace_id,year)
);
CREATE TABLE kompass.goals (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), workspace_id uuid NOT NULL REFERENCES kompass.workspaces(id),
 type text NOT NULL CHECK(type IN ('qualitative','numeric','milestone')),
 title text NOT NULL CHECK(length(btrim(title)) BETWEEN 1 AND 80),
 description text NOT NULL CHECK(length(description)<=4000), motivation text NOT NULL CHECK(length(motivation)<=4000), progress_note text NOT NULL CHECK(length(progress_note)<=4000),
 area_id uuid, status text NOT NULL CHECK(status IN ('planned','in_progress','needs_attention','completed','paused')),
 baseline numeric(16,3), current numeric(16,3), target numeric(16,3), unit text NOT NULL CHECK(length(unit)<=80),
 archived boolean NOT NULL DEFAULT false, version integer NOT NULL DEFAULT 1 CHECK(version>0),
 UNIQUE(workspace_id,id), FOREIGN KEY(workspace_id,area_id) REFERENCES kompass.compass_items(workspace_id,id),
 CHECK((type='numeric' AND baseline IS NOT NULL AND current IS NOT NULL AND target IS NOT NULL AND target<>baseline) OR (type<>'numeric' AND baseline IS NULL AND current IS NULL AND target IS NULL AND unit=''))
);
CREATE TABLE kompass.annual_plan_goals (
 workspace_id uuid NOT NULL, plan_id uuid NOT NULL, goal_id uuid NOT NULL,
 PRIMARY KEY(workspace_id,plan_id,goal_id),
 FOREIGN KEY(workspace_id,plan_id) REFERENCES kompass.annual_plans(workspace_id,id),
 FOREIGN KEY(workspace_id,goal_id) REFERENCES kompass.goals(workspace_id,id)
);
CREATE INDEX annual_goal_plans ON kompass.annual_plan_goals(workspace_id,goal_id,plan_id);
ALTER TABLE kompass.annual_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE kompass.annual_plans FORCE ROW LEVEL SECURITY;
CREATE POLICY authorized_content ON kompass.annual_plans TO kompass_app
 USING(EXISTS(SELECT 1 FROM kompass.workspaces w WHERE w.id=workspace_id))
 WITH CHECK(EXISTS(SELECT 1 FROM kompass.workspaces w WHERE w.id=workspace_id));
DO $$ BEGIN EXECUTE format('CREATE POLICY maintenance ON kompass.annual_plans TO %I USING(true) WITH CHECK(true)',current_user); END $$;
GRANT SELECT,INSERT ON kompass.annual_plans TO kompass_app;
ALTER TABLE kompass.goals ENABLE ROW LEVEL SECURITY;
ALTER TABLE kompass.goals FORCE ROW LEVEL SECURITY;
CREATE POLICY authorized_content ON kompass.goals TO kompass_app
 USING(EXISTS(SELECT 1 FROM kompass.workspaces w WHERE w.id=workspace_id))
 WITH CHECK(EXISTS(SELECT 1 FROM kompass.workspaces w WHERE w.id=workspace_id));
DO $$ BEGIN EXECUTE format('CREATE POLICY maintenance ON kompass.goals TO %I USING(true) WITH CHECK(true)',current_user); END $$;
GRANT SELECT,INSERT ON kompass.goals TO kompass_app;
ALTER TABLE kompass.annual_plan_goals ENABLE ROW LEVEL SECURITY;
ALTER TABLE kompass.annual_plan_goals FORCE ROW LEVEL SECURITY;
CREATE POLICY authorized_content ON kompass.annual_plan_goals TO kompass_app
 USING(EXISTS(SELECT 1 FROM kompass.workspaces w WHERE w.id=workspace_id))
 WITH CHECK(EXISTS(SELECT 1 FROM kompass.workspaces w WHERE w.id=workspace_id));
DO $$ BEGIN EXECUTE format('CREATE POLICY maintenance ON kompass.annual_plan_goals TO %I USING(true) WITH CHECK(true)',current_user); END $$;
GRANT SELECT,INSERT ON kompass.annual_plan_goals TO kompass_app;
GRANT UPDATE(time_zone,vision,theme,priorities,more,less,quarters,version) ON kompass.annual_plans TO kompass_app;
GRANT UPDATE(type,title,description,motivation,progress_note,area_id,status,baseline,current,target,unit,archived,version) ON kompass.goals TO kompass_app;
GRANT DELETE ON kompass.annual_plan_goals TO kompass_app;
