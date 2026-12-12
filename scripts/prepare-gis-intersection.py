import argparse
import json
import math
import sys
from collections import Counter
from io import BytesIO
from itertools import product
from pathlib import Path, PurePosixPath
from tempfile import TemporaryDirectory
from zipfile import ZipFile

import numpy as np
import pyogrio
import shapely
from PIL import Image
from pmtiles.tile import Compression, TileType, zxy_to_tileid
from pmtiles.writer import Writer
from pyogrio.raw import open_arrow
from pyproj import Transformer
from rasterio.features import rasterize
from rasterio.transform import from_origin

DATASETS = {
    "INTERSECTION_4_DONE.zip": "intersection-4",
    "INTERSECTION6_DONE.zip": "intersection-6",
    "INTERSECTION_7_DONE.zip": "intersection-7",
    "INTERSECTION9_DONE.zip": "intersection-9",
    "INTERSECTION11_DONE.zip": "intersection-11",
    "INTERSECTION13_DONE.zip": "intersection-13",
}
PALETTE = Path(__file__).resolve().parents[1] / "packages/kalongan-gis/src/gis-land-use-palette.json"
MISSING = "Tidak tersedia"
MIN_ZOOM = 14
MAX_ZOOM = 19
TILE_SIZE = 256
WORLD_EDGE = math.pi * 6378137
PIXEL_SIZE = 2 * WORLD_EDGE / (TILE_SIZE << MAX_ZOOM)


def source_layer(archive):
    with ZipFile(archive) as source:
        members = {PurePosixPath(name) for name in source.namelist()}
        shapes = [path for path in members if path.suffix.lower() == ".shp"]
        if len(shapes) != 1:
            raise ValueError("The archive must contain one polygon shapefile.")
        shape = shapes[0]
        for suffix in (".shx", ".dbf", ".prj", ".cpg"):
            if shape.with_suffix(suffix) not in members:
                raise ValueError(f"Missing shapefile member: {shape.with_suffix(suffix)}")
    path = f"/vsizip/{archive.resolve()}/{shape}"
    info = pyogrio.read_info(path)
    if info["geometry_type"] not in ("Polygon", "MultiPolygon"):
        raise ValueError("The source layer must contain polygons.")
    if "KELAS" not in info["fields"] or not info["crs"]:
        raise ValueError("The shapefile must declare its CRS and the exact KELAS field.")
    return path, info


def render(path, info, labels):
    project = Transformer.from_crs(info["crs"], 3857, always_xy=True)
    west, south, east, north = project.transform_bounds(*info["total_bounds"])
    step = 1 << (MAX_ZOOM - MIN_ZOOM)
    left = math.floor((west + WORLD_EDGE) / (PIXEL_SIZE * step)) * step
    top = math.floor((WORLD_EDGE - north) / (PIXEL_SIZE * step)) * step
    right = math.ceil((east + WORLD_EDGE) / (PIXEL_SIZE * step)) * step
    bottom = math.ceil((WORLD_EDGE - south) / (PIXEL_SIZE * step)) * step
    canvas = np.zeros((bottom - top, right - left), dtype=np.int32)
    transform = from_origin(left * PIXEL_SIZE - WORLD_EDGE, WORLD_EDGE - top * PIXEL_SIZE, PIXEL_SIZE, PIXEL_SIZE)

    indices = {label: index for index, label in enumerate(labels, 1)}
    source_rows = Counter()
    source_areas = Counter()
    repaired = 0
    empty = 0
    missing = 0
    rows = 0
    with open_arrow(path, columns=["KELAS"], batch_size=8192, use_pyarrow=True) as (meta, reader):
        for batch in reader:
            classes = batch["KELAS"].to_pylist()
            batch_indices = {}
            for value, count in Counter(classes).items():
                label = (value or "").strip()
                if not label:
                    label = MISSING
                    missing += count
                source_rows[label] += count
                batch_indices[value] = indices.setdefault(label, len(indices) + 1)
            class_ids = np.array([batch_indices[value] for value in classes], dtype=np.int32)
            polygons = shapely.from_wkb(batch[meta["geometry_name"] or "wkb_geometry"])
            invalid = ~shapely.is_valid(polygons) & ~shapely.is_missing(polygons)
            repaired += int(invalid.sum())
            polygons[invalid] = shapely.make_valid(polygons[invalid], method="structure", keep_collapsed=False)
            polygons = shapely.transform(polygons, project.transform, interleaved=False)
            areas = shapely.area(polygons)
            visible = areas > 0
            empty += int((~visible).sum())
            totals = np.bincount(class_ids[visible], weights=areas[visible], minlength=len(indices) + 1)
            for index in set(batch_indices.values()):
                source_areas[index] += float(totals[index])
            if visible.any():
                rasterize(zip(polygons[visible], class_ids[visible], strict=True), out=canvas, transform=transform)
            rows += len(batch)
            if rows // 1_000_000 != (rows - len(batch)) // 1_000_000:
                print(f"Read {rows:,} of {info['features']:,} features.", file=sys.stderr, flush=True)
    if rows != info["features"]:
        raise ValueError(f"Read {rows} features. The source header declares {info['features']}.")
    unresolved = {label: count for label, count in source_rows.items() if label not in labels}
    pixels = np.bincount(canvas.ravel(), minlength=len(indices) + 1)
    palette_indices = np.zeros(len(indices) + 1, dtype=np.uint8)
    coverage = {}
    for label, index in indices.items():
        palette_indices[index] = index if label in labels else indices[MISSING]
        count = source_rows[label]
        if count:
            coverage[label] = {
                "source_features": count,
                "source_area_3857_m2": float(source_areas[index]),
                "z19_pixels": int(pixels[index]),
                "z19_area_3857_m2": float(pixels[index] * PIXEL_SIZE**2),
            }
    print(json.dumps({
        "source_features": rows,
        "invalid_features_repaired": repaired,
        "empty_after_repair": empty,
        "missing_classes": missing,
        "unresolved_classes": unresolved,
        "coverage": coverage,
    }), flush=True)
    return palette_indices[canvas], left, top, coverage


def write_tiles(output, canvas, left, top, palette, bounds, metadata):
    colors = [0, 0, 0]
    for entry in palette:
        colors.extend(bytes.fromhex(entry["color"].removeprefix("#")))
    west, south, east, north = (round(value * 10**7) for value in bounds)
    header = {
        "tile_type": TileType.PNG,
        "tile_compression": Compression.NONE,
        "min_lon_e7": west,
        "min_lat_e7": south,
        "max_lon_e7": east,
        "max_lat_e7": north,
    }
    with output.open("wb") as file:
        writer = Writer(file)
        for zoom in range(MIN_ZOOM, MAX_ZOOM + 1):
            step = 1 << (MAX_ZOOM - zoom)
            pixels = canvas[step // 2::step, step // 2::step]
            layer = Image.fromarray(pixels)
            layer.putpalette(colors)
            x, y = left // step, top // step
            columns = range(x // TILE_SIZE, (x + layer.width - 1) // TILE_SIZE + 1)
            rows = range(y // TILE_SIZE, (y + layer.height - 1) // TILE_SIZE + 1)
            tiles = 0
            for tx, ty in sorted(product(columns, rows), key=lambda xy: zxy_to_tileid(zoom, *xy)):
                sx, sy = tx * TILE_SIZE - x, ty * TILE_SIZE - y
                tile = layer.crop((sx, sy, sx + TILE_SIZE, sy + TILE_SIZE))
                if tile.getbbox():
                    data = BytesIO()
                    tile.save(data, format="PNG", transparency=0)
                    writer.write_tile(zxy_to_tileid(zoom, tx, ty), data.getvalue())
                    tiles += 1
            if not tiles:
                raise ValueError(f"No visible tiles at zoom {zoom}.")
        writer.finalize(header, metadata)


def main():
    parser = argparse.ArgumentParser(description="Prepare an intersection raster PMTiles archive.")
    parser.add_argument("archive", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    if args.archive.name not in DATASETS:
        parser.error(f"Use an approved archive: {', '.join(DATASETS)}")
    if args.output.suffix != ".pmtiles":
        parser.error("The output path must end in .pmtiles.")
    palette = json.loads(PALETTE.read_text())
    path, info = source_layer(args.archive)
    colors = {entry["label"]: entry["color"] for entry in palette}
    canvas, left, top, coverage = render(path, info, colors)
    bounds = Transformer.from_crs(info["crs"], 4326, always_xy=True).transform_bounds(*info["total_bounds"])
    metadata = {
        "dataset_code": DATASETS[args.archive.name],
        "source_field": "KELAS",
        "source_features": info["features"],
        "legend": [{"label": label, "color": colors.get(label, colors[MISSING])} for label in coverage],
    }
    with TemporaryDirectory(dir=args.output.parent) as temporary:
        archive = Path(temporary) / "tiles.pmtiles"
        write_tiles(archive, canvas, left, top, palette, bounds, metadata)
        archive.replace(args.output)


if __name__ == "__main__":
    main()
