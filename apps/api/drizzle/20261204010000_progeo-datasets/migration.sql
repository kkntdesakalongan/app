INSERT INTO "gis_data" ("code") VALUES
  ('dusun-demografi'),
  ('dusun-komoditas'),
  ('posyandu'),
  ('puskesmas')
ON CONFLICT ("code") DO NOTHING;
