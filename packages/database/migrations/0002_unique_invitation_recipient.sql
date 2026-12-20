-- Fail closed when distinct identities claim the same verified email.
-- Serialize provisioning against acceptance so a new claim cannot race the check.
CREATE INDEX users_verified_email ON kompass.users(email) WHERE email_verified;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION kompass.provision_identity(p_issuer text,p_subject text,p_email text,p_verified boolean,p_name text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,kompass AS $$
DECLARE actor uuid;
BEGIN
 LOCK TABLE kompass.users IN SHARE ROW EXCLUSIVE MODE;
 IF length(p_issuer) NOT BETWEEN 1 AND 512 OR length(p_subject) NOT BETWEEN 1 AND 256 THEN RAISE EXCEPTION 'INVALID_INPUT'; END IF;
 INSERT INTO kompass.users(issuer,subject,email,email_verified,display_name)
 VALUES(p_issuer,p_subject,lower(btrim(p_email)),p_verified,btrim(p_name))
 ON CONFLICT(issuer,subject) DO UPDATE SET email=EXCLUDED.email,email_verified=EXCLUDED.email_verified
 RETURNING id INTO actor;
 INSERT INTO kompass.workspaces(kind,owner_id) VALUES('personal',actor) ON CONFLICT(owner_id) DO NOTHING;
 RETURN actor;
END $$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION kompass.preview_invitation(p_hash text) RETURNS TABLE(group_id uuid,group_name text,expires_at timestamptz)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,kompass AS $$
BEGIN
 RETURN QUERY SELECT g.id,g.name,i.expires_at FROM kompass.invitations i
 JOIN kompass.groups g ON g.id=i.group_id JOIN kompass.users u ON u.id=kompass.actor_id()
 WHERE i.token_hash=p_hash AND i.status='pending' AND i.expires_at>now() AND u.email_verified AND u.email=i.email
 AND (SELECT count(*) FROM kompass.users other WHERE other.email=i.email AND other.email_verified)=1;
 IF NOT FOUND THEN RAISE EXCEPTION 'INVALID_INVITATION'; END IF;
END $$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION kompass.accept_invitation(p_hash text) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,kompass AS $$
DECLARE actor uuid := kompass.require_actor(); g uuid; invitation kompass.invitations; recipient kompass.users;
BEGIN
 SELECT group_id INTO g FROM kompass.invitations WHERE token_hash=p_hash;
 IF g IS NULL THEN RAISE EXCEPTION 'INVALID_INVITATION'; END IF;
 PERFORM 1 FROM kompass.groups WHERE id=g FOR UPDATE;
 SELECT * INTO invitation FROM kompass.invitations WHERE token_hash=p_hash FOR UPDATE;
 LOCK TABLE kompass.users IN SHARE MODE;
 SELECT * INTO recipient FROM kompass.users WHERE id=actor;
 IF invitation.status<>'pending' OR invitation.expires_at<=clock_timestamp() OR NOT recipient.email_verified OR invitation.email<>recipient.email
 OR (SELECT count(*) FROM kompass.users other WHERE other.email=invitation.email AND other.email_verified)<>1 THEN
  RAISE EXCEPTION 'INVALID_INVITATION';
 END IF;
 INSERT INTO kompass.group_members(group_id,user_id) VALUES(g,actor) ON CONFLICT DO NOTHING;
 UPDATE kompass.invitations SET status='accepted',accepted_by=actor WHERE id=invitation.id;
 RETURN g;
END $$;
