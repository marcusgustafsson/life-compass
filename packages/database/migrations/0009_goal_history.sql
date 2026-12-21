ALTER TABLE kompass.goals DROP CONSTRAINT goals_type_check;
ALTER TABLE kompass.goals DROP CONSTRAINT goals_check;
ALTER TABLE kompass.goals ADD COLUMN start_date date, ADD COLUMN target_date date, ADD COLUMN assignee_id uuid REFERENCES kompass.users(id), ADD COLUMN assignee_name text,
 ADD COLUMN currency text, ADD COLUMN period_start date, ADD COLUMN period_end date, ADD COLUMN current_count integer, ADD COLUMN target_count integer;
ALTER TABLE kompass.goals ADD CONSTRAINT goals_type_check CHECK(type IN ('qualitative','numeric','milestone','financial','frequency')),
 ADD CONSTRAINT goal_dates CHECK(start_date IS NULL OR target_date IS NULL OR target_date>=start_date),
 ADD CONSTRAINT goal_assignee CHECK((assignee_id IS NULL)=(assignee_name IS NULL)),
 ADD CONSTRAINT goal_amounts CHECK((type IN ('numeric','financial') AND baseline IS NOT NULL AND current IS NOT NULL AND target IS NOT NULL AND target<>baseline) OR (type NOT IN ('numeric','financial') AND baseline IS NULL AND current IS NULL AND target IS NULL AND unit='')),
 ADD CONSTRAINT goal_currency CHECK((type='financial' AND currency IS NOT NULL AND currency ~ '^[A-Z]{3}$' AND unit='' AND mod(baseline*100,1)=0 AND mod(current*100,1)=0 AND mod(target*100,1)=0) OR (type<>'financial' AND currency IS NULL)),
 ADD CONSTRAINT goal_frequency CHECK((type='frequency' AND period_start IS NOT NULL AND period_end IS NOT NULL AND period_end>=period_start AND current_count IS NOT NULL AND current_count BETWEEN 0 AND 1000000000 AND target_count IS NOT NULL AND target_count BETWEEN 1 AND 1000000000) OR (type<>'frequency' AND period_start IS NULL AND period_end IS NULL AND current_count IS NULL AND target_count IS NULL));
GRANT UPDATE(start_date,target_date,assignee_id,assignee_name,currency,period_start,period_end,current_count,target_count) ON kompass.goals TO kompass_app;
CREATE TABLE kompass.goal_events (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),workspace_id uuid NOT NULL,goal_id uuid NOT NULL,
 recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),author_id uuid DEFAULT kompass.actor_id() REFERENCES kompass.users(id),author_name text,
 kind text NOT NULL CHECK(kind IN ('created','updated','milestone_progress','imported_baseline')),
 schema_version integer NOT NULL DEFAULT 1 CHECK(schema_version=1),snapshot jsonb NOT NULL CHECK(jsonb_typeof(snapshot)='object'),reason text NOT NULL DEFAULT '' CHECK(length(reason)<=2000),
 CHECK((kind='imported_baseline')=(author_id IS NULL)),CHECK((author_id IS NULL)=(author_name IS NULL)),
 FOREIGN KEY(workspace_id,goal_id) REFERENCES kompass.goals(workspace_id,id),UNIQUE(workspace_id,id)
);
CREATE INDEX goal_event_history ON kompass.goal_events(workspace_id,goal_id,recorded_at DESC,id DESC);
ALTER TABLE kompass.goal_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE kompass.goal_events FORCE ROW LEVEL SECURITY;
CREATE POLICY visible_history ON kompass.goal_events FOR SELECT TO kompass_app USING(EXISTS(SELECT 1 FROM kompass.workspaces w WHERE w.id=workspace_id));
CREATE POLICY own_event ON kompass.goal_events FOR INSERT TO kompass_app WITH CHECK(author_id=kompass.actor_id() AND kind<>'imported_baseline' AND EXISTS(SELECT 1 FROM kompass.workspaces w WHERE w.id=workspace_id));
DO $$ BEGIN EXECUTE format('CREATE POLICY maintenance ON kompass.goal_events TO %I USING(true) WITH CHECK(true)',current_user); END $$;
GRANT SELECT ON kompass.goal_events TO kompass_app;
GRANT INSERT(workspace_id,goal_id,author_name,kind,snapshot,reason) ON kompass.goal_events TO kompass_app;
INSERT INTO kompass.goal_events(workspace_id,goal_id,author_id,author_name,kind,snapshot)
 SELECT g.workspace_id,g.id,NULL,NULL,'imported_baseline',jsonb_build_object(
 'id',g.id,'workspaceId',g.workspace_id,'type',g.type,'title',g.title,'description',g.description,'motivation',g.motivation,'progressNote',g.progress_note,'areaId',g.area_id,'status',g.status,
 'baseline',g.baseline::text,'current',g.current::text,'target',g.target::text,'unit',g.unit,'archived',g.archived,'version',g.version,
 'startDate',NULL,'targetDate',NULL,'assigneeId',NULL,'assigneeName',NULL,'currency',NULL,'periodStart',NULL,'periodEnd',NULL,'currentCount',NULL,'targetCount',NULL,
 'progress',CASE WHEN g.type='numeric' THEN jsonb_build_object('percent',greatest(0,least(100,round((g.current-g.baseline)/(g.target-g.baseline)*100,1))))
 WHEN g.type='milestone' THEN jsonb_build_object('percent',CASE WHEN c.eligible>0 THEN round(c.completed::numeric/c.eligible*100,1) ELSE NULL END,'completed',c.completed,'eligible',c.eligible,'paused',c.paused)
 ELSE jsonb_build_object('percent',NULL) END)
 FROM kompass.goals g CROSS JOIN LATERAL(SELECT count(*) FILTER(WHERE status='completed') AS completed,count(*) FILTER(WHERE status<>'paused') AS eligible,count(*) FILTER(WHERE status='paused') AS paused FROM kompass.milestones m WHERE m.workspace_id=g.workspace_id AND m.goal_id=g.id AND NOT archived)c;
