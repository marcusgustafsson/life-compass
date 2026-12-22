-- Existing areas and old entries keep their title/id ordering until explicitly moved.
ALTER TABLE kompass.compass_items ADD COLUMN area_position integer CHECK (area_position > 0);
GRANT UPDATE(area_position) ON kompass.compass_items TO kompass_app;
--> statement-breakpoint
-- Unknown historical descriptions and desired ratings must stay unknown.
ALTER TABLE kompass.assessment_entries
 ALTER COLUMN satisfaction DROP NOT NULL,
 ALTER COLUMN importance DROP NOT NULL,
 ADD COLUMN target integer CHECK(target BETWEEN 1 AND 10),
 ADD COLUMN area_description text CHECK(length(area_description)<=4000),
 ADD COLUMN area_position integer CHECK(area_position>0),
 ADD COLUMN working text NOT NULL DEFAULT '' CHECK(length(working)<=2000),
 ADD COLUMN next_action text NOT NULL DEFAULT '' CHECK(length(next_action)<=2000),
 ADD CONSTRAINT assessment_entry_has_content CHECK (
   coalesce(satisfaction,importance,target) IS NOT NULL OR
   length(btrim(desired||priority||reflection||improvement||working||next_action))>0
 );
