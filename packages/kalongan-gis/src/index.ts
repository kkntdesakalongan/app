import { z } from "zod/v4";
import palette from "./gis-land-use-palette.json" with { type: "json" };

export const landUseLegend = palette;
export const vulnerabilityClasses = ["RENDAH", "SEDANG", "TINGGI"] as const;
export const vulnerabilityDatasets = [
  { code: "kerentanan-fisik", name: "Kerentanan Fisik", shapefile: "KERENTANAN_FISIK", classField: "KELAS" },
  { code: "fasilitas-umum", name: "Fasilitas Umum", shapefile: "FASUM", classField: "KELAS", nameField: "NAMA" },
  { code: "rumah", name: "Rumah", shapefile: "RUMAH", classField: "KELAS" },
  { code: "kerentanan-lingkungan", name: "Kerentanan Lingkungan", shapefile: "RENTAN_LINGKUNGAN", classField: "KELAS" },
  { code: "kerentanan-sosial", name: "Kerentanan Sosial", shapefile: "KERENTANAN_SOSIAL", classField: "KELAS" },
  { code: "kerentanan-ekonomi", name: "Kerentanan Ekonomi", shapefile: "KERENTANAN_EKONOMI", classField: "KELAS" },
  { code: "kelas-hutan", name: "Kelas Hutan", shapefile: "HUTAN_KELAS", classField: "SKOR" },
  { code: "kelas-semak", name: "Kelas Semak", shapefile: "SEMAK_KELAS", classField: "SKOR" },
] as const;
export const evacuationSupportingDatasets = [
  { code: "rambu-jalur-evakuasi", name: "Rambu Evakuasi", table: "rambu_jalur evakuasi", geometry: "point", nameField: "arah rambu" },
  { code: "rambu-peringatan", name: "Rambu Peringatan", table: "rambu_peringatan", geometry: "point", nameField: "keterangan" },
  { code: "titik-longsor", name: "Titik Longsor", table: "tiitk longsor", geometry: "point", nameField: "keterangan" },
  { code: "jaringan-jalan", name: "Jalan", table: "jalan_net_v3", geometry: "line", nameField: "Kelas_Jln" },
  { code: "fasilitas-kesehatan", name: "Kesehatan", table: "FU_Kesehatan", geometry: "point", nameField: "Keterangan" },
  { code: "fasilitas-pendidikan", name: "Pendidikan", table: "FU_Pendidikan", geometry: "point", nameField: "Nama" },
  { code: "masjid", name: "Masjid", table: "masjid", geometry: "point" },
  { code: "batas-administrasi", name: "Batas Administrasi", table: "batas administrasi_ar", geometry: "polygon", nameField: "WADMKD" },
] as const;

export const progeoDatasets = [
  { code: "dusun-demografi", name: "Demografi Dusun", geometry: "polygon" },
  { code: "dusun-komoditas", name: "Komoditas Buah Dusun", geometry: "polygon" },
  { code: "dusun-pertanian", name: "Komoditas Pertanian & Perkebunan", geometry: "polygon" },
  { code: "posyandu", name: "Posyandu", geometry: "point" },
  { code: "puskesmas", name: "Puskesmas", geometry: "point" },
  { code: "umkm", name: "UMKM", geometry: "point" },
] as const;
export type ProgeoCode = (typeof progeoDatasets)[number]["code"];
export function isProgeoDataset(code: string): code is ProgeoCode {
  return progeoDatasets.some((dataset) => dataset.code === code);
}

const progeoText = z.string().trim().min(1).refine(
  (value) => !/[<>]|\/\/|\b(?:blob|data|javascript):/iu.test(value),
  "Gunakan teks biasa tanpa HTML atau URL.",
);
const dusunProperties = z.object({ Id: progeoText, "NAMA DUSUN": progeoText });
const facilityProperties = z.object({ Nama: progeoText, Northing: z.number(), Easting: z.number() });
export const progeoProperties = {
  "dusun-demografi": dusunProperties.extend({
    KK: z.number(),
    RW: progeoText,
    PENDUDUK: z.number(),
    KEPADATAN: z.number(),
    "PEN MISKIN": z.number(),
    BALITA: z.number(),
    LANSIA: z.number(),
    DISABILITA: z.number(),
    "IBU HAMIL": z.number(),
    "PEN LAKI": z.number(),
    "PEN WANITA": z.number(),
  }),
  "dusun-komoditas": dusunProperties.extend({ BUAH: progeoText }),
  "dusun-pertanian": dusunProperties.extend({
    PADI: progeoText,
    JAGUNG: progeoText,
    SINGKONG: progeoText,
    KELAPA: progeoText,
    KOPI: progeoText,
    KAPUK: progeoText,
    KAKAO: progeoText,
  }),
  posyandu: facilityProperties.extend({ NO: z.int(), Dusun: progeoText }),
  puskesmas: facilityProperties.extend({ NO: z.boolean() }),
  umkm: z.object({
    "Nama UMKM": progeoText.nullable(),
    "Jam Operasional": progeoText.nullable(),
    "Kategori UMKM": progeoText.nullable(),
    "Sudah ada di Google Maps?": progeoText.nullable(),
    Kontak: progeoText.nullable(),
    "Tingkat Aksesibilitas": progeoText.nullable(),
  }),
} satisfies Record<ProgeoCode, z.ZodObject>;

const intersectionDataset = { code: "intersection", name: "Interseksi" } as const;

const tileDatasets = [
  intersectionDataset,
  { code: "bahaya-longsor", name: "Bahaya Longsor" },
  { code: "risiko-longsor", name: "Risiko Longsor" },
] as const;

export type GisTileCode = (typeof tileDatasets)[number]["code"];
export function isGisTileDataset(code: string): code is GisTileCode {
  return tileDatasets.some((dataset) => dataset.code === code);
}

export const hazardLegend = [
  { label: "Rendah", color: "#16a34a" },
  { label: "Sedang", color: "#eab308" },
  { label: "Tinggi", color: "#dc2626" },
  { label: "Tidak tersedia", color: "#64748b" },
];
const sourceFeatures = z.int().positive().max(2147483647);
const intersectionMetadata = z.object({
  dataset_code: z.literal(intersectionDataset.code),
  source_field: z.literal("KELAS"),
  source_features: sourceFeatures,
  legend: z.array(z.object({
    label: z.string().trim().min(1),
    color: z.string().regex(/^#[0-9a-f]{6}$/i),
  })).min(1).refine((entries) => {
    const colors = new Map(landUseLegend.map(({ label, color }) => [label, color]));
    return new Set(entries.map(({ label }) => label)).size === entries.length &&
      entries.every(({ label, color }) => color.toLowerCase() === (colors.get(label) ?? colors.get("Tidak tersedia")));
  }, "Legenda KELAS harus menggunakan warna penggunaan lahan dan label yang unik."),
});

const classifiedMetadata = z.object({
  source_features: sourceFeatures,
  legend: z.array(z.object({ label: z.string(), color: z.string() })).length(hazardLegend.length).refine(
    (entries) => entries.every(({ label, color }, index) =>
      label === hazardLegend[index]?.label && color.toLowerCase() === hazardLegend[index]?.color),
    "Legenda harus sesuai dengan kelas rendah, sedang, tinggi, dan tidak tersedia.",
  ),
});
export const gisTileMetadataSchema = z.discriminatedUnion("dataset_code", [
  intersectionMetadata,
  classifiedMetadata.extend({ dataset_code: z.literal("bahaya-longsor"), source_field: z.literal("KELAS_BAHAYA") }),
  classifiedMetadata.extend({ dataset_code: z.literal("risiko-longsor"), source_field: z.literal("KELAS_RISK") }),
]);

export const gisDatasets = [
  { code: "bahaya", name: "Bahaya (arsip)", layers: ["bahaya"] },
  { code: "kapasitas", name: "Kapasitas Dusun", layers: ["kapasitas"] },
  { code: "keterpaparan", name: "Keterpaparan", layers: ["penggunaan-lahan", "estimasi-penduduk", "pertanian", "perkebunan"] },
  { code: "area-longsor", name: "Area Longsor", layers: ["area-longsor"] },
  { code: "area-terdampak", name: "Area Terdampak", layers: ["area-terdampak"] },
  { code: "persil-tanah", name: "Persil Tanah", layers: ["persil-tanah"] },
  { code: "jalur-evakuasi", name: "Jalur Evakuasi", layers: ["rute-longsor-tes", "rute-tes-tea", "titik-evakuasi-sementara", "titik-evakuasi-akhir"] },
  ...[...vulnerabilityDatasets, ...evacuationSupportingDatasets, ...tileDatasets, ...progeoDatasets].map(({ code, name }) => ({
    code,
    name,
    layers: code === "dusun-demografi" ? (["dusun-demografi", "batas-dusun"] as const) : ([code] as const),
  })),
] as const;
export const evacuationKinds = ["longsor-tes", "tes-tea", "tes", "tea"] as const;
const evacuationProperties = z.object({
  kind: z.enum(evacuationKinds),
  name: z.string().trim().min(1).nullable(),
});
const namedProperties = z.object({ name: z.string().trim().min(1).nullable() });
export const capacityProperties = namedProperties.extend({
  capacityClass: z.enum(vulnerabilityClasses).nullable(),
  capacityScore: z.number().min(1).max(3).nullable(),
});
const vulnerabilityProperties = namedProperties.extend({
  vulnerabilityClass: z.enum(vulnerabilityClasses).nullable(),
});
const geometryTypes = {
  point: ["Point"],
  line: ["LineString", "MultiLineString"],
  polygon: ["Polygon", "MultiPolygon"],
} satisfies Record<string, string[]>;
export type GisDatasetCode = (typeof gisDatasets)[number]["code"];
export const gisDatasetCodes = gisDatasets.map((dataset) => dataset.code);

export const gisCodeSchema = z.enum(gisDatasetCodes);
const position = z.tuple([
  z.number().finite().min(-180).max(180),
  z.number().finite().min(-90).max(90),
]);
const ring = z
  .array(position)
  .min(4)
  .refine(
    (points) =>
      points[0][0] === points[points.length - 1][0] &&
      points[0][1] === points[points.length - 1][1],
    "Polygon rings must be closed.",
  );
const polygon = z.array(ring).min(1);
const line = z.array(position).min(2);
export const gisGeometrySchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("Polygon"), coordinates: polygon }),
  z.object({ type: z.literal("MultiPolygon"), coordinates: z.array(polygon).min(1) }),
  z.object({ type: z.literal("Point"), coordinates: position }),
  z.object({ type: z.literal("LineString"), coordinates: line }),
  z.object({ type: z.literal("MultiLineString"), coordinates: z.array(line).min(1) }),
]);
export const gisFeatureCollectionSchema = z.object({
  type: z.literal("FeatureCollection"),
  features: z
    .array(
      z.object({
        type: z.literal("Feature"),
        id: z.union([z.string(), z.number()]).optional(),
        geometry: gisGeometrySchema,
        properties: z.record(
          z.string(),
          z.union([z.string(), z.number().finite(), z.boolean(), z.null()]),
        ),
      }),
    )
    .min(1)
    .max(100000),
});
export type GisDatasetKind = "vector" | "tiles";
export const gisVectorExtensions = [".geojson", ".json", ".gpkg", ".zip"] as const;
export const gisTileExtensions = [".pmtiles"] as const;

export interface GisColumnMappingField {
  key: string;
  label: string;
  required: boolean;
  defaults: readonly string[];
}

export const evacuationDefaultTables = {
  "longsor-tes": "rute_titik longsor ke tes",
  "tes-tea": "rute_tes ke_tea",
  tes: "titik_evakuasi_sementara",
  tea: "master poin TEA",
} as const;

export const evacuationLayerLabels = {
  "longsor-tes": "Lapisan rute longsor ke TES",
  "tes-tea": "Lapisan rute TES ke TEA",
  tes: "Lapisan titik TES",
  tea: "Lapisan titik TEA",
} as const;

const progeoColumnMappings: Record<ProgeoCode, readonly GisColumnMappingField[]> = {
  "dusun-demografi": [
    { key: "Id", label: "ID Dusun", required: true, defaults: ["Id"] },
    { key: "NAMA DUSUN", label: "Nama dusun", required: true, defaults: ["NAMA DUSUN"] },
    { key: "RW", label: "RW", required: true, defaults: ["RW"] },
    { key: "KK", label: "Jumlah KK", required: true, defaults: ["KK"] },
    { key: "PENDUDUK", label: "Jumlah penduduk", required: true, defaults: ["PENDUDUK"] },
    { key: "KEPADATAN", label: "Kepadatan penduduk", required: true, defaults: ["KEPADATAN"] },
    { key: "PEN MISKIN", label: "Penduduk miskin", required: true, defaults: ["PEN MISKIN"] },
    { key: "BALITA", label: "Balita", required: true, defaults: ["BALITA"] },
    { key: "LANSIA", label: "Lansia", required: true, defaults: ["LANSIA"] },
    { key: "DISABILITA", label: "Disabilitas", required: true, defaults: ["DISABILITA"] },
    { key: "IBU HAMIL", label: "Ibu hamil", required: true, defaults: ["IBU HAMIL"] },
    { key: "PEN LAKI", label: "Penduduk laki-laki", required: true, defaults: ["PEN LAKI"] },
    { key: "PEN WANITA", label: "Penduduk perempuan", required: true, defaults: ["PEN WANITA"] },
  ],
  "dusun-komoditas": [
    { key: "Id", label: "ID Dusun", required: true, defaults: ["Id"] },
    { key: "NAMA DUSUN", label: "Nama dusun", required: true, defaults: ["NAMA DUSUN"] },
    { key: "BUAH", label: "Komoditas buah", required: true, defaults: ["BUAH"] },
  ],
  "dusun-pertanian": [
    { key: "Id", label: "ID Dusun", required: true, defaults: ["Id"] },
    { key: "NAMA DUSUN", label: "Nama dusun", required: true, defaults: ["NAMA DUSUN"] },
    { key: "PADI", label: "Padi", required: true, defaults: ["PADI"] },
    { key: "JAGUNG", label: "Jagung", required: true, defaults: ["JAGUNG"] },
    { key: "SINGKONG", label: "Singkong", required: true, defaults: ["SINGKONG"] },
    { key: "KELAPA", label: "Kelapa", required: true, defaults: ["KELAPA"] },
    { key: "KOPI", label: "Kopi", required: true, defaults: ["KOPI"] },
    { key: "KAPUK", label: "Kapuk", required: true, defaults: ["KAPUK"] },
    { key: "KAKAO", label: "Kakao", required: true, defaults: ["KAKAO"] },
  ],
  posyandu: [
    { key: "NO", label: "Nomor", required: true, defaults: ["NO"] },
    { key: "Nama", label: "Nama posyandu", required: true, defaults: ["Nama"] },
    { key: "Dusun", label: "Dusun", required: true, defaults: ["Dusun"] },
    { key: "Northing", label: "Northing", required: true, defaults: ["Northing"] },
    { key: "Easting", label: "Easting", required: true, defaults: ["Easting"] },
  ],
  puskesmas: [
    { key: "NO", label: "Status / nomor", required: true, defaults: ["NO"] },
    { key: "Nama", label: "Nama puskesmas", required: true, defaults: ["Nama"] },
    { key: "Northing", label: "Northing", required: true, defaults: ["Northing"] },
    { key: "Easting", label: "Easting", required: true, defaults: ["Easting"] },
  ],
  umkm: [
    { key: "Nama UMKM", label: "Nama UMKM", required: true, defaults: ["Nama UMKM"] },
    { key: "Jam Operasional", label: "Jam operasional", required: false, defaults: ["Jam Operasional"] },
    { key: "Kategori UMKM", label: "Kategori UMKM", required: false, defaults: ["Kategori UMKM"] },
    { key: "Sudah ada di Google Maps?", label: "Sudah ada di Google Maps?", required: false, defaults: ["Sudah ada di Google Maps?"] },
    { key: "Kontak", label: "Kontak", required: false, defaults: ["Kontak"] },
    { key: "Tingkat Aksesibilitas", label: "Tingkat aksesibilitas", required: false, defaults: ["Tingkat Aksesibilitas"] },
  ],
};

export function gisDatasetKind(code: GisDatasetCode): GisDatasetKind {
  return isGisTileDataset(code) ? "tiles" : "vector";
}

export function gisAcceptedExtensions(code: GisDatasetCode): readonly string[] {
  return isGisTileDataset(code) ? gisTileExtensions : gisVectorExtensions;
}

export function gisDefaultLayerName(code: GisDatasetCode): string | undefined {
  const vulnerability = vulnerabilityDatasets.find((dataset) => dataset.code === code);
  if (vulnerability) return vulnerability.shapefile;
  const supporting = evacuationSupportingDatasets.find((dataset) => dataset.code === code);
  if (supporting) return supporting.table;
  return undefined;
}

export function gisColumnMappings(code: GisDatasetCode, multiLayerEvacuation = false): readonly GisColumnMappingField[] {
  if (isGisTileDataset(code)) return [];
  if (isProgeoDataset(code)) return progeoColumnMappings[code];
  const vulnerability = vulnerabilityDatasets.find((dataset) => dataset.code === code);
  if (vulnerability) {
    return [
      { key: "vulnerabilityClass", label: "Kelas kerentanan", required: true, defaults: [vulnerability.classField, "vulnerabilityClass", "KELAS", "SKOR"] },
      {
        key: "name",
        label: "Nama / keterangan",
        required: false,
        defaults: "nameField" in vulnerability ? [vulnerability.nameField, "name"] : ["name"],
      },
    ];
  }
  const supporting = evacuationSupportingDatasets.find((dataset) => dataset.code === code);
  if (supporting) {
    return [
      {
        key: "name",
        label: "Nama / keterangan",
        required: false,
        defaults: "nameField" in supporting ? [supporting.nameField, "name"] : ["name", "nama"],
      },
    ];
  }
  switch (code) {
    case "bahaya":
      return [{ key: "hazardClass", label: "Kelas bahaya", required: true, defaults: ["KELAS_3", "hazardClass", "KELAS"] }];
    case "kapasitas":
      return [
        { key: "name", label: "Nama dusun", required: false, defaults: ["NAMA DUSUN", "name"] },
        { key: "capacityClass", label: "Kelas kapasitas", required: true, defaults: ["KELAS_CAPA", "capacityClass"] },
        { key: "capacityScore", label: "Skor kapasitas", required: true, defaults: ["S_Capacity", "capacityScore"] },
      ];
    case "keterpaparan":
      return [
        { key: "landUse", label: "Penggunaan lahan", required: true, defaults: ["KELAS", "landUse"] },
        { key: "estimatedPopulation", label: "Estimasi penduduk", required: true, defaults: ["p", "estimatedPopulation"] },
      ];
    case "area-longsor":
      return [
        { key: "location", label: "Lokasi", required: true, defaults: ["lokasi", "location"] },
        { key: "areaM2", label: "Luas (m²)", required: true, defaults: ["luas_m2", "areaM2"] },
      ];
    case "area-terdampak":
    case "persil-tanah":
      return [
        { key: "parcelId", label: "NIB / ID persil", required: true, defaults: ["NIB", "parcelId"] },
        { key: "landUse", label: "Penggunaan lahan", required: true, defaults: ["PENGGUNAAN", "landUse"] },
      ];
    case "jalur-evakuasi":
      return multiLayerEvacuation
        ? [{ key: "name", label: "Nama", required: false, defaults: ["nama", "name"] }]
        : [
            { key: "kind", label: "Jenis rute / titik", required: true, defaults: ["kind"] },
            { key: "name", label: "Nama", required: false, defaults: ["nama", "name"] },
          ];
    default:
      return [];
  }
}

export const gisUpdateSchema = z.object({
  filename: z.string().trim().min(1).max(255),
  data: gisFeatureCollectionSchema,
});
export const gisSourceFilenameSchema = z.strictObject({
  filename: z.string().trim().min(1).max(255).regex(/^[^/\\]+\.(?:geojson|json|gpkg|zip|pmtiles)$/i, "Pilih berkas GIS yang didukung."),
});
export const gisVectorFilenameSchema = z.strictObject({
  filename: z.string().trim().min(1).max(255).regex(/^[^/\\]+\.(?:geojson|json|gpkg|zip)$/i, "Pilih berkas GeoJSON, GeoPackage, atau ZIP shapefile."),
});
export const gisTileFilenameSchema = z.strictObject({
  filename: z.string().trim().min(1).max(255).regex(/^[^/\\]+\.pmtiles$/i, "Pilih berkas .pmtiles."),
});
export const gisVectorUpdateSchema = gisVectorFilenameSchema.extend({
  sourceKey: z.string().min(1),
  data: gisFeatureCollectionSchema,
});
export const gisCompressedUpdateSchema = gisVectorFilenameSchema.extend({
  sourceKey: z.string().min(1),
  gzipBase64: z.string().min(1),
});
export const gisTileUpdateSchema = gisTileFilenameSchema.extend({
  sourceKey: z.string().min(1),
});
export const gisUploadSchema = z.union([gisVectorUpdateSchema, gisCompressedUpdateSchema, gisTileUpdateSchema]);
export const gisMaxUploadBytes = 25 * 1024 * 1024;
export type GisFeatureCollection = z.infer<typeof gisFeatureCollectionSchema>;

export function gisDatasetUpdateSchema(code: GisDatasetCode) {
  return gisUpdateSchema.pipe(gisDatasetProperties(code));
}

export function gisDatasetProperties(code: GisDatasetCode) {
  const vulnerability = vulnerabilityDatasets.find((entry) => entry.code === code);
  const supporting = evacuationSupportingDatasets.find((entry) => entry.code === code);
  const progeo = progeoDatasets.find((entry) => entry.code === code);
  const expectedTypes = geometryTypes[progeo?.geometry ?? supporting?.geometry ?? "polygon"];
  const propertySchema =
    code === "kapasitas"
      ? capacityProperties
      : progeo
      ? progeoProperties[progeo.code]
      : vulnerability
      ? vulnerabilityProperties
      : supporting
        ? namedProperties
        : code === "bahaya"
      ? z.object({ hazardClass: z.enum(["RENDAH", "SEDANG", "TINGGI"]) })
      : code === "keterpaparan"
        ? z
            .object({
              landUse: z.string().min(1),
              estimatedPopulation: z.number().finite().nonnegative().nullable(),
            })
            .refine(
              (value) => value.landUse !== "Pemukiman" || value.estimatedPopulation !== null,
              "Settlement population is required.",
            )
        : code === "area-longsor"
          ? z.object({
              location: z.string().nullable(),
              areaM2: z.number().finite().nonnegative().nullable(),
            })
          : z.object({
              parcelId: z.union([z.string(), z.number().finite()]).nullable(),
              landUse: z.string().nullable(),
            });
  return z.transform<z.output<typeof gisUpdateSchema>>((input, context) => {
    const evacuationKindsPresent = new Set<string>();
    input.data.features.forEach((feature, index) => {
      const properties = feature.properties;
      const type = feature.geometry.type;
      if (code === "jalur-evakuasi") {
        const parsed = evacuationProperties.safeParse(properties);
        const isPoint = parsed.success && (parsed.data.kind === "tes" || parsed.data.kind === "tea");
        const geometryMatches = isPoint ? type === "Point" : type === "LineString" || type === "MultiLineString";
        if (!parsed.success || !geometryMatches) {
          context.addIssue({
            code: "custom",
            path: ["data", "features", index],
            message: "Geometri atau jenis fitur evakuasi tidak sesuai.",
          });
          return;
        }
        feature.properties = parsed.data;
        evacuationKindsPresent.add(parsed.data.kind);
        return;
      }
      if (!expectedTypes.includes(type)) {
        context.addIssue({
          code: "custom",
          path: ["data", "features", index, "geometry"],
          message: "Tipe geometri tidak sesuai dengan dataset.",
        });
      }
      const parsed = propertySchema.safeParse(properties);
      if (!parsed.success)
        context.addIssue({
          code: "custom",
          path: ["data", "features", index, "properties"],
          message: "Dataset properties do not match the selected GIS dataset.",
        });
      else feature.properties = parsed.data;
    });
    if (code === "jalur-evakuasi" && evacuationKindsPresent.size !== evacuationKinds.length) {
      context.addIssue({
        code: "custom",
        path: ["data", "features"],
        message: "Data evakuasi harus memuat kedua tahap rute serta titik TES dan TEA.",
      });
    }
    return input;
  });
}
