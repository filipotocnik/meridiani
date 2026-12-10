import { readFile } from "node:fs/promises";
import { gunzipSync } from "node:zlib";
import { sql } from "drizzle-orm";
import type { db } from "./index.js";

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];
const layers = [
  ["country", "countries.geojson"], ["capital", "capitals.geojson"],
  ["river", "curriculum-rivers.geojson.gz"], ["river", "rivers.geojson"],
  ["lake", "curriculum-lakes.geojson.gz"], ["lake", "lakes.geojson"],
  ["sea", "seas.geojson.gz"], ["sea", "world-seas.geojson.gz"], ["landform", "landforms.geojson.gz"],
  ["polar_area", "polar-areas.geojson"],
] as const;
// Stopinje v EPSG:4326; polna geometrija ostane za točkovanje.
const displayTolerance = 0.02;

export async function importFeatures(tx: Transaction) {
  const keys = new Set<string>();
  await tx.execute(sql`LOCK TABLE features IN SHARE ROW EXCLUSIVE MODE`);
  for (const [kind, file] of layers) {
    const url = new URL(`../data/features/${file}`, import.meta.url);
    const input = await readFile(url);
    const compressed = file.endsWith(".gz");
    const prepared = compressed || kind === "polar_area";
    const data = JSON.parse((compressed ? gunzipSync(input) : input).toString("utf8"));
    if (data.type !== "FeatureCollection" || !Array.isArray(data.features) || !data.features.length) {
      throw new Error(`Manjkajo objekti v ${file}`);
    }
    const records = data.features.filter((feature: { properties: { naturalKey: string } }) =>
      !keys.has(feature.properties.naturalKey));
    for (const feature of records) keys.add(feature.properties.naturalKey);
    const tolerance = prepared
      ? sql`LEAST(${displayTolerance}, GREATEST(ST_XMax(geom)-ST_XMin(geom), ST_YMax(geom)-ST_YMin(geom)) / 1000)`
      : sql`${displayTolerance}`;
    await tx.execute(sql`
      WITH parts AS (
        SELECT (item->'properties')::jsonb AS properties,
               ST_GeomFromGeoJSON(item->'geometry') AS geom, part
        FROM json_array_elements(${JSON.stringify(records)}::json) WITH ORDINALITY AS f(item, part)
      ), merged AS MATERIALIZED (${prepared ? sql`
        SELECT properties->>'naturalKey' AS natural_key, properties AS props, geom FROM parts
      ` : sql`
        SELECT properties->>'naturalKey' AS natural_key,
               (array_agg(properties ORDER BY (properties->>'scaleRank')::integer, part))[1] AS props,
               ST_Union(CASE WHEN ST_Dimension(geom) = 2
                         THEN ST_CollectionExtract(ST_MakeValid(geom), 3)
                         ELSE geom END ORDER BY part) AS geom
        FROM parts
        GROUP BY properties->>'naturalKey'
      `}), simplified AS MATERIALIZED (
        SELECT *, ${kind === "polar_area" ? sql`geom`
        : kind === "sea" ? sql`ST_Simplify(geom, ${tolerance})`
        : sql`ST_SimplifyPreserveTopology(geom, ${tolerance})`} AS display FROM merged
      ), incoming AS MATERIALIZED (
        SELECT natural_key, props->>'name' AS name, props - 'name' - 'naturalKey' - 'source' AS properties,
               COALESCE(props->>'source', 'natural_earth') AS source, geom,
               -- Po poenostavitvi lahko droben otok pade v sosednji poligon (npr. Japonska).
               CASE WHEN ST_Dimension(display) = 2
                    THEN ST_CollectionExtract(ST_MakeValid(display, 'method=structure'), 3)
                    ELSE display END AS geom_display
        FROM simplified
        ORDER BY natural_key
      )
      MERGE INTO features f USING incoming i ON f.natural_key = i.natural_key
      WHEN MATCHED AND (f.name, f.properties, f.geom, f.geom_display, f.source)
        IS DISTINCT FROM (i.name, i.properties, i.geom, i.geom_display, i.source)
        THEN UPDATE SET name = i.name, properties = i.properties, geom = i.geom,
                        geom_display = i.geom_display, source = i.source
      WHEN NOT MATCHED BY TARGET THEN
        INSERT (natural_key, kind, name, properties, geom, geom_display, source)
        VALUES (i.natural_key, ${kind}, i.name, i.properties, i.geom, i.geom_display, i.source)
    `);
  }

  return keys;
}
