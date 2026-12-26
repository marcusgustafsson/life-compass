CREATE TABLE kompass.check_ins (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES kompass.workspaces(owner_id),
  day date NOT NULL CHECK(day >= DATE '1900-01-01'),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  mood text NOT NULL CHECK(mood IN ('heavy','struggling','okay','good','great')),
  energy smallint CHECK(energy BETWEEN 1 AND 10),
  needs text[] NOT NULL CHECK(cardinality(needs)<=12 AND needs <@ ARRAY['rest','alone','closeness','family','appreciation','support','routine','movement','joy','anticipation','conversation','recovery']),
  note text NOT NULL CHECK(length(note)<=2000),
  version integer NOT NULL DEFAULT 1 CHECK(version>0),
  UNIQUE(owner_id,id,version)
);
CREATE INDEX check_ins_timeline ON kompass.check_ins(owner_id,day DESC,created_at DESC,id DESC);

CREATE TABLE kompass.check_in_grants (
  owner_id uuid NOT NULL,
  entry_id uuid PRIMARY KEY,
  version integer NOT NULL,
  group_id uuid NOT NULL,
  recipient_id uuid NOT NULL CHECK(recipient_id<>owner_id),
  FOREIGN KEY(owner_id,entry_id,version) REFERENCES kompass.check_ins(owner_id,id,version) ON DELETE CASCADE,
  FOREIGN KEY(group_id,owner_id) REFERENCES kompass.group_members(group_id,user_id) ON DELETE CASCADE,
  FOREIGN KEY(group_id,recipient_id) REFERENCES kompass.group_members(group_id,user_id) ON DELETE CASCADE
);
CREATE INDEX check_in_grants_reader ON kompass.check_in_grants(recipient_id,group_id);
CREATE INDEX check_in_grants_writer ON kompass.check_in_grants(owner_id,group_id);
DO $$ DECLARE t text; BEGIN
  FOREACH t IN ARRAY ARRAY['check_ins','check_in_grants'] LOOP
    EXECUTE format('ALTER TABLE kompass.%I ENABLE ROW LEVEL SECURITY',t);
    EXECUTE format('ALTER TABLE kompass.%I FORCE ROW LEVEL SECURITY',t);
    EXECUTE format('CREATE POLICY maintenance ON kompass.%I TO %I USING(true) WITH CHECK(true)',t,current_user);
    EXECUTE format('CREATE POLICY author ON kompass.%I TO kompass_app USING(owner_id=kompass.actor_id()) WITH CHECK(owner_id=kompass.actor_id())',t);
  END LOOP;
END $$;
GRANT SELECT,DELETE,INSERT(owner_id,day,mood,energy,needs,note),UPDATE(day,mood,energy,needs,note,version) ON kompass.check_ins TO kompass_app;
GRANT SELECT,INSERT,DELETE ON kompass.check_in_grants TO kompass_app;
--> statement-breakpoint
-- No owner argument. A null group requests only incoming perspectives.
CREATE FUNCTION kompass.directed_check_ins(scope uuid)
RETURNS TABLE(day text,mood text,energy smallint,needs text[],name text,"groupName" text,sent boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,kompass AS $$
  SELECT DISTINCT ON (s.group_id,s.owner_id,s.recipient_id)
    c.day::text,c.mood,c.energy,c.needs,u.display_name,g.name,s.owner_id=kompass.actor_id()
  FROM kompass.check_in_grants s
  JOIN kompass.check_ins c ON (c.owner_id,c.id,c.version)=(s.owner_id,s.entry_id,s.version)
  JOIN kompass.groups g ON g.id=s.group_id
  JOIN kompass.users u ON u.id=CASE WHEN s.owner_id=kompass.actor_id() THEN s.recipient_id ELSE s.owner_id END
  WHERE (scope IS NULL OR scope=s.group_id)
    AND (s.recipient_id=kompass.actor_id() OR (scope IS NOT NULL AND s.owner_id=kompass.actor_id()))
    AND kompass.is_group_member(s.group_id)
  ORDER BY s.group_id,s.owner_id,s.recipient_id,c.day DESC,c.created_at DESC,c.id DESC
$$;
REVOKE ALL ON FUNCTION kompass.directed_check_ins(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION kompass.directed_check_ins(uuid) TO kompass_app;
