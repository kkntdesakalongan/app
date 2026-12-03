INSERT INTO "gis_data" ("code") VALUES
  ('intersection-4'),
  ('intersection-6'),
  ('intersection-7'),
  ('intersection-9'),
  ('intersection-11'),
  ('intersection-13')
ON CONFLICT ("code") DO NOTHING;
