CREATE TABLE kompass.shared_assessments (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 workspace_id uuid NOT NULL REFERENCES kompass.workspaces(id),
 author_id uuid NOT NULL REFERENCES kompass.users(id),
 author_name text NOT NULL CHECK(length(author_name) BETWEEN 1 AND 80),
 destination_name text NOT NULL CHECK(length(destination_name) BETWEEN 1 AND 80),
 title text NOT NULL CHECK(length(btrim(title)) BETWEEN 1 AND 80),
 assessed_on date NOT NULL,
 published_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 entries jsonb NOT NULL CHECK(jsonb_typeof(entries)='array' AND jsonb_array_length(entries) BETWEEN 1 AND 30),
 UNIQUE(workspace_id,id)
);
CREATE INDEX shared_assessments_author ON kompass.shared_assessments(author_id,published_at DESC);
ALTER TABLE kompass.shared_assessments ENABLE ROW LEVEL SECURITY;
ALTER TABLE kompass.shared_assessments FORCE ROW LEVEL SECURITY;
CREATE POLICY read_copy ON kompass.shared_assessments FOR SELECT TO kompass_app
 USING(author_id=kompass.actor_id() OR EXISTS(SELECT 1 FROM kompass.workspaces w WHERE w.id=workspace_id));
CREATE POLICY publish_copy ON kompass.shared_assessments FOR INSERT TO kompass_app
 WITH CHECK(author_id=kompass.actor_id() AND EXISTS(SELECT 1 FROM kompass.workspaces w WHERE w.id=workspace_id AND w.kind='group'));
CREATE POLICY revoke_own_copy ON kompass.shared_assessments FOR DELETE TO kompass_app USING(author_id=kompass.actor_id());
DO $$ BEGIN EXECUTE format('CREATE POLICY maintenance ON kompass.shared_assessments TO %I USING(true) WITH CHECK(true)',current_user); END $$;
GRANT SELECT,DELETE ON kompass.shared_assessments TO kompass_app;
GRANT INSERT(workspace_id,author_id,author_name,destination_name,title,assessed_on,entries) ON kompass.shared_assessments TO kompass_app;
