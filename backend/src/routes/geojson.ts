import { gzipSync } from "node:zlib";
import { eq, sql } from "drizzle-orm";
import { Router } from "express";
import { db } from "../db/index.js";
import { features } from "../db/schema.js";

// Seed se izvede pred zagonom API-ja. Prikazne obrise preberemo in stisnemo samo enkrat.
async function loadOutlines(kind: "country" | "polar_area") {
  const capLatitude = 84;
  const band = sql`ST_MakeEnvelope(-180, ${-capLatitude}, 180, ${capLatitude}, 4326)`;
  const rows = await db.select({
    name: features.name,
    properties: features.properties,
    geometry: kind === "country" ? sql`ST_AsGeoJSON(${features.geomDisplay})::json` : sql`
      json_build_object('type', 'GeometryCollection', 'geometries', json_build_array(
        ST_AsGeoJSON(ST_CollectionExtract(ST_Intersection(${features.geomDisplay}, ${band}), 3))::json,
        ST_AsGeoJSON(ST_ForcePolygonCCW(ST_Segmentize(
          ST_CollectionExtract(ST_Difference(${features.geomDisplay}, ${band}), 3), 1
        )))::json
      ))`,
  }).from(features).where(eq(features.kind, kind)).orderBy(features.naturalKey);
  const json = Buffer.from(JSON.stringify({
    type: "FeatureCollection",
    features: rows.map(({ name, properties, geometry }) => ({
      type: "Feature",
      properties: kind === "country" ? { ...properties, country: name } : {
        mapName: name, fill: properties.fill, hemisphere: properties.hemisphere, capLatitude,
      },
      geometry,
    })),
  }));
  return { json, gzip: gzipSync(json) };
}

const countries = await loadOutlines("country");
const polarAreas = await loadOutlines("polar_area");

export const geojsonRouter = Router();

geojsonRouter.get("/", (req, res) => {
  const outlines = req.query.region === "polar_areas" ? polarAreas : countries;
  // ETag, ki ga Express doda sam, brskalniku omogoči, da po preteku predpomnilnika dobi odgovor 304
  res.set({
    "Content-Type": "application/geo+json",
    "Cache-Control": "public, max-age=86400",
    Vary: "Accept-Encoding",
  });

  if (req.acceptsEncodings("gzip")) {
    res.set("Content-Encoding", "gzip").send(outlines.gzip);
    return;
  }
  res.send(outlines.json);
});
