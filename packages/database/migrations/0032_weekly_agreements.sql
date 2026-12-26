-- Existing positions stay in place and keep their optimistic versions.
ALTER TABLE kompass.weekly_guides
 DROP CONSTRAINT weekly_guides_step_check,
 ADD CONSTRAINT weekly_guides_step_check CHECK(step IN ('checkin','calendar','priorities','responsibilities','dinners','groceries','summary')),
 ADD COLUMN notes_version integer NOT NULL DEFAULT 0 CHECK(notes_version>=0 AND notes_version<=version),
 ADD COLUMN notes jsonb CHECK(jsonb_typeof(notes)='object' AND
  notes - ARRAY['needs','together','anticipation','omit','help']::text[] = '{}'::jsonb AND
  length(notes->>'needs')<=1000 AND length(notes->>'together')<=1000 AND
  length(notes->>'anticipation')<=1000 AND length(notes->>'omit')<=1000 AND length(notes->>'help')<=1000);
GRANT UPDATE(notes,notes_version) ON kompass.weekly_guides TO kompass_app;
--> statement-breakpoint
CREATE TABLE kompass.weekly_agreements (
 workspace_id uuid NOT NULL,
 plan_id uuid NOT NULL,
 token text NOT NULL CHECK(length(token)=64),
 recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 snapshot jsonb NOT NULL CHECK(jsonb_typeof(snapshot)='object'),
 PRIMARY KEY(workspace_id,plan_id,token),
 FOREIGN KEY(workspace_id,plan_id) REFERENCES kompass.weekly_guides(workspace_id,plan_id)
);
ALTER TABLE kompass.weekly_agreements ENABLE ROW LEVEL SECURITY;
ALTER TABLE kompass.weekly_agreements FORCE ROW LEVEL SECURITY;
CREATE POLICY household ON kompass.weekly_agreements TO kompass_app
 USING(EXISTS(SELECT 1 FROM kompass.workspaces w WHERE w.id=workspace_id AND w.kind='group'))
 WITH CHECK(EXISTS(SELECT 1 FROM kompass.workspaces w WHERE w.id=workspace_id AND w.kind='group'));
DO $$ BEGIN EXECUTE format('CREATE POLICY maintenance ON kompass.weekly_agreements TO %I USING(true) WITH CHECK(true)',current_user); END $$;
GRANT SELECT, INSERT(workspace_id,plan_id,token,snapshot) ON kompass.weekly_agreements TO kompass_app;
