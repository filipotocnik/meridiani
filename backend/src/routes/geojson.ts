import { readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { Router } from "express";

// Poenostavljeni obrisi vseh držav za prikaz; ustvari jih npm run geo:build.
// Datoteka se med delovanjem ne spreminja, zato jo stisnemo samo enkrat ob zagonu.
const geoJson = readFileSync(new URL("../data/world.display.geo.json", import.meta.url));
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
