# GIS delivery

Implementation is in progress under the user-approved design.

Throughput checkpoint: split work by disjoint ownership. API owns persistence,
permissions and publication; web owns settings and map interaction; conversion
owns browser parsing and projection. The parent owns integration and acceptance.

The shared catalog is the application source of truth. No framework changes.
The existing file control owns file selection; browser GIS conversion and preview
are the unsupported domain behavior implemented locally.

Selected proof covers source interpretation and projection against supplied files,
immutable seeded records, update authorization, validated publication, and browser
preview and independent map-layer toggles. Standard CRUD glue needs no new tests.

Checks and remaining limitations will be recorded after implementation.

## Delivered

Five fixed GIS records are seeded empty in the audited configured development
database. Migration 20261117134449_gis-data was applied without a reset.
Settings supports list, detail and file replacement only. Browser workers convert
GeoPackage and zipped shapefile sources, including the supplied TM-3 and UTM
projections. The server publishes only validated converted GeoJSON to the existing
bucket. Failed publication preserves the active file. Successful replacement
cleans the prior owned object; a cleanup failure remains a saved-with-warning result.

The existing bottom map toolbar now contains Lapisan. Its flat list has six
independent selections. GIS styles and legends share one owner; polygons draw
below pins and EWS. Keterpaparan supplies two views from one stored file.

## Verified

- API type-check and focused lint passed.
- SDK type-check passed.
- Web type-check, focused lint, and production build passed.
- Surface architecture gate passed, including its 34 existing checks.
- git diff --check passed. A separate scoped scan found no new comments or suppressions.
- All five actual source conversions passed canonical server validation and
  preserved expected feature counts. Six wrong-category source cases rejected.
- Population source p totals 14,063. Missing land-use cells remain explicitly unknown.
- Independent parcel representations in TM-3 and UTM agreed for 12,500 matching
  first vertices within the one-metre comparison tolerance.
- Real HTTP proof verified authentication, fixed seeded rows, no create/delete,
  publication to the bucket, fresh public reads, attribute stripping, and rejection
  of an invalid replacement without changing its active reference.
- Built-app Chromium proof verified desktop and mobile empty states, settings,
  actual source conversion and preview, publication through the form, all six
  overlays enabled together, and one independent deselection. No page errors.
- The proof restored empty database records, removed its owned bucket objects,
  and signed out the final browser session.

Evidence lives in .local/verification/gis-api, gis-conversion, and gis-20261117.
The final browser log is gis-20261117/browser.log. Screenshots include the source
preview and simultaneous layer display. These are local evidence, not source assets.

## Limits

Initial full E2E preflight failed because the isolated carta_modules_e2e database
is absent. No E2E database reset or bucket clear ran. Bounded real proofs used the
configured development target, restored records, and removed only proof objects.
Development Vite dependency optimization stalled during live edits; the successful
full browser proof used the standard production build and preview command.
Concurrent publication races and storage cleanup failures were not fault-injected.
The application does not promise support for arbitrary GIS inputs or repair
self-intersecting source geometry. Source dimensions, coordinate systems, canonical
properties, coordinate ranges, and closed rings are checked.

## Jalur Evakuasi

The migration adds the dataset to existing installations. The administrator can
preview and publish both route stages and the TES and TEA points from the supplied
GeoPackage. The public map and dashboard share one overlay and legend.

- The supplied GeoPackage converted to 19 route features and five evacuation
  points. Conversion rejected a missing group, an incorrect geometry type, and
  an unrelated GeoPackage. The existing exposure file still gave 14,063 people.
- Chromium verified preview, authorized publication, a fresh public read, and
  rejection of an incomplete replacement without a change to the active data.
  On a mobile viewport, both route colors, both marker types, and the legend
  rendered. Disabling the layer removed the routes and markers.
- Type checks, focused lint, the web build, and surface architecture checks
  passed. The configured E2E database and bucket were absent. The browser check
  used the development database and temporary local storage. It restored the
  empty dataset record and removed the proof object.
- Local evidence is in `.local/verification/jalur-evakuasi`.

## Vulnerability and evacuation support layers

The catalog and migration add 14 independently replaceable datasets. The
converter selects named shapefiles and GeoPackage tables from the three Drive
files. Large upload requests use gzip and the bucket stores complete GeoJSON.

- Converted all 14 source layers and the existing evacuation overlay. Feature
  counts matched the source files. The converter rejected a ZIP that lacked
  the selected shapefile.
- Applied the migration to the configured development database. It contains 20
  GIS records. API and SDK type checks, focused API and web lint, the web build,
  and surface architecture checks passed.
- Chromium published physical vulnerability, environmental vulnerability, and
  warning signs through the admin form. Fresh public reads matched the source
  counts. The mobile map exposed 21 controls and allowed independent selection.
- The E2E database and bucket were absent. Browser proof used the migrated
  development database and an isolated local MinIO bucket. Evidence is in
  `.local/verification/gis-layer-expansion`.
- The Vercel API build runs database migrations in production. The self-hosted
  deploy workflow applies migrations to its own database.

## Interseksi

Prepare one archive at a time from the repository root. Keep the source ZIP
filename as supplied by the GIS team. Use the coverage report to check the
class counts, repairs, and classes with no pixels at zoom 19.

```sh
uv run --no-project --python 3.11 \
  --with pyogrio==0.13.0 --with pyarrow==26.0.1 --with shapely==2.2.0 \
  --with rasterio==1.4.4 --with pyproj==3.7.2 --with pmtiles==3.8.1 \
  --with pillow==13.0.0 scripts/prepare-gis-intersection.py \
  INTERSECTION13_DONE.zip intersection-13.pmtiles > intersection-13-coverage.json
```

Merge the prepared archives for 4, 6, 7, 9, 11, and 13 into one file.
Put only these six PMTiles archives in `prepared/`.

```sh
uv run --no-project --python 3.11 --with pmtiles==3.8.1 --with pillow==13.0.0 \
  python scripts/merge-gis-intersections.py intersection.pmtiles prepared/*.pmtiles
```

In Settings > Data GIS, select Interseksi. Preview `intersection.pmtiles`
and submit it. The browser uploads the file directly to the bucket. For a
bucket on a separate origin, allow PUT with `Content-Type` and `If-None-Match`.

The migration creates the Interseksi record. Publish the merged file after
the release starts. The toggle is unavailable until the upload succeeds.
The earlier six rows and bucket objects remain available for recovery.

The new archive preserves the source pixels at zooms 14 through 19. The
zoom 12 and 13 tiles let the map show all six strips at an overview scale.
The independent pixel check found zero overlapping opaque source pixels.

Chromium uploaded the archive through Data GIS to an isolated MinIO bucket.
An anonymous range read matched the original file. The public and dashboard
maps rendered Interseksi through the Bahaya group. A keyboard check verified
that Back preserves the selection and returns focus to the group button.

## Progeo overlays

The GeoJSON importer reprojects all four GIS team files from EPSG:32749.
The uploaded attributes retain their source values after trimming text. The
two dusun files contain the same 18 boundaries. The map joins the popup
attributes by record ID and dusun name when both overlays are visible.

The fruit gallery uses eight matching Wikimedia Commons photos. Each photo
links to its source. The GeoJSON determines the photos shown for each dusun.

The local browser uploaded all four files. It verified the saved attributes
and coordinates for all 46 features. A click on a dusun showed both attribute
tables, a loaded fruit photo, and the photo credits.

Batas Dusun is a separate map control for the existing Demografi Dusun
polygons. The browser verified 18 dashed outlines, name labels, and the
name and RW popup. Both controls share one dataset request. With Demografi
Dusun and Komoditas Buah Dusun selected, the combined popup still works.

Chromium verified the default Batas Dusun selection and eight GIS marker icons.
At 320 px, the Demografi popup keeps labels and values separate, and the
Glepung gallery shows six fruit photos.
