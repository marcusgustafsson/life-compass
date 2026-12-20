ALTER TABLE kompass.annual_plans ADD CONSTRAINT annual_plan_year UNIQUE(workspace_id,id,year);
CREATE TABLE kompass.milestones (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), workspace_id uuid NOT NULL, plan_id uuid NOT NULL, plan_year integer NOT NULL,
 title text NOT NULL CHECK(length(btrim(title)) BETWEEN 1 AND 80), description text NOT NULL CHECK(length(description)<=4000), success_definition text NOT NULL CHECK(length(success_definition)<=4000),
 target_date date NOT NULL CHECK(extract(year FROM target_date)=plan_year),
 area_id uuid, goal_id uuid, assignee_id uuid REFERENCES kompass.users(id), assignee_name text,
 status text NOT NULL CHECK(status IN ('planned','in_progress','needs_attention','completed','paused')),
 completed_at timestamptz, archived boolean NOT NULL DEFAULT false, version integer NOT NULL DEFAULT 1 CHECK(version>0),
 CHECK((assignee_id IS NULL)=(assignee_name IS NULL)), CHECK((status='completed')=(completed_at IS NOT NULL)),
 UNIQUE(workspace_id,id),
 FOREIGN KEY(workspace_id,plan_id,plan_year) REFERENCES kompass.annual_plans(workspace_id,id,year),
 FOREIGN KEY(workspace_id,area_id) REFERENCES kompass.compass_items(workspace_id,id),
 FOREIGN KEY(workspace_id,goal_id) REFERENCES kompass.goals(workspace_id,id)
);
CREATE INDEX milestone_plan_date ON kompass.milestones(workspace_id,plan_id,target_date,id);
CREATE INDEX milestone_goal ON kompass.milestones(workspace_id,goal_id);
ALTER TABLE kompass.milestones ENABLE ROW LEVEL SECURITY;
ALTER TABLE kompass.milestones FORCE ROW LEVEL SECURITY;
CREATE POLICY authorized_content ON kompass.milestones TO kompass_app
 USING(EXISTS(SELECT 1 FROM kompass.workspaces w WHERE w.id=workspace_id))
 WITH CHECK(EXISTS(SELECT 1 FROM kompass.workspaces w WHERE w.id=workspace_id));
DO $$ BEGIN EXECUTE format('CREATE POLICY maintenance ON kompass.milestones TO %I USING(true) WITH CHECK(true)',current_user); END $$;
GRANT SELECT,INSERT ON kompass.milestones TO kompass_app;
GRANT UPDATE(title,description,success_definition,target_date,area_id,goal_id,assignee_id,assignee_name,status,completed_at,archived,version) ON kompass.milestones TO kompass_app;
