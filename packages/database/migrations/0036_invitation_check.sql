-- Anonymous eligibility returns one bit. It never grants membership or verifies an address.
CREATE FUNCTION kompass.can_register_invitation(proof text) RETURNS boolean
LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog,kompass AS $$
 SELECT EXISTS (
   SELECT 1 FROM kompass.invitations
   WHERE status='pending' AND expires_at>statement_timestamp()
     AND encode(sha256(convert_to(token_hash || ':' || email,'UTF8')),'hex')=proof
 )
$$;
REVOKE ALL ON FUNCTION kompass.can_register_invitation(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION kompass.can_register_invitation(text) TO kompass_app;
