# GIS data and map layers

Design: Approved
Implementation: In progress

## Purpose and scope

Public visitors can select independent overlays on both existing map views.
Authorized users maintain the supported datasets under Settings > Data GIS.

Included are two clear dataset types (Vector and Tile Archive), uniform vector uploads (`.geojson`, `.json`, `.gpkg`, `.zip`), interactive layer selection and column mapping using standard Loom inputs, map preview, server validation, dual object storage (original source file + published map asset), authenticated original-source download, seeded dataset records, permissions, public reads, and map layer controls.
Statistics pages, 3D imagery, server-side PMTiles generation, arbitrary new source types, framework changes, and dataset creation or deletion are excluded.

## Requirements

| Capability | Actor and access | Observable result |
|---|---|---|
| List GIS datasets | Authenticated user (`view-gis-data`) | Shows dataset name, type (`Vektor` or `Ubin Peta`), status, filename, and update time. |
| Inspect GIS dataset and download source | Authenticated user (`view-gis-data`) | Shows metadata and an action to download the exact original uploaded source file when present. |
| Upload vector dataset | Authenticated user (`update-gis-data`) | Accepts `.geojson`, `.json`, `.gpkg`, or `.zip` uniformly across all vector datasets; auto-selects recognized layers and columns with standard Loom `SelectInput` overrides; previews geometry; stores both the untouched source file and validated published GeoJSON. |
| Upload tile archive dataset | Authenticated user (`update-gis-data`) | Accepts `.pmtiles` for tile datasets; validates archive header, sample PNG tile, and metadata; stores the archive once as both source and published asset. |
| Render public overlays | Public visitor (no session) | Reads only validated published assets (`application/geo+json` or PMTiles byte ranges). Raw source files are never exposed publicly. |

## Dataset ownership

One table (`gis_data`) contains fixed dataset records. A shared application catalog (`@kalongan/gis`) owns names, dataset type (`vector` or `tiles`), default recognized layer/table/shapefile names, column mapping definitions (default recognized raw and canonical names), and supplied map layer identities.
The database references dataset codes and stores `assetKey` (active published map asset), `sourceKey` (stored original uploaded source file), `filename`, `featureCount`, and `updatedAt`. Seeds insert missing records and preserve uploaded data. A migration adds `source_key` and backfills it from `asset_key` for already-uploaded rows so existing files remain downloadable.

| Type | Dataset | Supplied layers |
|---|---|---|
| Vector | bahaya | Bahaya (arsip) |
| Vector | kapasitas | Kapasitas Dusun |
| Vector | keterpaparan | Penggunaan Lahan, Estimasi Penduduk, Pertanian, Perkebunan |
| Vector | area-longsor | Area Longsor |
| Vector | area-terdampak | Area Terdampak |
| Vector | persil-tanah | Persil Tanah |
| Vector | jalur-evakuasi | Rute Titik Longsor ke TES, Rute TES ke TEA, Titik Evakuasi Sementara (TES), Titik Evakuasi Akhir (TEA) |
| Vector | kerentanan-fisik, kerentanan-lingkungan, kerentanan-sosial, kerentanan-ekonomi | Kerentanan Fisik, Kerentanan Lingkungan, Kerentanan Sosial, Kerentanan Ekonomi |
| Vector | rambu-jalur-evakuasi, rambu-peringatan, titik-longsor, jaringan-jalan, fasilitas-kesehatan, fasilitas-pendidikan | Rambu Evakuasi, Rambu Peringatan, Titik Longsor, Jalan, Kesehatan, Pendidikan |
| Vector | dusun-demografi | Demografi Dusun, Batas Dusun |
| Vector | dusun-komoditas | Komoditas Buah Dusun |
| Vector | dusun-pertanian | Komoditas Pertanian & Perkebunan |
| Vector | posyandu | Posyandu |
| Vector | puskesmas | Puskesmas |
| Tile Archive | bahaya-longsor | Bahaya Longsor |
| Tile Archive | risiko-longsor | Risiko Longsor |
| Tile Archive | intersection | Interseksi |

All records start without a file. Settings provides list, detail (with original-source download), and update.
There are no create or delete operations. Existing role permissions (`view-gis-data`, `update-gis-data`) govern settings reads, source downloads, and uploads. Public map reads do not require a session.

## Upload workflow

### Surfaces (standard Loom components only)

- `ListView` displays `name`, `kind` (`Vektor` / `Ubin Peta`), `available`, `filename`, and `updatedAt`.
- `DetailView` displays `name`, `kind`, `layers`, `available`, `filename`, `featureCount`, and `updatedAt`, plus an outlined download button (`Unduh berkas sumber`) in `#header-actions` when `sourceAvailable` is true.
- `FormView` uses only standard Loom inputs (`FileInput` in `mode: 'file'` and `SelectInput`), removing the custom `GisSourceInput` wrapper:
  - **Source file (`FileInput`, max 25 MiB)**: accepts `.geojson`, `.json`, `.gpkg`, `.zip` for all `vector` datasets, and `.pmtiles` for all `tiles` datasets.
  - **Layer selection (`SelectInput`)**: appears only when a vector `.gpkg` or `.zip` contains multiple layers. Auto-defaults to the dataset's currently recognized table/shapefile name if present. For `jalur-evakuasi` multi-layer uploads, shows four `SelectInput` fields (one per route stage and TES/TEA point layer), auto-defaulted to the four recognized tables.
  - **Column mapping (`SelectInput`)**: appears for vector datasets that require or accept mapped attributes after a file and layer are selected. Populates options from the selected layer's columns and **auto-defaults each field to the currently recognized column** (matching both raw GIS names and canonical names across all vector formats). Optional fields are clearable.
- Read-only map preview (`GisPreview`) renders in a standard M3 `Card variant="outlined"` below `FormView` on the edit page whenever the current file, layer, and column mapping produce a valid overlay.

### Submission and storage flow

1. User selects a local source file in Loom `FileInput`.
2. For vector datasets, a browser Web Worker inspects the file (layers, CRS, columns), auto-fills recognized layer and column defaults, converts geometry to WGS84 (`EPSG:4326`), and normalizes mapped attributes into canonical GeoJSON for preview. For tile datasets, the browser reads and validates the PMTiles header and metadata for preview.
3. On submit, the client requests a presigned staging URL from `POST /gis-data/source-upload/{id}` (`update-gis-data`), uploads the **exact original file** via `PUT` (`If-None-Match: *`) to `gis-staging/{code}/{userId}/{uuid}.{ext}`, and commits via `PATCH /gis-data/update/{id}`:
   - Vector commit sends `{ filename, sourceKey, data }` (or `{ filename, sourceKey, gzipBase64 }` when the converted GeoJSON is 4,000,000 bytes or larger).
   - Tile commit sends `{ filename, sourceKey }`.
4. The server verifies the staging key ownership and size (<= 25 MiB):
   - Vector: re-validates the published GeoJSON against `gisDatasetProperties(code)`, copies the staged file verbatim to `gis/{code}/source/{uuid}.{ext}`, and writes the validated GeoJSON to `gis/{code}/published/{uuid}.geojson`.
   - Tile: copies the staged archive verbatim to `gis/{code}/{uuid}.pmtiles`, validates PMTiles v3 header, sample PNG tile, and `gisTileMetadataSchema`, and points both `assetKey` and `sourceKey` to that archive.
5. The server updates `gis_data` with an optimistic concurrency check on the previous `assetKey` (HTTP 409 on conflict), then deletes the staging object and any superseded previous objects (deduplicated when previous `assetKey === sourceKey`).

| Trigger | Result and effects | Next step |
|---|---|---|
| Conversion or mapping validation fails in browser | Submit stays blocked; active published and source assets remain unchanged. | User adjusts layer/column dropdowns or picks another file. |
| Server validation fails or HTTP 409 conflict occurs | Newly written permanent objects are deleted; previous `assetKey` and `sourceKey` stay active. | Error displays in `FormView`; user refreshes or corrects upload. |
| Obsolete object cleanup fails after DB commit | New source and published assets stay active; response returns `cleanupWarning`. | Toast warns user; navigation proceeds normally. |
| User clicks `Unduh berkas sumber` on detail page | `GET /gis-data/source/{id}` (`view-gis-data`) streams `sourceKey` with original `filename`, `Content-Disposition: attachment`, `X-Content-Type-Options: nosniff`, and `Cache-Control: private, no-store`. | Browser downloads original uploaded file. |

## Source interpretation

All vector formats (`.geojson`, `.json`, `.gpkg`, `.zip`) follow the same recognition and normalization rules—there is no format-specific split between raw and canonical column names:

- Source CRS is read and transformed explicitly to `EPSG:4326`: GeoPackage supports SRS `4326`, `32749`, and `23835`; GeoJSON supports `EPSG:4326`/`CRS84` and `EPSG:32749`; Shapefile `.zip` reprojects via its `.prj` file (`shpjs`). Unsupported projections return clear errors.
- Default recognized layer and column mappings preserve all existing team deliveries:
  - `bahaya`: hazard class defaults to `KELAS_3` or `hazardClass`.
  - `kapasitas`: defaults to `NAMA DUSUN`/`name`, `KELAS_CAPA`/`capacityClass`, `S_Capacity`/`capacityScore` (missing values allowed and rendered gray).
  - `keterpaparan`: defaults to `KELAS`/`landUse` and `p`/`estimatedPopulation` (conflicting hazard classes are not published; population applies to `Pemukiman`).
  - `area-longsor`: defaults to `lokasi`/`location` and `luas_m2`/`areaM2`.
  - `area-terdampak` and `persil-tanah`: defaults to `NIB`/`parcelId` and `PENGGUNAAN`/`landUse`.
  - `jalur-evakuasi`: multi-layer sources default to the four tables (`rute_titik longsor ke tes`, `rute_tes ke_tea`, `titik_evakuasi_sementara`, `master poin TEA`) with optional name column defaulting to `nama`/`name`; single-layer sources default to `kind` and optional `name`/`nama`.
  - Supporting evacuation datasets (`rambu-jalur-evakuasi`, `rambu-peringatan`, `titik-longsor`, `jaringan-jalan`, `masjid`, `batas-administrasi`): default to their existing GeoPackage table names and optional name columns (`arah rambu`, `keterangan`, `WADMKD`, or `name`) when present.
  - Vulnerability datasets (`kerentanan-fisik`, `fasilitas-kesehatan`, `fasilitas-umum`, `fasilitas-pendidikan`, `rumah`, `kerentanan-lingkungan`, `kelas-hutan`, `kelas-semak`): default to their existing shapefile names and class/name columns (`KELAS`, `SKOR`, `vulnerabilityClass`; `Keterangan`, `NAMA`, `PENDIDIKAN`, `name`). Numeric scores `1`/`2`/`3` map to `RENDAH`/`SEDANG`/`TINGGI`; blank values map to unavailable.
  - Progeo datasets (`dusun-demografi`, `dusun-komoditas`, `posyandu`, `puskesmas`): default to their existing Progeo column names (`Id`, `NAMA DUSUN`, `KK`, `RW`, `PENDUDUK`, `KEPADATAN`, `PEN MISKIN`, `BALITA`, `LANSIA`, `DISABILITA`, `IBU HAMIL`, `PEN LAKI`, `PEN WANITA`, `BUAH`, `Nama`, `Northing`, `Easting`, `NO`, `Dusun`).
- Published GeoJSON retains only the validated geometry and mapped canonical attributes; unverified or extra columns remain safely inside the stored original source file and are never published to the public map.

## Capacity, hazard, and risk

Upload the [capacity ZIP](https://drive.google.com/file/d/1-y9r2gqWeYLu8mYI-z911ljlgjMlBAIu/view)
to Kapasitas Dusun. Keep only the name from `NAMA DUSUN`, the score from
`S_Capacity`, and the class from `KELAS_CAPA`. Nine of the 30 polygons have
no score or class. Use gray for missing values. For capacity, low is red,
medium is yellow, and high is green. Reverse red and green for hazard and risk.

The [hazard delivery](https://drive.google.com/drive/folders/1SXeBputMg4dWXfl0K5LYk83uWfaFMIcr)
supplies sections 1–3, 5–7, and 10–12. Use the team's [section 13](https://drive.google.com/file/d/1UiyDYyAzYKfp_6OcfcZpophScKPpD4R2/view)
and [DONE files](https://drive.google.com/drive/folders/1Ta5YeH1qu1SbXM7ePIcc0nObB0UTy4P8)
for 4, 8, and 9. The small section 8 patch and the nonempty geometry in
section 9 match the corresponding DONE pixels. Count each section once.
Use the numeric hazard class for each section, including `KELASS` for
7, 11, and 13. Keep the previous Bahaya overlay available as an archive.

The [risk delivery](https://drive.google.com/drive/folders/1zeOYg_PNS5AKCLyT-tKAbKlFhkn4pLOj)
covers sections 1, 2, 7, 12, and 13. Use `KELAS_1` for section 1 and
`KELAS_RISK` for the rest. Sections 1 and 2 have blank classes. Sections
12 and 13 include zeros. Show both as unavailable. Keep areas outside
coverage transparent. The two versions of section 13 give identical pixels.
Use CVH_13 only. Never infer risk from hazard.

For these raster layers, sample the EPSG:32749 polygons on a 0.2 m grid.
Use nearest-neighbor reprojection to EPSG:3857 and PNG tiles for zooms
12–19. Classes 1, 2, and 3 mean low, medium, and high. MBTiles uses TMS
rows and stores the application metadata in its `json` field. Set
`dataset_code`, `source_features`, `legend`, and the normalized
`source_field` (`KELAS_BAHAYA` or `KELAS_RISK`). Use the four entries from
`hazardLegend` in catalog order.

With Pillow and pmtiles 3.8.2 installed, run
`python scripts/prepare-gis-mbtiles.py bahaya-longsor.mbtiles bahaya-longsor.pmtiles`.
Repeat for risiko-longsor. Upload each PMTiles file to its Data GIS record.
This preserves the PNG bytes and lets the map read only visible tiles.

## Map interaction

Add Map layers to the bottom map controls. The panel spans the padded map
width on mobile and has a maximum width of 30 rem on desktop. It covers the
Legend control while open. Show three columns of group buttons. Each group
has its own icon and shows a badge when any of its layers are active.
Selecting a group opens its layer list. Back returns to the grid and
preserves the selected overlays. Use the Drive groups Batas Wilayah, Bahaya,
Jalur Evakuasi, Kerentanan, Risiko, Tanah Musnah, Fasilitas Umum, and Tematik.
Fade and scale the group grid and list on change. Respect reduced motion.
Any combination of overlays is valid.
Unavailable datasets cannot be selected. Closing the control preserves visibility.
Both public map and dashboard use the same map component.
Keep existing pins, EWS controls, toolbar actions, safe areas, and navigation.
Draw markers above polygons and use consistent overlay ordering.
Each visible layer has meaningful styling and legend text.
Use a distinct icon for each GIS point type and show the same icon in the legend.
Jalur Evakuasi shows both route stages and the TES and TEA points together.
Use current Loom controls, app fonts, and light and dark theme tokens.

## Verification

Prove conversion against the supplied source files, including projection alignment
and the selected population field. Verify settings permissions, immutable seeded
identities, empty defaults, and successful replacement without publishing failures.
Use required API, SDK, and web checks. Run focused browser proof for conversion,
preview, persistence, and independent map toggles. Record unavailable prerequisites
and unverified outcomes in delivery notes. Do not add tests for standard CRUD glue.

## Intersection overlay

Publish one Interseksi overlay from the six published intersection archives
for 4, 6, 7, 9, 11, and 13. These archives came from the approved
[`DONE` files](https://drive.google.com/drive/folders/1Ta5YeH1qu1SbXM7ePIcc0nObB0UTy4P8).

Read `KELAS` as the land-use class. Use the existing land-use colors and show
the source classes in the legend. Use `Tidak tersedia` for a missing class.
Report classes with no visible pixels at the map's maximum zoom. Keep the
same colors on both existing map views.

Prepare the source tiles outside the browser. Merge their PNG tile pyramids
into one PMTiles archive with the union bounds and a single legend. Keep their
original pixels at zooms 14 through 19. Add nearest-neighbor overview tiles
through zoom 12 to fit the whole layer on a narrow map. The map reads tiles
for the visible area and draws them below markers.

Keep one active archive reference for Interseksi in Data GIS. Retain the six
old rows and objects for recovery. The public map and Data GIS list current
catalog codes. An authorized publisher uploads the prepared archive to the
existing bucket. Validate the
archive and its metadata before switching the active reference. A failed
replacement leaves the previous archive available. Public reads use bounded
byte ranges from the active archive.

Verify the merged archive against the source pixels, feature counts, and
legend. Check both map views with the merged archive.
Prove that a failed replacement preserves the active archive.

## Tematik overlays

Pertanian and Perkebunan filter the existing Keterpaparan polygons by land use.
Pertanian includes Ladang, Sawah Irigasi, and Sawah Tadah Hujan. Perkebunan
includes only Perkebunan. Both use the land-use colors and share the same
download with Penggunaan Lahan and Estimasi Penduduk.

Use the fifteen [Progeo commodity photos](https://drive.google.com/drive/folders/1uCfVIt4bnBHgjK4X4ZoMHcdkQle41y0_)
for fruit, agriculture, and plantation commodities in popups and the village profile.
Link each thumbnail to the supplied photo.

Add Demografi Dusun, Komoditas Buah Dusun, Komoditas Pertanian & Perkebunan, Posyandu, and Puskesmas as separate
overlays. Accept the supplied GeoJSON in Settings > Data GIS. Reproject the
declared EPSG:32749 geometry to WGS84 before preview and storage.

Batas Dusun uses the Demografi Dusun polygons and starts selected when data is
available. Its layer control lets users turn it off independently.
Show dashed outlines, dusun names at zoom 13 and above, and the name and RW
in the popup when Batas Dusun is the only dusun layer selected.

Show the source attributes when a visitor selects a feature. Use a scrollable
popup body for long records and keep the title and close control visible. When
both dusun overlays are visible, match the record ID and dusun name in the popup
so one click shows both sets of attributes. Use a fruit photo that matches each
known commodity in `BUAH`. Each photo links to its source. The GeoJSON record
supplies the fruit names.
