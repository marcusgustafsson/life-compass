-- Each group has exactly one shared workspace. Weekly snapshots are append-only.
CREATE TABLE kompass.household_boards (
 group_id uuid PRIMARY KEY REFERENCES kompass.groups(id),
 version integer NOT NULL CHECK(version>0),
 areas jsonb NOT NULL CHECK(jsonb_typeof(areas)='array'),
 draft jsonb, last_review jsonb
);
CREATE TABLE kompass.household_snapshots (
 group_id uuid NOT NULL REFERENCES kompass.household_boards(group_id),
 version integer NOT NULL CHECK(version>0),
 week_start date NOT NULL CHECK(extract(isodow FROM week_start)=1),
 areas jsonb NOT NULL CHECK(jsonb_typeof(areas)='array'),
 PRIMARY KEY(group_id,version)
);
CREATE INDEX household_history ON kompass.household_snapshots(group_id,week_start,version DESC);
CREATE TABLE kompass.household_answers (
 group_id uuid NOT NULL,
 author_id uuid NOT NULL,
 week_start date NOT NULL CHECK(extract(isodow FROM week_start)=1),
 version integer NOT NULL CHECK(version>0),
 answers jsonb NOT NULL CHECK(jsonb_typeof(answers)='object'),
 PRIMARY KEY(group_id,author_id,week_start),
 FOREIGN KEY(group_id,author_id) REFERENCES kompass.group_members(group_id,user_id) ON DELETE CASCADE
);
-- A recipient can read only the explicit projection, never the source document.
CREATE TABLE kompass.household_disclosures (
 group_id uuid NOT NULL,
 author_id uuid NOT NULL,
 week_start date NOT NULL,
 recipient_id uuid NOT NULL CHECK(recipient_id<>author_id),
 answers jsonb NOT NULL CHECK(jsonb_typeof(answers)='object' AND answers <> '{}'::jsonb),
 PRIMARY KEY(group_id,author_id,week_start),
 FOREIGN KEY(group_id,author_id,week_start) REFERENCES kompass.household_answers ON DELETE CASCADE,
 FOREIGN KEY(group_id,recipient_id) REFERENCES kompass.group_members(group_id,user_id) ON DELETE CASCADE
);
DO $$ DECLARE t text; BEGIN
 FOREACH t IN ARRAY ARRAY['household_boards','household_snapshots','household_answers','household_disclosures'] LOOP
  EXECUTE format('ALTER TABLE kompass.%I ENABLE ROW LEVEL SECURITY',t);
  EXECUTE format('ALTER TABLE kompass.%I FORCE ROW LEVEL SECURITY',t);
  EXECUTE format('CREATE POLICY maintenance ON kompass.%I TO %I USING(true) WITH CHECK(true)',t,current_user);
 END LOOP;
END $$;
CREATE POLICY household ON kompass.household_boards TO kompass_app USING(kompass.is_group_member(group_id));
CREATE POLICY household ON kompass.household_snapshots TO kompass_app USING(kompass.is_group_member(group_id));
CREATE POLICY author ON kompass.household_answers TO kompass_app USING(author_id=kompass.actor_id() AND kompass.is_group_member(group_id));
CREATE POLICY author ON kompass.household_disclosures TO kompass_app USING(author_id=kompass.actor_id() AND kompass.is_group_member(group_id));
CREATE POLICY recipient ON kompass.household_disclosures FOR SELECT TO kompass_app USING(recipient_id=kompass.actor_id() AND kompass.is_group_member(group_id));
GRANT SELECT, INSERT, UPDATE(version,areas,draft,last_review) ON kompass.household_boards TO kompass_app;
GRANT SELECT, INSERT ON kompass.household_snapshots TO kompass_app;
GRANT SELECT, INSERT, UPDATE(version,answers) ON kompass.household_answers TO kompass_app;
GRANT SELECT, INSERT, DELETE ON kompass.household_disclosures TO kompass_app;
