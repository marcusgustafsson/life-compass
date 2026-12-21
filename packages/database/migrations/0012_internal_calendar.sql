CREATE TABLE kompass.calendar_events (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), workspace_id uuid NOT NULL REFERENCES kompass.workspaces(id),
 title text NOT NULL CHECK(length(btrim(title)) BETWEEN 1 AND 80), description text NOT NULL CHECK(length(description)<=4000),
 location text NOT NULL CHECK(length(location)<=200), category text NOT NULL CHECK(category IN ('activity','recovery','review','other')),
 kind text NOT NULL CHECK(kind IN ('all_day','timed')),
 start_date date,end_date date,local_start timestamp without time zone,time_zone text,duration_minutes integer,disambiguation text,start_at timestamptz,end_at timestamptz,
 archived boolean NOT NULL DEFAULT false,version integer NOT NULL DEFAULT 1 CHECK(version>0),UNIQUE(workspace_id,id),
 CHECK(
  (kind='all_day' AND start_date IS NOT NULL AND end_date IS NOT NULL AND start_date BETWEEN '1900-01-01'::date AND '2200-12-31'::date AND end_date>start_date AND end_date<=start_date+31 AND end_date<='2201-01-01'::date
   AND local_start IS NULL AND time_zone IS NULL AND duration_minutes IS NULL AND disambiguation IS NULL AND start_at IS NULL AND end_at IS NULL)
  OR
  (kind='timed' AND start_date IS NULL AND end_date IS NULL AND local_start IS NOT NULL AND date_trunc('minute',local_start)=local_start AND local_start::date BETWEEN '1900-01-01'::date AND '2200-12-31'::date
   AND time_zone IS NOT NULL AND length(time_zone) BETWEEN 1 AND 80 AND duration_minutes IS NOT NULL AND duration_minutes BETWEEN 1 AND 1440
   AND disambiguation IS NOT NULL AND disambiguation IN ('reject','earlier','later') AND start_at IS NOT NULL AND end_at IS NOT NULL AND end_at=start_at+duration_minutes*interval '1 minute')
 )
);
CREATE INDEX calendar_event_dates ON kompass.calendar_events(workspace_id,start_date,end_date) WHERE kind='all_day';
CREATE INDEX calendar_event_instants ON kompass.calendar_events(workspace_id,start_at,end_at) WHERE kind='timed';
CREATE TABLE kompass.calendar_event_participants (
 workspace_id uuid NOT NULL,event_id uuid NOT NULL,user_id uuid NOT NULL REFERENCES kompass.users(id),
 recorded_name text NOT NULL CHECK(length(btrim(recorded_name)) BETWEEN 1 AND 80),
 PRIMARY KEY(workspace_id,event_id,user_id),
 FOREIGN KEY(workspace_id,event_id) REFERENCES kompass.calendar_events(workspace_id,id) ON DELETE CASCADE
);
ALTER TABLE kompass.calendar_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE kompass.calendar_events FORCE ROW LEVEL SECURITY;
CREATE POLICY authorized_content ON kompass.calendar_events TO kompass_app
 USING(EXISTS(SELECT 1 FROM kompass.workspaces w WHERE w.id=workspace_id))
 WITH CHECK(EXISTS(SELECT 1 FROM kompass.workspaces w WHERE w.id=workspace_id));
ALTER TABLE kompass.calendar_event_participants ENABLE ROW LEVEL SECURITY;
ALTER TABLE kompass.calendar_event_participants FORCE ROW LEVEL SECURITY;
CREATE POLICY authorized_read ON kompass.calendar_event_participants FOR SELECT TO kompass_app
 USING(EXISTS(SELECT 1 FROM kompass.workspaces w WHERE w.id=workspace_id));
CREATE POLICY authorized_remove ON kompass.calendar_event_participants FOR DELETE TO kompass_app
 USING(EXISTS(SELECT 1 FROM kompass.workspaces w WHERE w.id=workspace_id));
CREATE POLICY current_participant ON kompass.calendar_event_participants FOR INSERT TO kompass_app
 WITH CHECK(EXISTS(SELECT 1 FROM kompass.workspaces w WHERE w.id=workspace_id AND
  (w.owner_id=calendar_event_participants.user_id OR EXISTS(SELECT 1 FROM kompass.group_members m WHERE m.group_id=w.group_id AND m.user_id=calendar_event_participants.user_id))));
DO $$ DECLARE t text; BEGIN
 FOREACH t IN ARRAY ARRAY['calendar_events','calendar_event_participants'] LOOP
  EXECUTE format('CREATE POLICY maintenance ON kompass.%I TO %I USING(true) WITH CHECK(true)',t,current_user);
 END LOOP;
END $$;
GRANT SELECT,INSERT ON kompass.calendar_events TO kompass_app;
GRANT UPDATE(title,description,location,category,kind,start_date,end_date,local_start,time_zone,duration_minutes,disambiguation,start_at,end_at,archived,version) ON kompass.calendar_events TO kompass_app;
GRANT SELECT,INSERT,DELETE ON kompass.calendar_event_participants TO kompass_app;
