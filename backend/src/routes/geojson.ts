import { gzipSync } from "node:zlib";
import { eq, sql } from "drizzle-orm";
import { Router } from "express";
import { db } from "../db/index.js";
import { features } from "../db/schema.js";

// Seed se izvede pred zagonom API-ja. Prikazne obrise preberemo in stisnemo samo enkrat.
const countries = await db.select({
  name: features.name,
  properties: features.properties,
  geometry: sql`ST_AsGeoJSON(${features.geomDisplay})::json`,
}).from(features).where(eq(features.kind, "country")).orderBy(features.naturalKey);
const geoJson = Buffer.from(JSON.stringify({
  type: "FeatureCollection",
  features: countries.map(({ name, properties, geometry }) => ({
    type: "Feature", properties: { ...properties, country: name }, geometry,
  })),
}));
const geoJsonGzip = gzipSync(geoJson);

export const geojsonRouter = Router();

geojsonRouter.get("/", (req, res) => {
  // ETag, ki ga Express doda sam, brskalniku omogoči, da po preteku predpomnilnika dobi odgovor 304
  res.set({
    "Content-Type": "application/geo+json",
    "Cache-Control": "public, max-age=86400",
    Vary: "Accept-Encoding",
  });

  if (req.acceptsEncodings("gzip")) {
    res.set("Content-Encoding", "gzip").send(geoJsonGzip);
    return;
  }
  res.send(geoJson);
});
