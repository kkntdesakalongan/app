import { randomUUID } from "node:crypto";
import { gunzipSync } from "node:zlib";
import { validationError } from "@southneuhof/sprindle";
import { bytesToHeader, Compression, PMTiles, SharedPromiseCache, tileIdToZxy, TileType } from "pmtiles";
import { z } from "zod/v4";
import { gisMaxUploadBytes, gisTileMetadataSchema, type GisDatasetCode, type GisTileCode } from "@kalongan/gis";
import { copyObject, deleteObject, getObjectRange, getObjectSize } from "../storage/s3";

export const maxTileRangeBytes = 4 * 1024 * 1024;
export function storageStatus(error: unknown) {
  if (error instanceof Error && "$metadata" in error) return (error.$metadata as { httpStatusCode?: number }).httpStatusCode;
}

export function sourceStagingPrefix(code: GisDatasetCode, userId: string) {
  return `gis-staging/${code}/${encodeURIComponent(userId)}/`;
}

export function sourceExtension(filename: string) {
  const dot = filename.lastIndexOf(".");
  return dot === -1 ? "" : filename.slice(dot + 1).toLowerCase();
}

function assertStagingKey(code: GisDatasetCode, userId: string, sourceKey: string, extension: string) {
  const prefix = sourceStagingPrefix(code, userId);
  const suffix = `.${extension}`;
  if (
    !sourceKey.startsWith(prefix) ||
    !sourceKey.endsWith(suffix) ||
    !z.uuidv4().safeParse(sourceKey.slice(prefix.length, -suffix.length)).success
  ) {
    throw validationError("Kunci unggahan tidak sesuai.");
  }
}

async function copyVerifiedStagingObject(
  code: GisDatasetCode,
  userId: string,
  sourceKey: string,
  extension: string,
  destinationKey: string,
) {
  assertStagingKey(code, userId, sourceKey, extension);
  let size: number | undefined;
  try {
    size = await getObjectSize(sourceKey);
  } catch (error) {
    if (storageStatus(error) === 404) {
      throw validationError("Berkas unggahan tidak ditemukan.");
    }
    throw error;
  }
  if (size === undefined || size <= 0 || size > gisMaxUploadBytes) {
    throw validationError("Berkas sumber kosong atau melebihi 25 MiB.");
  }
  try {
    await copyObject(sourceKey, destinationKey);
  } catch (error) {
    if (storageStatus(error) === 404) {
      throw validationError("Berkas unggahan tidak ditemukan.");
    }
    throw error;
  }
}

export async function prepareVectorSource(code: GisDatasetCode, userId: string, sourceKey: string, filename: string) {
  const extension = sourceExtension(filename);
  if (!["geojson", "json", "gpkg", "zip"].includes(extension)) {
    throw validationError("Format berkas sumber vektor tidak didukung.");
  }
  const key = `gis/${code}/source/${randomUUID()}.${extension}`;
  await copyVerifiedStagingObject(code, userId, sourceKey, extension, key);
  return { sourceKey: key, stagingKey: sourceKey };
}

function decompress(bytes: ArrayBuffer, compression: Compression): Promise<ArrayBuffer> {
  if (compression === Compression.None) return Promise.resolve(bytes);
  if (compression !== Compression.Gzip) throw new Error("Unsupported compression.");
  const data = gunzipSync(new Uint8Array(bytes), { maxOutputLength: maxTileRangeBytes });
  return Promise.resolve(new Uint8Array(data).buffer);
}

async function tileMetadata(key: string, code: GisTileCode) {
  const first = await getObjectRange(key, 0, 16383);
  if (!Buffer.from(first.bytes.subarray(0, 7)).equals(Buffer.from("PMTiles"))) throw new Error("Invalid PMTiles signature.");
  const buffer = new Uint8Array(first.bytes).buffer;
  const h = bytesToHeader(buffer);
  const sections = [
    [h.rootDirectoryOffset, h.rootDirectoryLength],
    [h.jsonMetadataOffset, h.jsonMetadataLength],
    [h.leafDirectoryOffset, h.leafDirectoryLength ?? 0],
    [h.tileDataOffset, h.tileDataLength ?? 0],
  ];
  if (h.specVersion !== 3 || h.tileType !== TileType.Png || h.tileCompression !== Compression.None ||
    h.numAddressedTiles < 1 || h.rootDirectoryLength < 1 || (h.tileDataLength ?? 0) < 1 ||
    h.rootDirectoryOffset + h.rootDirectoryLength > first.bytes.length ||
    h.minZoom > h.maxZoom || h.maxZoom > 26 ||
    h.minLon < -180 || h.maxLon > 180 || h.minLon >= h.maxLon ||
    h.minLat < -90 || h.maxLat > 90 || h.minLat >= h.maxLat ||
    sections.some(([offset, length]) => length > 0 && (offset < 127 || offset + length > first.size))) {
    throw new Error("Invalid raster PMTiles header.");
  }
  const source = {
    getKey: () => key,
    getBytes: async (offset: number, length: number) => {
      if (offset === 0 && length === 16384) return { data: buffer };
      if (offset < 127 || length < 1 || length > maxTileRangeBytes || offset + length > first.size) {
        throw new Error("Invalid PMTiles byte range.");
      }
      if (offset + length <= buffer.byteLength) return { data: buffer.slice(offset, offset + length) };
      const { bytes } = await getObjectRange(key, offset, offset + length - 1);
      return { data: new Uint8Array(bytes).buffer };
    },
  };
  const cache = new SharedPromiseCache(100, true, decompress);
  const archive = new PMTiles(source, cache, decompress);
  const header = await archive.getHeader();
  const root = await cache.getDirectory(source, header.rootDirectoryOffset, header.rootDirectoryLength, header);
  const entry = root[0];
  if (!entry) throw new Error("Empty PMTiles directory.");
  const tile = await archive.getZxy(...tileIdToZxy(entry.tileId));
  const png = tile && Buffer.from(tile.data);
  if (!png || png.length < 45 || !png.subarray(0, 16).equals(Buffer.from("89504e470d0a1a0a0000000d49484452", "hex")) ||
    !png.readUInt32BE(16) || !png.readUInt32BE(20) || png.toString("latin1", png.length - 8, png.length - 4) !== "IEND") {
    throw new Error("Invalid PNG tile.");
  }
  const metadata = gisTileMetadataSchema.parse(await archive.getMetadata());
  if (metadata.dataset_code !== code) throw new Error("Kode dataset dalam arsip tidak sesuai.");
  return metadata;
}

export async function prepareTileArchive(code: GisTileCode, userId: string, sourceKey: string) {
  const key = `gis/${code}/${randomUUID()}.pmtiles`;
  await copyVerifiedStagingObject(code, userId, sourceKey, "pmtiles", key);
  try {
    const metadata = await tileMetadata(key, code);
    return { key, sourceKey: key, featureCount: metadata.source_features, stagingKey: sourceKey };
  } catch (error) {
    await deleteObject(key);
    const status = storageStatus(error);
    if (status !== undefined && status !== 416) throw error;
    throw validationError("Arsip PMTiles, kode dataset, ubin PNG, atau metadata KELAS tidak valid.");
  }
}
