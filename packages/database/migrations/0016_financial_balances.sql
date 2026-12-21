CREATE TABLE kompass.finance_accounts (
 id uuid PRIMARY KEY, workspace_id uuid NOT NULL REFERENCES kompass.workspaces(id),
 kind text NOT NULL CHECK(kind IN('asset','liability')),
 title text NOT NULL CHECK(length(btrim(title)) BETWEEN 1 AND 80),
 note text NOT NULL CHECK(length(note)<=2000),
 currency text NOT NULL CHECK(currency IN('SEK','EUR','USD')),
 -- No typmod: reject excess precision instead of rounding it before CHECK.
 amount numeric NOT NULL CHECK(amount>=0 AND amount<=9999999999999.99 AND scale(amount)<=2),
 archived boolean NOT NULL DEFAULT false,
 version integer NOT NULL DEFAULT 1 CHECK(version>0),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 initial_payload jsonb NOT NULL CHECK(jsonb_typeof(initial_payload)='object'),
 UNIQUE(workspace_id,id)
);
CREATE INDEX finance_archive_page ON kompass.finance_accounts(workspace_id,created_at DESC,id DESC) WHERE archived;
ALTER TABLE kompass.finance_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE kompass.finance_accounts FORCE ROW LEVEL SECURITY;
CREATE POLICY visible_finance ON kompass.finance_accounts FOR SELECT TO kompass_app
 USING(EXISTS(SELECT 1 FROM kompass.workspaces w WHERE w.id=workspace_id));
CREATE POLICY insert_finance ON kompass.finance_accounts FOR INSERT TO kompass_app
 WITH CHECK(EXISTS(SELECT 1 FROM kompass.workspaces w WHERE w.id=workspace_id));
CREATE POLICY update_finance ON kompass.finance_accounts FOR UPDATE TO kompass_app
 USING(EXISTS(SELECT 1 FROM kompass.workspaces w WHERE w.id=workspace_id))
 WITH CHECK(EXISTS(SELECT 1 FROM kompass.workspaces w WHERE w.id=workspace_id));
DO $$ BEGIN EXECUTE format('CREATE POLICY maintenance ON kompass.finance_accounts TO %I USING(true) WITH CHECK(true)',current_user); END $$;
GRANT SELECT ON kompass.finance_accounts TO kompass_app;
GRANT INSERT(id,workspace_id,kind,title,note,currency,amount,initial_payload) ON kompass.finance_accounts TO kompass_app;
GRANT UPDATE(kind,title,note,amount,archived,version) ON kompass.finance_accounts TO kompass_app;

--> statement-breakpoint
CREATE FUNCTION kompass.guard_finance_account() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog AS $$
BEGIN
 IF current_user<>'kompass_app' THEN RETURN NEW; END IF;
 PERFORM kompass.lock_content_workspace(NEW.workspace_id);
 IF TG_OP='UPDATE' AND NEW.version<>OLD.version+1 THEN RAISE EXCEPTION 'CONFLICT' USING ERRCODE='23514'; END IF;
 IF NOT NEW.archived AND (TG_OP='INSERT' OR OLD.archived) AND
  (SELECT count(*) FROM kompass.finance_accounts WHERE workspace_id=NEW.workspace_id AND NOT archived)>=100 THEN
  RAISE EXCEPTION 'RANGE_TOO_LARGE' USING ERRCODE='23514';
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION kompass.guard_finance_account() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION kompass.guard_finance_account() TO kompass_app;
CREATE TRIGGER finance_account_write BEFORE INSERT OR UPDATE ON kompass.finance_accounts FOR EACH ROW EXECUTE FUNCTION kompass.guard_finance_account();
