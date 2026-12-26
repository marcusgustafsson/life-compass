CREATE TABLE kompass.dreams (
 workspace_id uuid NOT NULL REFERENCES kompass.workspaces(id),
 id uuid NOT NULL,
 title text NOT NULL CHECK(length(btrim(title)) BETWEEN 1 AND 80),
 motivation text NOT NULL CHECK(length(motivation)<=2000),
 goal_id uuid,
 savings_id uuid,
 archived boolean NOT NULL DEFAULT false,
 version integer NOT NULL DEFAULT 1 CHECK(version>0),
 PRIMARY KEY(workspace_id,id),
 FOREIGN KEY(workspace_id,goal_id) REFERENCES kompass.goals(workspace_id,id),
 FOREIGN KEY(workspace_id,savings_id) REFERENCES kompass.savings_plans(workspace_id,id)
);
ALTER TABLE kompass.dreams ENABLE ROW LEVEL SECURITY;
ALTER TABLE kompass.dreams FORCE ROW LEVEL SECURITY;
CREATE POLICY visible_dreams ON kompass.dreams TO kompass_app
 USING(EXISTS(SELECT 1 FROM kompass.workspaces w WHERE w.id=workspace_id))
 WITH CHECK(EXISTS(SELECT 1 FROM kompass.workspaces w WHERE w.id=workspace_id));
DO $$ BEGIN EXECUTE format('CREATE POLICY maintenance ON kompass.dreams TO %I USING(true) WITH CHECK(true)',current_user); END $$;
GRANT SELECT, INSERT(workspace_id,id,title,motivation,goal_id,savings_id),
 UPDATE(title,motivation,goal_id,savings_id,archived,version) ON kompass.dreams TO kompass_app;
