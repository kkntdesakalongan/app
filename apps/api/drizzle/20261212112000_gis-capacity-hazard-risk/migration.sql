INSERT INTO "gis_data" ("code") VALUES
  ('kapasitas'),
  ('bahaya-longsor'),
  ('risiko-longsor')
ON CONFLICT ("code") DO NOTHING;
