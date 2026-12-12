import argparse
import json
import sqlite3
from contextlib import closing
from io import BytesIO
from pathlib import Path
from tempfile import TemporaryDirectory

from PIL import Image, ImageColor
from pmtiles.convert import mbtiles_to_header_json
from pmtiles.tile import zxy_to_tileid
from pmtiles.writer import Writer


def convert(source, output):
    with closing(sqlite3.connect(source.resolve().as_uri() + "?mode=ro", uri=True)) as db:
        db.execute("PRAGMA trusted_schema=OFF")
        tags = dict(db.execute("SELECT name, value FROM metadata"))
        if tags["format"] != "png" or tags.get("scheme", "tms") != "tms":
            raise ValueError("Use PNG tiles with TMS row numbers.")
        west, south, east, north = map(float, tags["bounds"].split(","))
        if not (-180 <= west < east <= 180 and -90 <= south < north <= 90):
            raise ValueError("Invalid bounds.")
        header, _ = mbtiles_to_header_json(tags)
        metadata = json.loads(tags["json"])
        if metadata["dataset_code"] not in ("bahaya-longsor", "risiko-longsor", "intersection"):
            raise ValueError("Unsupported dataset.")
        colors = {ImageColor.getrgb(entry["color"]) for entry in metadata["legend"]}
        tiles = {}
        for z, x, row, data in db.execute("SELECT zoom_level, tile_column, tile_row, tile_data FROM tiles"):
            if not (0 <= z <= 26 and 0 <= x < 2**z and 0 <= row < 2**z):
                raise ValueError("Invalid tile address.")
            address = zxy_to_tileid(z, x, 2**z - 1 - row)
            if address in tiles:
                raise ValueError("Duplicate tile address.")
            with Image.open(BytesIO(data), formats=["PNG"]) as tile:
                if tile.size != (256, 256):
                    raise ValueError("Expected 256 pixel tiles.")
                pixels = tile.convert("RGBA").getcolors(65536)
                if any((r, g, b) not in colors for _, (r, g, b, a) in pixels if a):
                    raise ValueError(f"Unexpected color at {z}/{x}/{row}.")
            tiles[address] = data
    if not tiles:
        raise ValueError("Empty archive.")
    with TemporaryDirectory(dir=output.parent) as directory:
        archive = Path(directory) / output.name
        with archive.open("wb") as stream:
            writer = Writer(stream)
            for address in sorted(tiles):
                writer.write_tile(address, tiles[address])
            writer.finalize(header, metadata)
        archive.replace(output)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Convert Kalongan raster MBTiles to PMTiles for Data GIS.")
    parser.add_argument("source", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    if args.source.suffix != ".mbtiles" or args.output.suffix != ".pmtiles":
        parser.error("Give a .mbtiles input and a .pmtiles output.")
    convert(args.source, args.output)
