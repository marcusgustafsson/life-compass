CREATE TABLE kompass.exercise_sessions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 workspace_id uuid NOT NULL REFERENCES kompass.workspaces(id),
 kind text NOT NULL CHECK(kind IN ('mission','value','role')),
 step smallint NOT NULL CHECK(step BETWEEN 1 AND 3),
 answers jsonb NOT NULL CHECK(jsonb_typeof(answers)='object'),
 version integer NOT NULL DEFAULT 1 CHECK(version>0),
 completed_at timestamptz,
 CHECK(completed_at IS NULL OR step=3)
);
CREATE UNIQUE INDEX exercise_draft ON kompass.exercise_sessions(workspace_id,kind) WHERE completed_at IS NULL;
CREATE INDEX exercise_history ON kompass.exercise_sessions(workspace_id,completed_at DESC);
ALTER TABLE kompass.exercise_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE kompass.exercise_sessions FORCE ROW LEVEL SECURITY;
CREATE POLICY read_session ON kompass.exercise_sessions FOR SELECT TO kompass_app
 USING(EXISTS(SELECT 1 FROM kompass.workspaces w WHERE w.id=workspace_id));
CREATE POLICY begin_session ON kompass.exercise_sessions FOR INSERT TO kompass_app
 WITH CHECK(EXISTS(SELECT 1 FROM kompass.workspaces w WHERE w.id=workspace_id));
CREATE POLICY edit_draft ON kompass.exercise_sessions FOR UPDATE TO kompass_app
 USING(completed_at IS NULL AND EXISTS(SELECT 1 FROM kompass.workspaces w WHERE w.id=workspace_id))
 WITH CHECK(EXISTS(SELECT 1 FROM kompass.workspaces w WHERE w.id=workspace_id));
GRANT SELECT, INSERT(workspace_id,kind,step,answers,completed_at), UPDATE(step,answers,version,completed_at) ON kompass.exercise_sessions TO kompass_app;
--> statement-breakpoint
CREATE TABLE kompass.exercise_copies (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 workspace_id uuid NOT NULL REFERENCES kompass.workspaces(id),
 author_id uuid NOT NULL REFERENCES kompass.users(id),
 author_name text NOT NULL CHECK(length(author_name) BETWEEN 1 AND 80),
 destination_name text NOT NULL CHECK(length(destination_name) BETWEEN 1 AND 80),
 kind text NOT NULL CHECK(kind IN ('mission','value','role')),
 results text[] NOT NULL CHECK(cardinality(results) BETWEEN 1 AND 12),
 published_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX exercise_publications ON kompass.exercise_copies(author_id,published_at DESC);
CREATE INDEX exercise_received ON kompass.exercise_copies(workspace_id,published_at DESC);
ALTER TABLE kompass.exercise_copies ENABLE ROW LEVEL SECURITY;
ALTER TABLE kompass.exercise_copies FORCE ROW LEVEL SECURITY;
CREATE POLICY read_exercise_copy ON kompass.exercise_copies FOR SELECT TO kompass_app
 USING(author_id=kompass.actor_id() OR EXISTS(SELECT 1 FROM kompass.workspaces w WHERE w.id=workspace_id));
CREATE POLICY share_exercise ON kompass.exercise_copies FOR INSERT TO kompass_app
 WITH CHECK(author_id=kompass.actor_id() AND EXISTS(SELECT 1 FROM kompass.workspaces w WHERE w.id=workspace_id AND w.kind='group'));
CREATE POLICY revoke_exercise ON kompass.exercise_copies FOR DELETE TO kompass_app USING(author_id=kompass.actor_id());
GRANT SELECT, DELETE, INSERT(workspace_id,author_id,author_name,destination_name,kind,results) ON kompass.exercise_copies TO kompass_app;
DO $$ BEGIN
 EXECUTE format('CREATE POLICY maintenance ON kompass.exercise_sessions TO %I USING(true) WITH CHECK(true)',current_user);
 EXECUTE format('CREATE POLICY maintenance ON kompass.exercise_copies TO %I USING(true) WITH CHECK(true)',current_user);
END $$;
