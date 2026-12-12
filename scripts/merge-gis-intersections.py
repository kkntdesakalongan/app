import argparse
import json
from collections import Counter, defaultdict
from io import BytesIO
from pathlib import Path
from tempfile import TemporaryDirectory

from PIL import Image, ImageChops
from pmtiles.reader import MemorySource, Reader, all_tiles
from pmtiles.tile import Compression, TileType, zxy_to_tileid
from pmtiles.writer import Writer

DATASET_CODES = tuple(f"intersection-{number}" for number in (4, 6, 7, 9, 11, 13))
PALETTE = Path(__file__).resolve().parents[1] / "packages/kalongan-gis/src/gis-land-use-palette.json"
MIN_ZOOM = 12
SOURCE_MIN_ZOOM = 14
MAX_ZOOM = 19
TILE_SIZE = (256, 256)
VISIBLE = [0] + [255] * 255
SOURCE_ZOOMS = set(range(SOURCE_MIN_ZOOM, MAX_ZOOM + 1))


def read_source(path, palette):
    source = MemorySource(path.read_bytes())
    reader = Reader(source)
    header = reader.header()
    metadata = reader.metadata()
    if (
        header["tile_type"] != TileType.PNG
        or header["tile_compression"] != Compression.NONE
        or (header["min_zoom"], header["max_zoom"]) != (SOURCE_MIN_ZOOM, MAX_ZOOM)
    ):
        raise ValueError(f"{path}: Expected uncompressed PNG tiles at zoom 14 through 19.")
    if (
        metadata.get("source_field") != "KELAS"
        or type(metadata.get("source_features")) is not int
        or metadata["source_features"] < 1
    ):
        raise ValueError(f"{path}: Expected a KELAS archive with a positive source feature count.")
    legend = metadata.get("legend")
    if not isinstance(legend, list) or not legend or any(entry not in palette for entry in legend):
        raise ValueError(f"{path}: The KELAS legend does not match the source palette.")
    indices = {palette.index(entry) + 1 for entry in legend}
    if len(indices) != len(legend):
        raise ValueError(f"{path}: The KELAS legend contains duplicate entries.")
    return header, metadata, indices, all_tiles(source)


def read_tile(data, colors, indices, code, address):
    with Image.open(BytesIO(data)) as png:
        if (
            png.format != "PNG"
            or png.mode != "P"
            or png.size != TILE_SIZE
            or png.info.get("transparency") != 0
            or png.getpalette() != colors
        ):
            raise ValueError(f"{code} tile {address}: Expected an indexed PNG with the KELAS palette.")
        tile = Image.frombytes("L", TILE_SIZE, png.tobytes())
    used = {index for _, index in tile.getcolors()} - {0}
    if not used or not used <= indices:
        raise ValueError(f"{code} tile {address}: Expected visible colors from the KELAS legend.")
    return tile


def merge_tiles(tiles):
    merged = tiles[0]
    overlaps = Image.new("L", TILE_SIZE)
    conflicts = Image.new("L", TILE_SIZE)
    for tile in tiles[1:]:
        occupied = merged.point(VISIBLE)
        shared = ImageChops.darker(occupied, tile.point(VISIBLE))
        differing = ImageChops.difference(merged, tile).point(VISIBLE)
        overlaps = ImageChops.lighter(overlaps, shared)
        conflicts = ImageChops.lighter(conflicts, ImageChops.darker(shared, differing))
        merged = Image.composite(merged, tile, occupied)
    return merged, overlaps.histogram()[255], conflicts.histogram()[255]


def add_overviews(base_tiles):
    overviews = {}
    for zoom in range(MIN_ZOOM, SOURCE_MIN_ZOOM):
        scale = 1 << (SOURCE_MIN_ZOOM - zoom)
        size = TILE_SIZE[0] // scale
        for (_, x, y), tile in base_tiles.items():
            address = zoom, x // scale, y // scale
            if address not in overviews:
                overviews[address] = Image.new("L", TILE_SIZE)
            sample = tile.resize((size, size), Image.Resampling.NEAREST)
            overviews[address].paste(sample, (x % scale * size, y % scale * size))
    return {address: tile for address, tile in overviews.items() if tile.getbbox()}


def encode_tile(tile, colors):
    png = tile.copy()
    png.putpalette(colors)
    with BytesIO() as data:
        png.save(data, format="PNG", transparency=0)
        return data.getvalue()


def merge_archives(paths, output):
    palette = json.loads(PALETTE.read_text())
    colors = [0, 0, 0]
    for entry in palette:
        colors.extend(bytes.fromhex(entry["color"][1:]))

    sources = {}
    for path in paths:
        header, metadata, indices, tiles = read_source(path, palette)
        code = metadata.get("dataset_code")
        if code not in DATASET_CODES or code in sources:
            raise ValueError(f"{path}: Unexpected or duplicate intersection dataset code {code!r}.")
        sources[code] = header, metadata, indices, tiles
    groups = defaultdict(list)
    for code in DATASET_CODES:
        header, _, indices, tiles = sources[code]
        seen = set()
        for address, data in tiles:
            if address in seen:
                raise ValueError(f"{code} tile {address}: Duplicate tile address.")
            seen.add(address)
            groups[address].append((code, data, indices))
        if len(seen) != header["addressed_tiles_count"] or {z for z, _, _ in seen} != SOURCE_ZOOMS:
            raise ValueError(f"{code}: The tile directory does not match the header.")

    headers = [source[0] for source in sources.values()]
    header = {"tile_type": TileType.PNG, "tile_compression": Compression.NONE}
    for key, bound in (("min_lon_e7", min), ("min_lat_e7", min), ("max_lon_e7", max), ("max_lat_e7", max)):
        header[key] = bound(item[key] for item in headers)
    legend_indices = set().union(*(source[2] for source in sources.values()))
    metadata = {
        "dataset_code": "intersection",
        "source_field": "KELAS",
        "source_features": sum(source[1]["source_features"] for source in sources.values()),
        "legend": [palette[index - 1] for index in sorted(legend_indices)],
    }
    encoded = {}
    base_tiles = {}
    overlaps = dict.fromkeys(range(SOURCE_MIN_ZOOM, MAX_ZOOM + 1), 0)
    conflicts = overlaps.copy()
    for address, entries in groups.items():
        zoom = address[0]
        tiles = [read_tile(data, colors, indices, code, address) for code, data, indices in entries]
        if len(tiles) == 1:
            tile = tiles[0]
            encoded[address] = entries[0][1]
        else:
            tile, shared, differing = merge_tiles(tiles)
            overlaps[zoom] += shared
            conflicts[zoom] += differing
            encoded[address] = encode_tile(tile, colors)
        if zoom == SOURCE_MIN_ZOOM:
            base_tiles[address] = tile
    overviews = add_overviews(base_tiles)
    if {z for z, _, _ in overviews} != set(range(MIN_ZOOM, SOURCE_MIN_ZOOM)):
        raise ValueError("Expected visible overview tiles at zoom 12 and 13.")
    encoded.update({address: encode_tile(tile, colors) for address, tile in overviews.items()})
    with TemporaryDirectory(dir=output.parent) as temporary:
        archive = Path(temporary) / output.name
        with archive.open("wb") as stream:
            writer = Writer(stream)
            for address in sorted(encoded, key=lambda address: zxy_to_tileid(*address)):
                writer.write_tile(zxy_to_tileid(*address), encoded[address])
            writer.finalize(header, metadata)
        archive.replace(output)
    print(json.dumps({
        "source_features": metadata["source_features"],
        "tiles_by_zoom": dict(sorted(Counter(z for z, _, _ in encoded).items())),
        "shared_tile_addresses": sum(len(entries) > 1 for entries in groups.values()),
        "overlapping_pixels_by_zoom": overlaps,
        "conflicting_pixels_by_zoom": conflicts,
    }))


def main():
    parser = argparse.ArgumentParser(description="Merge the six Interseksi raster PMTiles archives.")
    parser.add_argument("output", type=Path)
    parser.add_argument("sources", type=Path, nargs=len(DATASET_CODES))
    args = parser.parse_args()
    if args.output.suffix != ".pmtiles":
        parser.error("The output path must end in .pmtiles.")
    if args.output.resolve() in {path.resolve() for path in args.sources}:
        parser.error("The output path must differ from the source paths.")
    merge_archives(args.sources, args.output)


if __name__ == "__main__":
    main()
