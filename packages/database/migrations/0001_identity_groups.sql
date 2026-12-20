CREATE TABLE kompass.users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  issuer text NOT NULL, subject text NOT NULL,
  email text NOT NULL CHECK (email = lower(email) AND length(email) <= 254),
  email_verified boolean NOT NULL,
  display_name text NOT NULL CHECK (length(btrim(display_name)) BETWEEN 1 AND 80),
  onboarded boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (issuer, subject)
);
--> statement-breakpoint
CREATE TABLE kompass.groups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 80),
  owner_id uuid NOT NULL REFERENCES kompass.users(id),
  created_at timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE kompass.group_members (
  group_id uuid NOT NULL REFERENCES kompass.groups(id),
  user_id uuid NOT NULL REFERENCES kompass.users(id),
  joined_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (group_id,user_id)
);
CREATE INDEX group_members_user ON kompass.group_members(user_id,group_id);
ALTER TABLE kompass.groups ADD CONSTRAINT group_owner_is_member
  FOREIGN KEY (id,owner_id) REFERENCES kompass.group_members(group_id,user_id)
  DEFERRABLE INITIALLY DEFERRED;
--> statement-breakpoint
CREATE TABLE kompass.workspaces (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind text NOT NULL CHECK (kind IN ('personal','group')),
  owner_id uuid UNIQUE REFERENCES kompass.users(id),
  group_id uuid UNIQUE REFERENCES kompass.groups(id),
  CHECK ((kind='personal' AND owner_id IS NOT NULL AND group_id IS NULL)
    OR (kind='group' AND owner_id IS NULL AND group_id IS NOT NULL))
);
--> statement-breakpoint
CREATE TABLE kompass.invitations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id uuid NOT NULL REFERENCES kompass.groups(id),
  email text NOT NULL CHECK (email=lower(email) AND length(email)<=254),
  token_hash text NOT NULL UNIQUE CHECK (token_hash ~ '^[a-f0-9]{64}$'),
  created_by uuid NOT NULL REFERENCES kompass.users(id),
  expires_at timestamptz NOT NULL DEFAULT (now()+interval '7 days'),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','accepted','revoked')),
  accepted_by uuid REFERENCES kompass.users(id),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX invitations_group ON kompass.invitations(group_id,created_at);
--> statement-breakpoint
-- Session lookup must precede identity. This table is server-only, never exposed by resource routes.
CREATE TABLE kompass.auth_sessions (
  id text PRIMARY KEY, expires_at timestamptz NOT NULL, data jsonb NOT NULL, revoked boolean NOT NULL DEFAULT false
);
CREATE INDEX auth_sessions_expiry ON kompass.auth_sessions(expires_at);
GRANT SELECT, INSERT, UPDATE, DELETE ON kompass.auth_sessions TO kompass_app;
--> statement-breakpoint
CREATE FUNCTION kompass.actor_id() RETURNS uuid LANGUAGE sql STABLE
SET search_path=pg_catalog,kompass
AS $$ SELECT nullif(current_setting('kompass.user_id',true),'')::uuid $$;
CREATE FUNCTION kompass.is_group_member(g uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET search_path=pg_catalog,kompass
AS $$ SELECT EXISTS(SELECT 1 FROM kompass.group_members WHERE group_id=g AND user_id=kompass.actor_id()) $$;
CREATE FUNCTION kompass.is_group_owner(g uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET search_path=pg_catalog,kompass
AS $$ SELECT EXISTS(SELECT 1 FROM kompass.groups WHERE id=g AND owner_id=kompass.actor_id()) $$;
--> statement-breakpoint
DO $$ DECLARE t text; BEGIN
  FOREACH t IN ARRAY ARRAY['users','groups','group_members','workspaces','invitations'] LOOP
    EXECUTE format('ALTER TABLE kompass.%I ENABLE ROW LEVEL SECURITY',t);
    EXECUTE format('ALTER TABLE kompass.%I FORCE ROW LEVEL SECURITY',t);
    -- Explicit maintenance access allows narrow definer functions without BYPASSRLS roles.
    EXECUTE format('CREATE POLICY maintenance ON kompass.%I TO %I USING (true) WITH CHECK (true)',t,current_user);
  END LOOP;
END $$;
CREATE POLICY own_profile ON kompass.users FOR SELECT TO kompass_app USING (id=kompass.actor_id());
CREATE POLICY member_groups ON kompass.groups FOR SELECT TO kompass_app USING (kompass.is_group_member(id));
CREATE POLICY member_names ON kompass.group_members FOR SELECT TO kompass_app USING (kompass.is_group_member(group_id));
CREATE POLICY authorized_workspaces ON kompass.workspaces FOR SELECT TO kompass_app
 USING (owner_id=kompass.actor_id() OR kompass.is_group_member(group_id));
CREATE POLICY owner_invitations ON kompass.invitations FOR SELECT TO kompass_app USING (kompass.is_group_owner(group_id));
GRANT SELECT ON kompass.users,kompass.groups,kompass.group_members,kompass.workspaces,kompass.invitations TO kompass_app;
--> statement-breakpoint
CREATE FUNCTION kompass.require_actor() RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,kompass AS $$
DECLARE actor uuid := kompass.actor_id();
BEGIN
 IF actor IS NULL OR NOT EXISTS(SELECT 1 FROM kompass.users WHERE id=actor) THEN RAISE EXCEPTION 'AUTH_REQUIRED'; END IF;
 RETURN actor;
END $$;
CREATE FUNCTION kompass.provision_identity(p_issuer text,p_subject text,p_email text,p_verified boolean,p_name text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,kompass AS $$
DECLARE actor uuid;
BEGIN
 IF length(p_issuer) NOT BETWEEN 1 AND 512 OR length(p_subject) NOT BETWEEN 1 AND 256 THEN RAISE EXCEPTION 'INVALID_INPUT'; END IF;
 INSERT INTO kompass.users(issuer,subject,email,email_verified,display_name)
 VALUES(p_issuer,p_subject,lower(btrim(p_email)),p_verified,btrim(p_name))
 ON CONFLICT(issuer,subject) DO UPDATE SET email=EXCLUDED.email,email_verified=EXCLUDED.email_verified
 RETURNING id INTO actor;
 INSERT INTO kompass.workspaces(kind,owner_id) VALUES('personal',actor) ON CONFLICT(owner_id) DO NOTHING;
 RETURN actor;
END $$;
CREATE FUNCTION kompass.complete_onboarding(p_name text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,kompass AS $$
BEGIN
 UPDATE kompass.users SET display_name=coalesce(btrim(p_name),display_name),onboarded=true WHERE id=kompass.require_actor();
END $$;
--> statement-breakpoint
CREATE FUNCTION kompass.create_group(p_name text) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,kompass AS $$
DECLARE actor uuid := kompass.require_actor(); g uuid;
BEGIN
 INSERT INTO kompass.groups(name,owner_id) VALUES(btrim(p_name),actor) RETURNING id INTO g;
 INSERT INTO kompass.group_members(group_id,user_id) VALUES(g,actor);
 INSERT INTO kompass.workspaces(kind,group_id) VALUES('group',g);
 RETURN g;
END $$;
CREATE FUNCTION kompass.group_member_names(g uuid) RETURNS TABLE(user_id uuid,display_name text,role text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,kompass AS $$
BEGIN
 IF NOT kompass.is_group_member(g) THEN RAISE EXCEPTION 'NOT_FOUND'; END IF;
 RETURN QUERY SELECT u.id,u.display_name,CASE WHEN u.id=gr.owner_id THEN 'owner' ELSE 'member' END
 FROM kompass.group_members m JOIN kompass.users u ON u.id=m.user_id JOIN kompass.groups gr ON gr.id=m.group_id
 WHERE m.group_id=g ORDER BY m.joined_at,u.id;
END $$;
--> statement-breakpoint
CREATE FUNCTION kompass.create_invitation(g uuid,p_email text,p_hash text) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,kompass AS $$
DECLARE invitation uuid;
BEGIN
 PERFORM 1 FROM kompass.groups WHERE id=g FOR UPDATE;
 IF NOT kompass.is_group_owner(g) THEN RAISE EXCEPTION 'NOT_FOUND'; END IF;
 INSERT INTO kompass.invitations(group_id,email,token_hash,created_by)
 VALUES(g,lower(btrim(p_email)),p_hash,kompass.require_actor()) RETURNING id INTO invitation;
 RETURN invitation;
END $$;
CREATE FUNCTION kompass.preview_invitation(p_hash text) RETURNS TABLE(group_id uuid,group_name text,expires_at timestamptz)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,kompass AS $$
BEGIN
 RETURN QUERY SELECT g.id,g.name,i.expires_at FROM kompass.invitations i
 JOIN kompass.groups g ON g.id=i.group_id JOIN kompass.users u ON u.id=kompass.actor_id()
 WHERE i.token_hash=p_hash AND i.status='pending' AND i.expires_at>now() AND u.email_verified AND u.email=i.email;
 IF NOT FOUND THEN RAISE EXCEPTION 'INVALID_INVITATION'; END IF;
END $$;
CREATE FUNCTION kompass.accept_invitation(p_hash text) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,kompass AS $$
DECLARE actor uuid := kompass.require_actor(); g uuid; invitation kompass.invitations; recipient kompass.users;
BEGIN
 SELECT group_id INTO g FROM kompass.invitations WHERE token_hash=p_hash;
 IF g IS NULL THEN RAISE EXCEPTION 'INVALID_INVITATION'; END IF;
 PERFORM 1 FROM kompass.groups WHERE id=g FOR UPDATE;
 SELECT * INTO invitation FROM kompass.invitations WHERE token_hash=p_hash FOR UPDATE;
 SELECT * INTO recipient FROM kompass.users WHERE id=actor;
 IF invitation.status<>'pending' OR invitation.expires_at<=clock_timestamp() OR NOT recipient.email_verified OR invitation.email<>recipient.email THEN
  RAISE EXCEPTION 'INVALID_INVITATION';
 END IF;
 INSERT INTO kompass.group_members(group_id,user_id) VALUES(g,actor) ON CONFLICT DO NOTHING;
 UPDATE kompass.invitations SET status='accepted',accepted_by=actor WHERE id=invitation.id;
 RETURN g;
END $$;
CREATE FUNCTION kompass.revoke_invitation(g uuid,i uuid) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,kompass AS $$
BEGIN
 PERFORM 1 FROM kompass.groups WHERE id=g FOR UPDATE;
 IF NOT kompass.is_group_owner(g) THEN RAISE EXCEPTION 'NOT_FOUND'; END IF;
 UPDATE kompass.invitations SET status='revoked' WHERE id=i AND group_id=g AND status='pending';
 RETURN FOUND;
END $$;
--> statement-breakpoint
CREATE FUNCTION kompass.remove_group_member(g uuid,target uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,kompass AS $$
DECLARE actor uuid := kompass.require_actor(); group_owner uuid;
BEGIN
 SELECT owner_id INTO group_owner FROM kompass.groups WHERE id=g FOR UPDATE;
 IF group_owner IS NULL OR NOT kompass.is_group_member(g) OR (actor<>group_owner AND actor<>target) THEN RAISE EXCEPTION 'NOT_FOUND'; END IF;
 IF target=group_owner THEN RAISE EXCEPTION 'OWNER_REQUIRED'; END IF;
 DELETE FROM kompass.group_members WHERE group_id=g AND user_id=target;
 IF NOT FOUND THEN RAISE EXCEPTION 'NOT_FOUND'; END IF;
END $$;
CREATE FUNCTION kompass.transfer_group(g uuid,target uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,kompass AS $$
BEGIN
 PERFORM 1 FROM kompass.groups WHERE id=g FOR UPDATE;
 IF NOT kompass.is_group_owner(g) OR NOT EXISTS(SELECT 1 FROM kompass.group_members WHERE group_id=g AND user_id=target) THEN RAISE EXCEPTION 'NOT_FOUND'; END IF;
 UPDATE kompass.groups SET owner_id=target WHERE id=g;
END $$;
--> statement-breakpoint
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA kompass FROM PUBLIC;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA kompass TO kompass_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA kompass REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;
