ALTER TABLE kompass.workspaces ADD COLUMN time_zone text NOT NULL DEFAULT 'Europe/Stockholm' CHECK(length(time_zone) BETWEEN 1 AND 80);
CREATE POLICY update_workspace_settings ON kompass.workspaces FOR UPDATE TO kompass_app
 USING(owner_id=kompass.actor_id() OR kompass.is_group_member(group_id))
 WITH CHECK(owner_id=kompass.actor_id() OR kompass.is_group_member(group_id));
GRANT UPDATE(time_zone) ON kompass.workspaces TO kompass_app;
CREATE TABLE kompass.projects (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),workspace_id uuid NOT NULL REFERENCES kompass.workspaces(id),
 title text NOT NULL CHECK(length(btrim(title)) BETWEEN 1 AND 80),description text NOT NULL CHECK(length(description)<=4000),outcome text NOT NULL CHECK(length(outcome)<=4000),
 area_id uuid,goal_id uuid,assignee_id uuid REFERENCES kompass.users(id),assignee_name text,
 status text NOT NULL CHECK(status IN ('planned','in_progress','paused','completed')),start_date date,target_date date,
 archived boolean NOT NULL DEFAULT false,version integer NOT NULL DEFAULT 1 CHECK(version>0),
 CHECK((assignee_id IS NULL)=(assignee_name IS NULL)),CHECK(start_date IS NULL OR target_date IS NULL OR target_date>=start_date),
 UNIQUE(workspace_id,id),FOREIGN KEY(workspace_id,area_id) REFERENCES kompass.compass_items(workspace_id,id),FOREIGN KEY(workspace_id,goal_id) REFERENCES kompass.goals(workspace_id,id)
);
CREATE INDEX project_workspace ON kompass.projects(workspace_id,archived,title,id);
CREATE FUNCTION kompass.valid_checklist(items jsonb) RETURNS boolean LANGUAGE plpgsql IMMUTABLE SET search_path=pg_catalog AS $$
DECLARE e jsonb; seen uuid[] := '{}'; item_id uuid;
BEGIN
 IF jsonb_typeof(items)<>'array' THEN RETURN false; END IF;
 IF jsonb_array_length(items)>30 THEN RETURN false; END IF;
 FOR e IN SELECT * FROM jsonb_array_elements(items) LOOP
  IF jsonb_typeof(e)<>'object' OR jsonb_typeof(e->'id') IS DISTINCT FROM 'string' OR jsonb_typeof(e->'text') IS DISTINCT FROM 'string' OR jsonb_typeof(e->'done') IS DISTINCT FROM 'boolean' THEN RETURN false; END IF;
  item_id:=(e->>'id')::uuid;
  IF item_id=ANY(seen) OR length(btrim(e->>'text')) NOT BETWEEN 1 AND 200 THEN RETURN false; END IF;
  seen:=array_append(seen,item_id);
 END LOOP;
 RETURN true;
EXCEPTION WHEN invalid_text_representation THEN RETURN false;
END $$;
REVOKE ALL ON FUNCTION kompass.valid_checklist(jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION kompass.valid_checklist(jsonb) TO kompass_app;
CREATE TABLE kompass.tasks (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),workspace_id uuid NOT NULL REFERENCES kompass.workspaces(id),
 title text NOT NULL CHECK(length(btrim(title)) BETWEEN 1 AND 80),description text NOT NULL CHECK(length(description)<=4000),
 due_date date,planned_date date,priority text NOT NULL CHECK(priority IN ('low','normal','high')),
 assignee_id uuid REFERENCES kompass.users(id),assignee_name text,area_id uuid,goal_id uuid,milestone_id uuid,project_id uuid,parent_id uuid,
 status text NOT NULL CHECK(status IN ('inbox','planned','in_progress','completed','paused')),completed_at timestamptz,
 checklist jsonb NOT NULL DEFAULT '[]' CHECK(kompass.valid_checklist(checklist)),
 archived boolean NOT NULL DEFAULT false,version integer NOT NULL DEFAULT 1 CHECK(version>0),
 CHECK((assignee_id IS NULL)=(assignee_name IS NULL)),CHECK((status='completed')=(completed_at IS NOT NULL)),CHECK(parent_id IS DISTINCT FROM id),
 UNIQUE(workspace_id,id),
 FOREIGN KEY(workspace_id,area_id) REFERENCES kompass.compass_items(workspace_id,id),FOREIGN KEY(workspace_id,goal_id) REFERENCES kompass.goals(workspace_id,id),
 FOREIGN KEY(workspace_id,milestone_id) REFERENCES kompass.milestones(workspace_id,id),FOREIGN KEY(workspace_id,project_id) REFERENCES kompass.projects(workspace_id,id),FOREIGN KEY(workspace_id,parent_id) REFERENCES kompass.tasks(workspace_id,id)
);
CREATE INDEX task_workspace_status ON kompass.tasks(workspace_id,archived,status,due_date,id);
CREATE INDEX task_parent ON kompass.tasks(workspace_id,parent_id);
CREATE INDEX task_project ON kompass.tasks(workspace_id,project_id);
DO $$ DECLARE t text; BEGIN
 FOREACH t IN ARRAY ARRAY['projects','tasks'] LOOP
  EXECUTE format('ALTER TABLE kompass.%I ENABLE ROW LEVEL SECURITY',t);
  EXECUTE format('ALTER TABLE kompass.%I FORCE ROW LEVEL SECURITY',t);
  EXECUTE format('CREATE POLICY authorized_content ON kompass.%I TO kompass_app USING(EXISTS(SELECT 1 FROM kompass.workspaces w WHERE w.id=workspace_id)) WITH CHECK(EXISTS(SELECT 1 FROM kompass.workspaces w WHERE w.id=workspace_id))',t);
  EXECUTE format('CREATE POLICY maintenance ON kompass.%I TO %I USING(true) WITH CHECK(true)',t,current_user);
  EXECUTE format('GRANT SELECT,INSERT ON kompass.%I TO kompass_app',t);
 END LOOP;
END $$;
GRANT UPDATE(title,description,outcome,area_id,goal_id,assignee_id,assignee_name,status,start_date,target_date,archived,version) ON kompass.projects TO kompass_app;
GRANT UPDATE(title,description,due_date,planned_date,priority,assignee_id,assignee_name,area_id,goal_id,milestone_id,project_id,parent_id,status,completed_at,checklist,archived,version) ON kompass.tasks TO kompass_app;
