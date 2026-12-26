CREATE TABLE kompass.family_activities (
  workspace_id uuid NOT NULL,
  event_id uuid NOT NULL,
  request_id uuid,
  kind text NOT NULL CHECK(kind IN ('tradition','experience','holiday','together','children')),
  project_id uuid,
  highlight text NOT NULL DEFAULT '' CHECK(length(highlight)<=1000),
  version integer NOT NULL DEFAULT 1 CHECK(version>0),
  PRIMARY KEY(workspace_id,event_id),
  UNIQUE(workspace_id,request_id),
  FOREIGN KEY(workspace_id,event_id) REFERENCES kompass.calendar_events(workspace_id,id) ON DELETE CASCADE,
  FOREIGN KEY(workspace_id,project_id) REFERENCES kompass.projects(workspace_id,id)
);
ALTER TABLE kompass.family_activities ENABLE ROW LEVEL SECURITY;
ALTER TABLE kompass.family_activities FORCE ROW LEVEL SECURITY;
CREATE POLICY household ON kompass.family_activities TO kompass_app
  USING(EXISTS(SELECT 1 FROM kompass.workspaces w WHERE w.id=workspace_id AND w.kind='group' AND kompass.is_group_member(w.group_id)))
  WITH CHECK(EXISTS(SELECT 1 FROM kompass.workspaces w WHERE w.id=workspace_id AND w.kind='group' AND kompass.is_group_member(w.group_id)));
DO $$ BEGIN EXECUTE format('CREATE POLICY maintenance ON kompass.family_activities TO %I USING(true) WITH CHECK(true)',current_user); END $$;
GRANT SELECT, DELETE, INSERT(workspace_id,event_id,request_id,kind,project_id), UPDATE(kind,project_id,highlight,version) ON kompass.family_activities TO kompass_app;
