import { readFile } from "node:fs/promises";
import { gunzipSync } from "node:zlib";
import { sql } from "drizzle-orm";
import type { db } from "./index.js";
import { placeholderPoints } from "./placeholderPoints.js";
import { features } from "./schema.js";

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];
const layers = {
  country: "countries.geojson", capital: "capitals.geojson", river: "rivers.geojson",
  lake: "lakes.geojson", sea: "seas.geojson.gz",
};
// Stopinje v EPSG:4326; polna geometrija ostane za točkovanje.
const displayTolerance = 0.02;

export async function importFeatures(tx: Transaction) {
  const keys = new Set<string>();
  await tx.execute(sql`LOCK TABLE features IN SHARE ROW EXCLUSIVE MODE`);
  for (const [kind, file] of Object.entries(layers)) {
    const url = new URL(`../data/features/${file}`, import.meta.url);
    const input = await readFile(url);
    const data = JSON.parse((file.endsWith(".gz") ? gunzipSync(input) : input).toString("utf8"));
    if (data.type !== "FeatureCollection" || !Array.isArray(data.features) || !data.features.length) {
      throw new Error(`Manjkajo objekti v ${file}`);
    }
    for (const feature of data.features) keys.add(feature.properties.naturalKey);
    // Najprej popravimo neveljavne izvorne poligone in odvržemo morebitne ostanke brez površine.
    // Isti naturalKey poveže vse odseke reke, dele jezera ali obrise države.
    await tx.execute(sql`
      WITH parts AS (
        SELECT (item->'properties')::jsonb AS properties,
               ST_GeomFromGeoJSON(item->'geometry') AS geom, part
        FROM json_array_elements(${JSON.stringify(data.features)}::json) WITH ORDINALITY AS f(item, part)
      ), merged AS MATERIALIZED (${kind === "sea" ? sql`
        -- Morske oblike so že sestavljene in preverjene v build-seas.py.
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
        SELECT *, ${kind === "sea" ? sql`
          -- Pri morjih ni treba prikazati vseh otočkov. Ozki prelivi potrebujejo natančnejši obris.
          ST_Simplify(geom, LEAST(${displayTolerance}, GREATEST(ST_XMax(geom)-ST_XMin(geom), ST_YMax(geom)-ST_YMin(geom)) / 1000))
        ` : sql`ST_SimplifyPreserveTopology(geom, ${displayTolerance})`} AS display FROM merged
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

  for (const kind of Object.keys(placeholderPoints) as (keyof typeof placeholderPoints)[]) {
    const rows = Object.entries(placeholderPoints[kind]).map(([name, [lng, lat]]) => {
      const naturalKey = `${kind}:${name}`;
      if (keys.has(naturalKey)) throw new Error(`Odstrani nadomestno točko za ${naturalKey}: geometrija že obstaja`);
      keys.add(naturalKey);
      const point = sql`ST_SetSRID(ST_MakePoint(${lng}, ${lat}), 4326)`;
      return { kind, name, naturalKey, geom: point, geomDisplay: point, properties: {}, source: "placeholder" };
    });
    await tx.insert(features).values(rows).onConflictDoUpdate({
      target: features.naturalKey,
      set: { geom: sql`excluded.geom`, geomDisplay: sql`excluded.geom_display`, properties: {}, source: "placeholder" },
    });
  }
  return keys;
}
