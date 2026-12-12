# GIS data and map layers

Design: Approved
Implementation: Current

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
| bahaya | Bahaya (arsip) |
| bahaya-longsor | Bahaya Longsor |
| kapasitas | Kapasitas Dusun |
| risiko-longsor | Risiko Longsor |
| keterpaparan | Penggunaan Lahan, Estimasi Penduduk, Pertanian, Perkebunan |
| area-longsor | Area Longsor |
| area-terdampak | Area Terdampak |
| persil-tanah | Persil Tanah |
| jalur-evakuasi | Jalur Evakuasi |
| kerentanan-fisik, fasilitas-kesehatan, fasilitas-umum, fasilitas-pendidikan, rumah | Kerentanan Fisik, Fasilitas Kesehatan, Fasilitas Umum, Fasilitas Pendidikan, Rumah |
| kerentanan-lingkungan, kelas-hutan, kelas-semak | Kerentanan Lingkungan, Kelas Hutan, Kelas Semak |
| rambu-jalur-evakuasi, rambu-peringatan, titik-longsor, jaringan-jalan, masjid, batas-administrasi | Rambu Jalur Evakuasi, Rambu Peringatan, Titik Longsor, Jaringan Jalan, Masjid, Batas Administrasi |
| dusun-demografi | Demografi Dusun, Batas Dusun |
| intersection | Interseksi |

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
Kapasitas, Risiko, Keterpaparan, Kerentanan, Jalur Evakuasi, Tanah Musnah, and Progeo.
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

## Progeo overlays

Pertanian and Perkebunan filter the existing Keterpaparan polygons by land use.
Pertanian includes Ladang, Sawah Irigasi, and Sawah Tadah Hujan. Perkebunan
includes only Perkebunan. Both use the land-use colors and share the same
download with Penggunaan Lahan and Estimasi Penduduk.

Show the six [PROGEO commodity photos](https://drive.google.com/drive/folders/1uCfVIt4bnBHgjK4X4ZoMHcdkQle41y0_)
in the village profile. Link each thumbnail to the supplied photo. The source
does not assign these crops to individual dusun or polygons.

Add Demografi Dusun, Komoditas Buah Dusun, Posyandu, and Puskesmas as separate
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
