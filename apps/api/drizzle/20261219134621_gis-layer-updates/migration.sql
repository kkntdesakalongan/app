INSERT INTO "gis_data" ("code") VALUES
  ('kerentanan-sosial'),
  ('kerentanan-ekonomi'),
  ('dusun-pertanian')
ON CONFLICT ("code") DO NOTHING;
