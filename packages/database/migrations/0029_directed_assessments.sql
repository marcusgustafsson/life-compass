-- Separate snapshots keep existing publications and their group audience intact.
CREATE TABLE kompass.directed_assessments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id uuid NOT NULL,
  author_id uuid NOT NULL,
  recipient_id uuid NOT NULL CHECK(recipient_id<>author_id),
  author_name text NOT NULL CHECK(length(author_name) BETWEEN 1 AND 80),
  recipient_name text NOT NULL CHECK(length(recipient_name) BETWEEN 1 AND 80),
  destination_name text NOT NULL CHECK(length(destination_name) BETWEEN 1 AND 80),
  title text NOT NULL CHECK(length(btrim(title)) BETWEEN 1 AND 80),
  assessed_on date NOT NULL,
  published_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  entries jsonb NOT NULL CHECK(jsonb_typeof(entries)='array' AND jsonb_array_length(entries) BETWEEN 1 AND 30),
  FOREIGN KEY(group_id,author_id) REFERENCES kompass.group_members(group_id,user_id) ON DELETE CASCADE,
  FOREIGN KEY(group_id,recipient_id) REFERENCES kompass.group_members(group_id,user_id) ON DELETE CASCADE
);
CREATE INDEX directed_author ON kompass.directed_assessments(author_id,group_id);
CREATE INDEX directed_recipient ON kompass.directed_assessments(recipient_id,group_id);
ALTER TABLE kompass.directed_assessments ENABLE ROW LEVEL SECURITY;
ALTER TABLE kompass.directed_assessments FORCE ROW LEVEL SECURITY;
CREATE POLICY read_pair ON kompass.directed_assessments FOR SELECT TO kompass_app
  USING(kompass.actor_id() IN (author_id,recipient_id) AND kompass.is_group_member(group_id));
CREATE POLICY send_copy ON kompass.directed_assessments FOR INSERT TO kompass_app
  WITH CHECK(author_id=kompass.actor_id() AND kompass.is_group_member(group_id));
CREATE POLICY revoke_copy ON kompass.directed_assessments FOR DELETE TO kompass_app
  USING(author_id=kompass.actor_id() AND kompass.is_group_member(group_id));
DO $$ BEGIN EXECUTE format('CREATE POLICY maintenance ON kompass.directed_assessments TO %I USING(true) WITH CHECK(true)',current_user); END $$;
GRANT SELECT,DELETE,INSERT(group_id,author_id,recipient_id,author_name,recipient_name,destination_name,title,assessed_on,entries) ON kompass.directed_assessments TO kompass_app;
