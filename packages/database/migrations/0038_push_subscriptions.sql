-- Devices that asked for a content-free notification when a reminder is delivered.
-- No role has table privileges: the runtime and the worker use the functions below.
CREATE TABLE kompass.push_subscriptions (
 endpoint text PRIMARY KEY CHECK(endpoint ~ '^https://[^/@:?#]+/' AND length(endpoint)<=2048),
 user_id uuid NOT NULL REFERENCES kompass.users(id) ON DELETE CASCADE,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX push_subscription_owner ON kompass.push_subscriptions(user_id,created_at);
ALTER TABLE kompass.push_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE kompass.push_subscriptions FORCE ROW LEVEL SECURITY;
DO $$ BEGIN EXECUTE format('CREATE POLICY maintenance ON kompass.push_subscriptions TO %I USING(true) WITH CHECK(true)',current_user); END $$;
--> statement-breakpoint
-- A device belongs to whoever registered it last, so a shared device stops notifying the previous person.
CREATE FUNCTION kompass.register_push_endpoint(target text) RETURNS void
 LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid:=kompass.require_actor();
BEGIN
 INSERT INTO kompass.push_subscriptions AS s(endpoint,user_id) VALUES(target,actor)
  ON CONFLICT(endpoint) DO UPDATE SET user_id=actor,created_at=CASE WHEN s.user_id=actor THEN s.created_at ELSE clock_timestamp() END;
 DELETE FROM kompass.push_subscriptions WHERE endpoint IN(
  SELECT endpoint FROM kompass.push_subscriptions WHERE user_id=actor ORDER BY created_at DESC,endpoint OFFSET 10);
END $$;
REVOKE ALL ON FUNCTION kompass.register_push_endpoint(text) FROM PUBLIC,kompass_worker;
GRANT EXECUTE ON FUNCTION kompass.register_push_endpoint(text) TO kompass_app;

CREATE FUNCTION kompass.remove_push_endpoint(target text) RETURNS void
 LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid:=kompass.require_actor();
BEGIN
 DELETE FROM kompass.push_subscriptions WHERE endpoint=target AND user_id=actor;
END $$;
REVOKE ALL ON FUNCTION kompass.remove_push_endpoint(text) FROM PUBLIC,kompass_worker;
GRANT EXECUTE ON FUNCTION kompass.remove_push_endpoint(text) TO kompass_app;
--> statement-breakpoint
CREATE FUNCTION kompass.push_targets(reminder uuid) RETURNS TABLE(endpoint text)
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT s.endpoint FROM kompass.reminders r JOIN kompass.push_subscriptions s ON s.user_id=r.user_id
  WHERE r.id=reminder AND r.state='delivered'
$$;
REVOKE ALL ON FUNCTION kompass.push_targets(uuid) FROM PUBLIC,kompass_app;
GRANT EXECUTE ON FUNCTION kompass.push_targets(uuid) TO kompass_worker;

CREATE FUNCTION kompass.forget_push_endpoint(target text) RETURNS void
 LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog AS $$
 DELETE FROM kompass.push_subscriptions WHERE endpoint=target
$$;
REVOKE ALL ON FUNCTION kompass.forget_push_endpoint(text) FROM PUBLIC,kompass_app;
GRANT EXECUTE ON FUNCTION kompass.forget_push_endpoint(text) TO kompass_worker;
