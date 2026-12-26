ALTER TABLE kompass.exercise_sessions DROP CONSTRAINT exercise_sessions_kind_check,
 ADD CONSTRAINT exercise_sessions_kind_check CHECK(kind IN ('mission','value','role','time','energy','ideal','future','needs','parenting','load','balance','annual','relationship'));
--> statement-breakpoint
-- Separate snapshots keep existing publications and their group audience intact.
CREATE TABLE kompass.directed_exercises (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id uuid NOT NULL,
  author_id uuid NOT NULL,
  recipient_id uuid NOT NULL CHECK(recipient_id<>author_id),
  author_name text NOT NULL CHECK(length(author_name) BETWEEN 1 AND 80),
  recipient_name text NOT NULL CHECK(length(recipient_name) BETWEEN 1 AND 80),
  destination_name text NOT NULL CHECK(length(destination_name) BETWEEN 1 AND 80),
  kind text NOT NULL CHECK(kind IN ('needs','parenting','load','balance','annual','relationship')),
  definition_version integer NOT NULL CHECK(definition_version=1),
  published_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  fields jsonb NOT NULL CHECK(jsonb_typeof(fields)='array' AND jsonb_array_length(fields) BETWEEN 1 AND 19),
  FOREIGN KEY(group_id,author_id) REFERENCES kompass.group_members(group_id,user_id) ON DELETE CASCADE,
  FOREIGN KEY(group_id,recipient_id) REFERENCES kompass.group_members(group_id,user_id) ON DELETE CASCADE
);
CREATE INDEX exercise_direct_author ON kompass.directed_exercises(author_id,group_id);
CREATE INDEX exercise_direct_recipient ON kompass.directed_exercises(recipient_id,group_id);
ALTER TABLE kompass.directed_exercises ENABLE ROW LEVEL SECURITY;
ALTER TABLE kompass.directed_exercises FORCE ROW LEVEL SECURITY;
CREATE POLICY read_pair ON kompass.directed_exercises FOR SELECT TO kompass_app
  USING(kompass.actor_id() IN (author_id,recipient_id) AND kompass.is_group_member(group_id));
CREATE POLICY send_copy ON kompass.directed_exercises FOR INSERT TO kompass_app
  WITH CHECK(author_id=kompass.actor_id() AND kompass.is_group_member(group_id));
CREATE POLICY revoke_copy ON kompass.directed_exercises FOR DELETE TO kompass_app
  USING(author_id=kompass.actor_id() AND kompass.is_group_member(group_id));
DO $$ BEGIN EXECUTE format('CREATE POLICY maintenance ON kompass.directed_exercises TO %I USING(true) WITH CHECK(true)',current_user); END $$;
GRANT SELECT,DELETE,INSERT(group_id,author_id,recipient_id,author_name,recipient_name,destination_name,kind,definition_version,fields) ON kompass.directed_exercises TO kompass_app;
