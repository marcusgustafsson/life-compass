-- Each existing group plan uniquely identifies its workspace and Monday.
CREATE TABLE kompass.weekly_guides (
  workspace_id uuid NOT NULL,
  plan_id uuid NOT NULL,
  step text NOT NULL DEFAULT 'checkin'
    CHECK (step IN ('checkin','calendar','priorities','responsibilities')),
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  PRIMARY KEY (workspace_id,plan_id),
  FOREIGN KEY (workspace_id,plan_id) REFERENCES kompass.weekly_plans(workspace_id,id)
);
ALTER TABLE kompass.weekly_guides ENABLE ROW LEVEL SECURITY;
ALTER TABLE kompass.weekly_guides FORCE ROW LEVEL SECURITY;
CREATE POLICY group_members ON kompass.weekly_guides TO kompass_app
  USING (EXISTS (SELECT 1 FROM kompass.workspaces w WHERE w.id=workspace_id AND w.kind='group'))
  WITH CHECK (EXISTS (SELECT 1 FROM kompass.workspaces w WHERE w.id=workspace_id AND w.kind='group'));
DO $$ BEGIN
  EXECUTE format('CREATE POLICY maintenance ON kompass.weekly_guides TO %I USING(true) WITH CHECK(true)',current_user);
END $$;
GRANT SELECT, INSERT(workspace_id,plan_id), UPDATE(step,version) ON kompass.weekly_guides TO kompass_app;
