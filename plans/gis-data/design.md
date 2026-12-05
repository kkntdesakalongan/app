# GIS data and map layers

Design: Approved
Implementation: Current
Intersection overlays: Approved and implemented

## Purpose and scope

The user approved this contract in the conversation and authorized implementation.
Public visitors can select independent overlays on both existing map views.
Authorized users maintain the supported datasets under Settings > Data GIS.

Included are browser conversion, preview, server validation, processed object storage,
seeded dataset records, permissions, public reads, and map layer controls.
Statistics pages, 3D imagery, raw source storage, arbitrary new source types,
framework changes, and dataset creation or deletion are excluded.

## Dataset ownership

One table contains fixed dataset records. A shared application catalog owns names,
accepted source formats, conversion rules, and supplied map layer identities.
The database references dataset codes and stores the active processed asset and
upload metadata. Seeds insert missing records and preserve uploaded data.

| Dataset | Supplied layers |
|---|---|
| bahaya | Bahaya |
| keterpaparan | Penggunaan Lahan, Estimasi Penduduk |
| area-longsor | Area Longsor |
| area-terdampak | Area Terdampak |
| persil-tanah | Persil Tanah |
| jalur-evakuasi | Jalur Evakuasi |
| kerentanan-fisik, fasilitas-kesehatan, fasilitas-umum, fasilitas-pendidikan, rumah | Kerentanan Fisik, Fasilitas Kesehatan, Fasilitas Umum, Fasilitas Pendidikan, Rumah |
| kerentanan-lingkungan, kelas-hutan, kelas-semak | Kerentanan Lingkungan, Kelas Hutan, Kelas Semak |
| rambu-jalur-evakuasi, rambu-peringatan, titik-longsor, jaringan-jalan, masjid, batas-administrasi | Rambu Jalur Evakuasi, Rambu Peringatan, Titik Longsor, Jaringan Jalan, Masjid, Batas Administrasi |
| dusun-demografi | Demografi Dusun, Batas Dusun |

All records start without a file. Settings provides list, detail, and update.
There are no create or delete operations. Existing role permissions govern
view and update access. Public map reads do not require a session.

## Upload workflow

1. Select a supported local source for an existing dataset.
2. Convert geometry to WGS84 in the browser and normalize attributes.
3. Preview the resulting geometry before submission.
4. Submit converted output only. Validate it on the server.
5. Store it in the existing bucket, then update the active dataset reference.

A failed conversion or replacement preserves the existing active file.
Original source files are not uploaded or retained by this workflow.
The stored output retains complete geometry and required attributes.
The browser compresses large upload requests. The API decodes and validates
the data before storage. Public reads can return compressed GeoJSON.
The settings page shows source filename, availability, supplied layers, and update data.

## Source interpretation

The standalone hazard shapefile defines hazard classes.
Keterpaparan uses KELAS for land use and p for estimated population.
Its conflicting hazard classes are not published.
Population values describe estimates allocated to settlement areas, not people points.
Source CRS must be read and transformed explicitly. The supplied GeoPackages use
EPSG:32749 and EPSG:23835. Unsupported files or projections return clear errors.
Unverified affected-land area and percentage attributes must not appear as facts.
Jalur Evakuasi imports both route stages and the temporary and final evacuation
points from four named tables. Its GeoPackage also supplies six independent
datasets. Select the named table for each upload and require the applicable
point, line, or polygon geometry.

Select the named polygon shapefile from the physical or environmental vulnerability
ZIP for each upload. Use KELAS for physical vulnerability. Use SKOR values 1, 2,
and 3 for low, medium, and high environmental vulnerability. Show missing classes
as unavailable. Publish only the normalized class and applicable display name.
The Risiko folder has no source files.

## Map interaction

Add Map layers in the bottom controls (shared by `/map` and `/dashboard`), organizing all 32 layers across 30 datasets in an extensible, Drive-aligned 7-group catalog:
1. `batas-wilayah` — Batas Wilayah (Peta Dasar): `batas-administrasi` and `batas-dusun` (supplied as a second independent layer from `dusun-demografi`, mirroring `keterpaparan` -> `["penggunaan-lahan", "estimasi-penduduk"]`).
2. `bahaya` — Bahaya (`OUTPUT / BAHAYA`): direct `bahaya` layer and nested collapsible subgroup `bahaya-interseksi` (`Skoring & Interseksi (Raster)`, default collapsed) holding `intersection-4`, `intersection-6`, `intersection-7`, `intersection-9`, `intersection-11`, and `intersection-13`.
3. `keterpaparan` — Keterpaparan (`OUTPUT / KETERPAPARAN`): `penggunaan-lahan` and `estimasi-penduduk`.
4. `kerentanan` — Kerentanan (`OUTPUT / KERENTANAN`): `Kerentanan Fisik` (`kerentanan-fisik`, `fasilitas-kesehatan`, `fasilitas-umum`, `fasilitas-pendidikan`, `rumah`) and `Kerentanan Lingkungan` (`kerentanan-lingkungan`, `kelas-hutan`, `kelas-semak`).
5. `jalur-evakuasi` — Jalur Evakuasi (`OUTPUT / JALUR EVAKUASI`): `jalur-evakuasi`, `rambu-jalur-evakuasi`, `rambu-peringatan`, `titik-longsor`, `jaringan-jalan`, and `masjid`.
6. `tanah-musnah` — Tanah Musnah (`OUTPUT / TANAH MUSNAH`): `area-longsor`, `area-terdampak`, and `persil-tanah`.
7. `progeo` — Progeo (Profil Dusun & Kesehatan) (`PROGEO/`): `dusun-demografi`, `dusun-komoditas`, `posyandu`, and `puskesmas`.

Approved UI exception: replace the prior flat 31-item list with collapsible Drive groups, active/available counts, inline symbol swatches matching `gisLegend`, an in-panel search/filter input that auto-expands matching groups, `Bersihkan semua`, and group-level `Aktifkan grup` / `Matikan grup` controls that explicitly exclude PMTiles raster layers (`intersection-*`) from bulk activation. Unavailable datasets show `Belum diunggah` and cannot be selected. Closing the control preserves visibility. `/map` also supports `?preset=<group-id>` (expanding the group and enabling available primary vector layers while leaving raster intersections off) and `?layers=id1,id2` deep links. Both public map and dashboard use the same map component (`LocationMap`), with `/dashboard` isolated from URL query-param side effects. Keep existing pins, EWS controls, toolbar actions, safe areas, and navigation. Draw markers above polygons and use consistent overlay ordering (`gis-tiles` -> `gis-polygons` -> `ews-ranges` -> `gis-roads` -> `gis-routes` -> `gis-points`). Each visible layer has meaningful styling and legend text. Jalur Evakuasi shows both route stages and the TES and TEA points together. Use current Loom controls, Reka UI primitives, app fonts, and light and dark theme tokens.

## Verification

Prove conversion against the supplied source files, including projection alignment
and the selected population field. Verify settings permissions, immutable seeded
identities, empty defaults, and successful replacement without publishing failures.
Use required API, SDK, and web checks. Run focused browser proof for conversion,
preview, persistence, and independent map toggles. Record unavailable prerequisites
and unverified outcomes in delivery notes. Do not add tests for standard CRUD glue.

## Intersection overlays

Add one selectable overlay for each intersection number in the GIS team's
[`DONE` archives](https://drive.google.com/drive/folders/1Ta5YeH1qu1SbXM7ePIcc0nObB0UTy4P8).
Use intersections 4, 6, 7, 9, 11, and 13. The two Intersection 4 archives have
different geometry files. Use the more recently modified `INTERSECTION_4_DONE.zip`.

Read `KELAS` as the land-use class. Use the existing land-use colors and show
the source classes in the legend. Use `Tidak tersedia` for a missing class.
Report classes with no visible pixels at the map's maximum zoom. Keep the
same colors on both existing map views.

Prepare the tiles outside the browser. Process one archive at a time and
reproject from the shapefile's declared coordinate system. Repair invalid
polygons and compare class coverage before publication. Package one raster
PMTiles archive per intersection with its bounds, zoom levels, and legend.
The map reads the tiles for its visible area and draws them below markers.

Keep one active archive reference per dataset in Data GIS. An authorized
publisher uploads the prepared archive to the existing bucket. Validate the
archive and its metadata before switching the active reference. A failed
replacement leaves the previous archive available. Public reads use bounded
byte ranges from the active archive.

Verify all selected source archives, the exact class field, and the class
coverage at the map's maximum zoom. Check both map views with one real tileset.
Prove that a failed replacement preserves the active archive.

## Progeo overlays

Add Demografi Dusun, Komoditas Buah Dusun, Posyandu, and Puskesmas as separate
overlays. Accept the supplied GeoJSON in Settings > Data GIS. Reproject the
declared EPSG:32749 geometry to WGS84 before preview and storage.

`dusun-demografi` also supplies `batas-dusun` (`Batas Dusun`) as an independent
boundary overlay in `Batas Wilayah (Peta Dasar)`, sharing the same cached
dataset (`Id`, `NAMA DUSUN`, `RW`) without requiring a separate upload or
database migration. `batas-dusun` renders as a crisp dashed boundary outline
(`fillOpacity: 0`) with zoom-gated (`zoom >= 13`) non-interactive centered
`NAMA DUSUN` labels, a concise `NAMA DUSUN` + `RW` popup when active alone, and
map search support; if Tim Peta Dasar later delivers a standalone boundary file,
`batas-dusun` can be split into its own dataset code and migration.

Show the source attributes when a visitor selects a feature. When both dusun
overlays are visible, match the record ID and dusun name in the popup so one
click shows both sets of attributes. Use a fruit photo that matches each known
commodity in `BUAH`. Include the photographer, license, and source with the
images. The GeoJSON record supplies the fruit names.
