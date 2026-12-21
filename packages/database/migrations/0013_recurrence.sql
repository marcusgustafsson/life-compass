CREATE TABLE kompass.recurrence_series (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),workspace_id uuid NOT NULL REFERENCES kompass.workspaces(id),
 kind text NOT NULL CHECK(kind IN ('task','event')),template jsonb NOT NULL CHECK(jsonb_typeof(template)='object'),
 frequency text NOT NULL CHECK(frequency IN ('daily','weekly','monthly')),cadence_interval integer NOT NULL CHECK(cadence_interval BETWEEN 1 AND 12),
 start_date date NOT NULL CHECK(start_date BETWEEN '1900-01-01'::date AND '2200-12-31'::date),
 until_date date NOT NULL CHECK(until_date BETWEEN '1900-01-01'::date AND '2200-12-31'::date),
 generation integer NOT NULL DEFAULT 1 CHECK(generation>0),version integer NOT NULL DEFAULT 1 CHECK(version>0),
 stopped_from date CHECK(stopped_from BETWEEN '1900-01-01'::date AND '2200-12-31'::date),
 CHECK(until_date>=start_date AND until_date-start_date<366),
 UNIQUE(workspace_id,id),UNIQUE(workspace_id,id,kind)
);
CREATE TABLE kompass.recurrence_occurrences (
 workspace_id uuid NOT NULL,series_id uuid NOT NULL,kind text NOT NULL CHECK(kind IN ('task','event')),
 generation integer NOT NULL CHECK(generation>0),scheduled_date date NOT NULL CHECK(scheduled_date BETWEEN '1900-01-01'::date AND '2200-12-31'::date),
 task_id uuid,event_id uuid,baseline_version integer NOT NULL CHECK(baseline_version>0),withdrawn boolean NOT NULL DEFAULT false,
 PRIMARY KEY(workspace_id,series_id,generation,scheduled_date),
 UNIQUE(workspace_id,task_id),UNIQUE(workspace_id,event_id),
 CHECK((kind='task' AND task_id IS NOT NULL AND event_id IS NULL) OR (kind='event' AND event_id IS NOT NULL AND task_id IS NULL)),
 FOREIGN KEY(workspace_id,series_id,kind) REFERENCES kompass.recurrence_series(workspace_id,id,kind),
 FOREIGN KEY(workspace_id,task_id) REFERENCES kompass.tasks(workspace_id,id),
 FOREIGN KEY(workspace_id,event_id) REFERENCES kompass.calendar_events(workspace_id,id)
);
CREATE TABLE kompass.recurrence_requests (
 workspace_id uuid NOT NULL,request_id uuid NOT NULL,series_id uuid NOT NULL,
 payload jsonb NOT NULL CHECK(jsonb_typeof(payload)='object'),
 PRIMARY KEY(workspace_id,request_id),FOREIGN KEY(workspace_id,series_id) REFERENCES kompass.recurrence_series(workspace_id,id)
);
DO $$ DECLARE t text; BEGIN
 FOREACH t IN ARRAY ARRAY['recurrence_series','recurrence_occurrences','recurrence_requests'] LOOP
  EXECUTE format('ALTER TABLE kompass.%I ENABLE ROW LEVEL SECURITY',t);
  EXECUTE format('ALTER TABLE kompass.%I FORCE ROW LEVEL SECURITY',t);
  EXECUTE format('CREATE POLICY authorized_content ON kompass.%I TO kompass_app USING(EXISTS(SELECT 1 FROM kompass.workspaces w WHERE w.id=workspace_id)) WITH CHECK(EXISTS(SELECT 1 FROM kompass.workspaces w WHERE w.id=workspace_id))',t);
  EXECUTE format('CREATE POLICY maintenance ON kompass.%I TO %I USING(true) WITH CHECK(true)',t,current_user);
  EXECUTE format('GRANT SELECT,INSERT ON kompass.%I TO kompass_app',t);
 END LOOP;
END $$;
GRANT UPDATE(template,frequency,cadence_interval,start_date,until_date,generation,version,stopped_from) ON kompass.recurrence_series TO kompass_app;
GRANT UPDATE(withdrawn) ON kompass.recurrence_occurrences TO kompass_app;
