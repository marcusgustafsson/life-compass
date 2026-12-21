CREATE TABLE kompass.reminder_preferences (
 workspace_id uuid NOT NULL REFERENCES kompass.workspaces(id),
 user_id uuid NOT NULL DEFAULT kompass.actor_id() REFERENCES kompass.users(id),
 enabled boolean NOT NULL, version integer NOT NULL DEFAULT 1 CHECK(version>0),
 PRIMARY KEY(workspace_id,user_id)
);
CREATE TABLE kompass.reminders (
 id uuid PRIMARY KEY, workspace_id uuid NOT NULL REFERENCES kompass.workspaces(id),
 user_id uuid NOT NULL DEFAULT kompass.actor_id() REFERENCES kompass.users(id),
 title text NOT NULL CHECK(length(btrim(title)) BETWEEN 1 AND 80),
 local_start timestamp NOT NULL CHECK(local_start::date BETWEEN '1900-01-01'::date AND '2200-12-31'::date AND date_trunc('minute',local_start)=local_start),
 time_zone text NOT NULL CHECK(length(time_zone) BETWEEN 1 AND 80),
 disambiguation text NOT NULL CHECK(disambiguation IN('reject','earlier','later')),
 due_at timestamptz NOT NULL CHECK(isfinite(due_at)),
 source_offset text NOT NULL CHECK(source_offset ~ '^[+-](0[0-9]|1[0-9]|2[0-3]):[0-5][0-9](:[0-5][0-9])?$'),
 week_start date CHECK(extract(isodow FROM week_start)=1 AND week_start>='1900-01-01'::date AND week_start+6<='2200-12-31'::date),
 state text NOT NULL DEFAULT 'pending' CHECK(state IN('pending','retry','failed','delivered','cancelled')),
 attempts integer NOT NULL DEFAULT 0 CHECK(attempts BETWEEN 0 AND 5),
 next_attempt_at timestamptz,
 version integer NOT NULL DEFAULT 1 CHECK(version>0), created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 initial_payload jsonb NOT NULL CHECK(jsonb_typeof(initial_payload)='object'),
 UNIQUE(workspace_id,user_id,id),
 CHECK(local_start=(due_at AT TIME ZONE 'UTC')+source_offset::interval),
 CHECK((state IN('pending','retry') AND next_attempt_at IS NOT NULL) OR (state IN('failed','delivered','cancelled') AND next_attempt_at IS NULL))
);
CREATE INDEX reminder_due ON kompass.reminders(next_attempt_at,due_at,id) WHERE state IN('pending','retry');
DO $$ DECLARE t text; BEGIN
 FOREACH t IN ARRAY ARRAY['reminder_preferences','reminders'] LOOP
  EXECUTE format('ALTER TABLE kompass.%I ENABLE ROW LEVEL SECURITY',t);
  EXECUTE format('ALTER TABLE kompass.%I FORCE ROW LEVEL SECURITY',t);
  EXECUTE format('CREATE POLICY own_read ON kompass.%I FOR SELECT TO kompass_app USING(user_id=kompass.actor_id() AND EXISTS(SELECT 1 FROM kompass.workspaces w WHERE w.id=workspace_id))',t);
  EXECUTE format('CREATE POLICY own_insert ON kompass.%I FOR INSERT TO kompass_app WITH CHECK(user_id=kompass.actor_id() AND EXISTS(SELECT 1 FROM kompass.workspaces w WHERE w.id=workspace_id))',t);
  EXECUTE format('CREATE POLICY maintenance ON kompass.%I TO %I USING(true) WITH CHECK(true)',t,current_user);
  EXECUTE format('GRANT SELECT ON kompass.%I TO kompass_app',t);
 END LOOP;
END $$;
CREATE POLICY own_update ON kompass.reminder_preferences FOR UPDATE TO kompass_app
 USING(user_id=kompass.actor_id() AND EXISTS(SELECT 1 FROM kompass.workspaces w WHERE w.id=workspace_id))
 WITH CHECK(user_id=kompass.actor_id() AND EXISTS(SELECT 1 FROM kompass.workspaces w WHERE w.id=workspace_id));
CREATE POLICY own_update ON kompass.reminders FOR UPDATE TO kompass_app
 USING(user_id=kompass.actor_id() AND state IN('pending','retry','failed') AND EXISTS(SELECT 1 FROM kompass.workspaces w WHERE w.id=workspace_id))
 WITH CHECK(user_id=kompass.actor_id() AND state IN('pending','retry','failed','cancelled') AND EXISTS(SELECT 1 FROM kompass.workspaces w WHERE w.id=workspace_id));
GRANT INSERT(workspace_id,enabled),UPDATE(enabled,version) ON kompass.reminder_preferences TO kompass_app;
GRANT INSERT(id,workspace_id,title,local_start,time_zone,disambiguation,due_at,source_offset,week_start,initial_payload) ON kompass.reminders TO kompass_app;
GRANT UPDATE(title,local_start,time_zone,disambiguation,due_at,source_offset,week_start,state,version) ON kompass.reminders TO kompass_app;

--> statement-breakpoint
CREATE FUNCTION kompass.guard_reminder() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog AS $$
DECLARE changed_time boolean;
BEGIN
 IF current_user<>'kompass_app' THEN
  IF NEW.state='cancelled' THEN NEW.next_attempt_at:=NULL; END IF;
  RETURN NEW;
 END IF;
 PERFORM kompass.lock_content_workspace(NEW.workspace_id);
 IF TG_OP='UPDATE' THEN
  IF NEW.version<>OLD.version+1 THEN RAISE EXCEPTION 'CONFLICT' USING ERRCODE='23514'; END IF;
  IF NEW.state='cancelled' AND OLD.state IN('pending','retry','failed') THEN NEW.next_attempt_at:=NULL; RETURN NEW; END IF;
  IF OLD.state NOT IN('pending','retry') OR NEW.state<>OLD.state THEN RAISE EXCEPTION 'CONFLICT' USING ERRCODE='23514'; END IF;
 END IF;
 IF NOT EXISTS(SELECT 1 FROM kompass.reminder_preferences WHERE workspace_id=NEW.workspace_id AND user_id=NEW.user_id AND enabled) THEN
  RAISE EXCEPTION 'CONFLICT' USING ERRCODE='23514';
 END IF;
 IF TG_OP='INSERT' AND (SELECT count(*) FROM kompass.reminders WHERE workspace_id=NEW.workspace_id AND user_id=NEW.user_id AND state IN('pending','retry','failed'))>=100 THEN
  RAISE EXCEPTION 'RANGE_TOO_LARGE' USING ERRCODE='23514';
 END IF;
 changed_time:=TG_OP='INSERT' OR (NEW.local_start,NEW.time_zone,NEW.disambiguation,NEW.due_at,NEW.source_offset) IS DISTINCT FROM (OLD.local_start,OLD.time_zone,OLD.disambiguation,OLD.due_at,OLD.source_offset);
 IF changed_time THEN
  IF NEW.due_at<=clock_timestamp() OR NEW.due_at>clock_timestamp()+interval '8784 hours' THEN RAISE EXCEPTION 'INVALID_INPUT' USING ERRCODE='23514'; END IF;
  NEW.state:='pending'; NEW.attempts:=0; NEW.next_attempt_at:=NEW.due_at;
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION kompass.guard_reminder() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION kompass.guard_reminder() TO kompass_app;
CREATE TRIGGER reminder_write BEFORE INSERT OR UPDATE ON kompass.reminders FOR EACH ROW EXECUTE FUNCTION kompass.guard_reminder();

CREATE FUNCTION kompass.guard_reminder_preference() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog AS $$
BEGIN
 IF current_user='kompass_app' THEN
  PERFORM kompass.lock_content_workspace(NEW.workspace_id);
  IF TG_OP='UPDATE' AND NEW.version<>OLD.version+1 THEN RAISE EXCEPTION 'CONFLICT' USING ERRCODE='23514'; END IF;
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION kompass.guard_reminder_preference() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION kompass.guard_reminder_preference() TO kompass_app;
CREATE TRIGGER reminder_preference_write BEFORE INSERT OR UPDATE ON kompass.reminder_preferences FOR EACH ROW EXECUTE FUNCTION kompass.guard_reminder_preference();
CREATE FUNCTION kompass.cancel_disabled_reminders() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog AS $$
BEGIN
 IF NOT NEW.enabled THEN
  UPDATE kompass.reminders SET state='cancelled',version=version+1 WHERE workspace_id=NEW.workspace_id AND user_id=NEW.user_id AND state IN('pending','retry','failed');
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION kompass.cancel_disabled_reminders() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION kompass.cancel_disabled_reminders() TO kompass_app;
CREATE TRIGGER reminder_disabled AFTER INSERT OR UPDATE OF enabled ON kompass.reminder_preferences FOR EACH ROW EXECUTE FUNCTION kompass.cancel_disabled_reminders();

--> statement-breakpoint
CREATE FUNCTION kompass.cancel_departed_reminders() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE w uuid;
BEGIN
 PERFORM 1 FROM kompass.groups WHERE id=OLD.group_id FOR UPDATE;
 SELECT id INTO w FROM kompass.workspaces WHERE group_id=OLD.group_id FOR UPDATE;
 IF w IS NOT NULL THEN
  UPDATE kompass.reminder_preferences SET enabled=false,version=version+1 WHERE workspace_id=w AND user_id=OLD.user_id;
  UPDATE kompass.reminders SET state='cancelled',next_attempt_at=NULL,version=version+1 WHERE workspace_id=w AND user_id=OLD.user_id AND state IN('pending','retry','failed');
 END IF;
 RETURN OLD;
END $$;
REVOKE ALL ON FUNCTION kompass.cancel_departed_reminders() FROM PUBLIC;
CREATE TRIGGER reminder_member_departed AFTER DELETE ON kompass.group_members FOR EACH ROW EXECUTE FUNCTION kompass.cancel_departed_reminders();

--> statement-breakpoint
CREATE TABLE kompass.reminder_deliveries (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), workspace_id uuid NOT NULL, user_id uuid NOT NULL,
 reminder_id uuid NOT NULL, title text NOT NULL CHECK(length(btrim(title)) BETWEEN 1 AND 80),
 due_at timestamptz NOT NULL, local_start timestamp NOT NULL, time_zone text NOT NULL, source_offset text NOT NULL,
 week_start date, delivered_at timestamptz NOT NULL DEFAULT clock_timestamp(), dismissed boolean NOT NULL DEFAULT false,
 FOREIGN KEY(workspace_id,user_id,reminder_id) REFERENCES kompass.reminders(workspace_id,user_id,id),
 UNIQUE(workspace_id,reminder_id)
);
CREATE INDEX reminder_inbox ON kompass.reminder_deliveries(workspace_id,user_id,delivered_at DESC,id DESC);
ALTER TABLE kompass.reminder_deliveries ENABLE ROW LEVEL SECURITY;
ALTER TABLE kompass.reminder_deliveries FORCE ROW LEVEL SECURITY;
CREATE POLICY own_read ON kompass.reminder_deliveries FOR SELECT TO kompass_app
 USING(user_id=kompass.actor_id() AND EXISTS(SELECT 1 FROM kompass.workspaces w WHERE w.id=workspace_id));
CREATE POLICY own_dismiss ON kompass.reminder_deliveries FOR UPDATE TO kompass_app
 USING(user_id=kompass.actor_id() AND EXISTS(SELECT 1 FROM kompass.workspaces w WHERE w.id=workspace_id))
 WITH CHECK(user_id=kompass.actor_id() AND dismissed AND EXISTS(SELECT 1 FROM kompass.workspaces w WHERE w.id=workspace_id));
DO $$ BEGIN EXECUTE format('CREATE POLICY maintenance ON kompass.reminder_deliveries TO %I USING(true) WITH CHECK(true)',current_user); END $$;
GRANT SELECT,UPDATE(dismissed) ON kompass.reminder_deliveries TO kompass_app;

CREATE FUNCTION kompass.due_reminder_ids(batch integer) RETURNS TABLE(id uuid)
 LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 IF batch IS NULL OR batch<1 OR batch>50 THEN RAISE EXCEPTION 'INVALID_INPUT'; END IF;
 RETURN QUERY SELECT r.id FROM kompass.reminders r WHERE r.state IN('pending','retry') AND r.next_attempt_at<=clock_timestamp() AND r.due_at<=clock_timestamp() ORDER BY r.next_attempt_at,r.id LIMIT batch;
END $$;
REVOKE ALL ON FUNCTION kompass.due_reminder_ids(integer) FROM PUBLIC,kompass_app;
GRANT USAGE ON SCHEMA kompass TO kompass_worker;
GRANT EXECUTE ON FUNCTION kompass.due_reminder_ids(integer) TO kompass_worker;

CREATE FUNCTION kompass.deliver_reminder(reminder uuid) RETURNS text
 LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE r kompass.reminders%ROWTYPE; g uuid; owner uuid; count_attempt integer;
BEGIN
 SELECT * INTO r FROM kompass.reminders WHERE id=reminder;
 IF NOT FOUND THEN RETURN 'skipped'; END IF;
 SELECT group_id,owner_id INTO g,owner FROM kompass.workspaces WHERE id=r.workspace_id;
 IF g IS NOT NULL THEN PERFORM 1 FROM kompass.groups WHERE id=g FOR SHARE; END IF;
 PERFORM 1 FROM kompass.workspaces WHERE id=r.workspace_id FOR UPDATE;
 SELECT * INTO r FROM kompass.reminders WHERE id=reminder FOR UPDATE;
 IF r.state NOT IN('pending','retry') OR r.next_attempt_at>clock_timestamp() OR r.due_at>clock_timestamp() THEN RETURN 'skipped'; END IF;
 PERFORM set_config('kompass.user_id',r.user_id::text,true);
 IF (g IS NOT NULL AND NOT EXISTS(SELECT 1 FROM kompass.group_members WHERE group_id=g AND user_id=r.user_id))
  OR (g IS NULL AND owner IS DISTINCT FROM r.user_id)
  OR NOT EXISTS(SELECT 1 FROM kompass.reminder_preferences WHERE workspace_id=r.workspace_id AND user_id=r.user_id AND enabled) THEN
  UPDATE kompass.reminders SET state='cancelled',next_attempt_at=NULL,version=version+1 WHERE id=r.id;
  RETURN 'suppressed';
 END IF;
 -- Workspace/member/row locks deliberately precede the failure subtransaction.
 BEGIN
  INSERT INTO kompass.reminder_deliveries(workspace_id,user_id,reminder_id,title,due_at,local_start,time_zone,source_offset,week_start)
   VALUES(r.workspace_id,r.user_id,r.id,r.title,r.due_at,r.local_start,r.time_zone,r.source_offset,r.week_start);
  UPDATE kompass.reminders SET state='delivered',next_attempt_at=NULL,version=version+1 WHERE id=r.id;
  RETURN 'delivered';
 EXCEPTION WHEN OTHERS THEN
  count_attempt:=r.attempts+1;
  UPDATE kompass.reminders SET attempts=count_attempt,state=CASE WHEN count_attempt>=5 THEN 'failed' ELSE 'retry' END,
   next_attempt_at=CASE WHEN count_attempt>=5 THEN NULL ELSE clock_timestamp()+make_interval(mins=>(ARRAY[1,5,15,60])[count_attempt]) END,
   version=version+1 WHERE id=r.id;
  RETURN CASE WHEN count_attempt>=5 THEN 'failed' ELSE 'retry' END;
 END;
END $$;
REVOKE ALL ON FUNCTION kompass.deliver_reminder(uuid) FROM PUBLIC,kompass_app;
GRANT EXECUTE ON FUNCTION kompass.deliver_reminder(uuid) TO kompass_worker;

CREATE FUNCTION kompass.request_reminder_retry(w uuid,reminder uuid,expected integer) RETURNS void
 LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid:=kompass.require_actor(); r kompass.reminders%ROWTYPE;
BEGIN
 PERFORM kompass.lock_content_workspace(w);
 SELECT * INTO r FROM kompass.reminders WHERE workspace_id=w AND id=reminder AND user_id=actor FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'NOT_FOUND'; END IF;
 IF expected IS NULL OR r.version<>expected OR r.state<>'failed' OR NOT EXISTS(SELECT 1 FROM kompass.reminder_preferences WHERE workspace_id=w AND user_id=actor AND enabled) THEN RAISE EXCEPTION 'CONFLICT'; END IF;
 UPDATE kompass.reminders SET state='pending',attempts=0,next_attempt_at=clock_timestamp(),version=version+1 WHERE id=r.id;
END $$;
REVOKE ALL ON FUNCTION kompass.request_reminder_retry(uuid,uuid,integer) FROM PUBLIC,kompass_worker;
GRANT EXECUTE ON FUNCTION kompass.request_reminder_retry(uuid,uuid,integer) TO kompass_app;
