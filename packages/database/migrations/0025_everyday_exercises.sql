-- Extend only the exercise kinds. Keep existing session identifiers and answers.
ALTER TABLE kompass.exercise_sessions DROP CONSTRAINT exercise_sessions_kind_check,
 ADD CONSTRAINT exercise_sessions_kind_check CHECK(kind IN ('mission','value','role','time','energy','ideal','future'));
ALTER TABLE kompass.exercise_copies DROP CONSTRAINT exercise_copies_kind_check,
 ADD CONSTRAINT exercise_copies_kind_check CHECK(kind IN ('mission','value','role','time','energy','ideal','future'));
