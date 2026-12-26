-- Retain the week version even when the last assignment is cleared.
CREATE TABLE kompass.handoff_weeks (
 workspace_id uuid NOT NULL REFERENCES kompass.workspaces(id),
 week_start date NOT NULL CHECK(extract(isodow FROM week_start)=1 AND week_start>=date '1900-01-01' AND week_start+6<=date '2200-12-31'),
 version integer NOT NULL DEFAULT 1 CHECK(version>0),
 PRIMARY KEY(workspace_id,week_start)
);
CREATE TABLE kompass.handoffs (
 workspace_id uuid NOT NULL,
 week_start date NOT NULL,
 day date NOT NULL CHECK(day BETWEEN week_start AND week_start+6),
 kind text NOT NULL CHECK(kind IN ('dropoff','pickup')),
 assignee_id uuid REFERENCES kompass.users(id),
 recorded_name text CHECK(length(btrim(recorded_name)) BETWEEN 1 AND 80),
 local_time text CHECK(local_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
 -- Absent row means undecided. A row without an assignee explicitly means no trip.
 CHECK((assignee_id IS NULL)=(recorded_name IS NULL) AND (assignee_id IS NOT NULL OR local_time IS NULL)),
 PRIMARY KEY(workspace_id,day,kind),
 FOREIGN KEY(workspace_id,week_start) REFERENCES kompass.handoff_weeks(workspace_id,week_start)
);
ALTER TABLE kompass.handoff_weeks ENABLE ROW LEVEL SECURITY;
ALTER TABLE kompass.handoff_weeks FORCE ROW LEVEL SECURITY;
ALTER TABLE kompass.handoffs ENABLE ROW LEVEL SECURITY;
ALTER TABLE kompass.handoffs FORCE ROW LEVEL SECURITY;
CREATE POLICY household ON kompass.handoff_weeks TO kompass_app
 USING(EXISTS(SELECT 1 FROM kompass.workspaces w WHERE w.id=workspace_id AND w.kind='group' AND kompass.is_group_member(w.group_id)));
CREATE POLICY household ON kompass.handoffs TO kompass_app
 USING(EXISTS(SELECT 1 FROM kompass.workspaces w WHERE w.id=workspace_id AND w.kind='group' AND kompass.is_group_member(w.group_id)))
 WITH CHECK(EXISTS(SELECT 1 FROM kompass.workspaces w WHERE w.id=workspace_id AND w.kind='group' AND kompass.is_group_member(w.group_id)
 AND (assignee_id IS NULL OR EXISTS(SELECT 1 FROM kompass.group_members m WHERE m.group_id=w.group_id AND m.user_id=handoffs.assignee_id))));
DO $$ BEGIN
 EXECUTE format('CREATE POLICY maintenance ON kompass.handoff_weeks TO %I USING(true) WITH CHECK(true)',current_user);
 EXECUTE format('CREATE POLICY maintenance ON kompass.handoffs TO %I USING(true) WITH CHECK(true)',current_user);
END $$;
GRANT SELECT, INSERT(workspace_id,week_start), UPDATE(version) ON kompass.handoff_weeks TO kompass_app;
GRANT SELECT, INSERT, DELETE ON kompass.handoffs TO kompass_app;
