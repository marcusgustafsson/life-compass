-- These notes share the existing project audience and optimistic version.
ALTER TABLE kompass.projects
 ADD COLUMN purpose text NOT NULL DEFAULT '' CHECK (length(purpose) <= 4000),
 ADD COLUMN notes text NOT NULL DEFAULT '' CHECK (length(notes) <= 4000),
 ADD COLUMN decisions text NOT NULL DEFAULT '' CHECK (length(decisions) <= 4000),
 ADD COLUMN next_step text NOT NULL DEFAULT '' CHECK (length(next_step) <= 4000);
GRANT UPDATE (purpose, notes, decisions, next_step) ON kompass.projects TO kompass_app;
