-- Assignment, date, progress and version remain on the workspace task.
CREATE TABLE kompass.shopping_tasks (
  workspace_id uuid NOT NULL,
  week_start date NOT NULL CHECK (
    extract(isodow FROM week_start)=1 AND week_start BETWEEN DATE '1900-01-01' AND DATE '2200-12-22'
  ),
  task_id uuid NOT NULL,
  PRIMARY KEY(workspace_id,week_start),
  UNIQUE(workspace_id,task_id),
  FOREIGN KEY(workspace_id,task_id) REFERENCES kompass.tasks(workspace_id,id)
);
ALTER TABLE kompass.shopping_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE kompass.shopping_tasks FORCE ROW LEVEL SECURITY;
CREATE POLICY member_access ON kompass.shopping_tasks TO kompass_app
 USING(EXISTS(SELECT 1 FROM kompass.workspaces w WHERE w.id=workspace_id))
 WITH CHECK(EXISTS(SELECT 1 FROM kompass.workspaces w WHERE w.id=workspace_id));
DO $$ BEGIN
  EXECUTE format('CREATE POLICY maintenance ON kompass.shopping_tasks TO %I USING(true) WITH CHECK(true)',current_user);
END $$;
GRANT SELECT, INSERT(workspace_id,week_start,task_id) ON kompass.shopping_tasks TO kompass_app;
