CREATE SCHEMA kompass;
--> statement-breakpoint
REVOKE ALL ON SCHEMA kompass FROM PUBLIC;
--> statement-breakpoint
GRANT USAGE ON SCHEMA kompass TO kompass_app;
--> statement-breakpoint
GRANT USAGE ON SCHEMA drizzle TO kompass_app;
--> statement-breakpoint
GRANT SELECT ON drizzle.__drizzle_migrations TO kompass_app;
