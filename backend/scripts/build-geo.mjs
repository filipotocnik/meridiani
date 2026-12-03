// Iz obrisov držav Natural Earth (datasets/geo-countries) pripravi datoteke za backend in frontend.
// Zaženi z: npm run geo:build
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import mapshaper from "mapshaper";

// Vir je pripet na commit, da skript ob vsakem zagonu da enak rezultat
const SOURCE_COMMIT = "72f7d8069cbeef76757b3a49a1c38f8a7b5b5fd0";
const SOURCE_URL = `https://raw.githubusercontent.com/datasets/geo-countries/${SOURCE_COMMIT}/data/countries.geojson`;
const SOURCE_SHA256 = "392a03db8aa3ba82c105852655620129b11182b95dfc34ef046827ea7d0e5b8c";

const backendDir = new URL("../", import.meta.url);
const cachedSource = new URL(".geo-cache/countries.geojson", backendDir);

// Regije države, imena so enaka kot v enumu question_region. Država brez regije se nikoli ne obarva.
const regions = JSON.parse(readFileSync(new URL("regions.json", import.meta.url), "utf8"));
const REGION_IDS = ["europe", "asia", "africa", "north_america", "south_america", "oceania"];

const outputs = [
  // Za točkovanje v countryShapes.ts: vse točke vira
  { path: new URL("src/data/world.geo.json", backendDir), simplify: null },
  // Za prikaz na zemljevidu: vrne ga /api/geojson, frontend ima kopijo za rezervni prikaz in mock način
  { path: new URL("src/data/world.display.geo.json", backendDir), simplify: "20%" },
  { path: new URL("../frontend/ui/api/world.geo.json", backendDir), simplify: "20%" },
];

const sha256 = (text) => createHash("sha256").update(text).digest("hex");

const loadSource = async () => {
  if (!existsSync(cachedSource)) {
    console.log(`Prenašam ${SOURCE_URL}`);
    const response = await fetch(SOURCE_URL);
    if (!response.ok) {
      throw new Error(`Prenos ni uspel: ${response.status} ${response.statusText}`);
    }
    mkdirSync(new URL("./", cachedSource), { recursive: true });
    writeFileSync(cachedSource, await response.text());
  }
  const text = readFileSync(cachedSource, "utf8");
  if (sha256(text) !== SOURCE_SHA256) {
    throw new Error(`Vir v ${cachedSource.pathname} ni pričakovana datoteka; izbriši ga in poženi znova`);
  }
  return text;
};

const checkRegions = (names) => {
  const missing = names.filter((name) => !(name in regions));
  const unknown = Object.keys(regions).filter((name) => !names.includes(name));
  const invalid = Object.entries(regions).filter(([, ids]) => ids.some((id) => !REGION_IDS.includes(id)));
  const problems = [
    missing.length && `brez vnosa v regions.json: ${missing.join(", ")}`,
    unknown.length && `v regions.json, a ne v viru: ${unknown.join(", ")}`,
    invalid.length && `neznana regija pri: ${invalid.map(([name]) => name).join(", ")}`,
  ].filter(Boolean);
  if (problems.length) {
    throw new Error(problems.join("\n"));
  }
};

const source = await loadSource();
checkRegions(JSON.parse(source).features.map(({ properties }) => properties.name));

for (const { path, simplify } of outputs) {
  const commands = [
    "-i source.json",
    simplify ? `-simplify ${simplify} keep-shapes` : "",
    // Koordinate na 0,0001° (približno 11 m), kar je pod natančnostjo vira
    "-o out.json format=geojson precision=0.0001",
  ].join(" ");
  const result = await mapshaper.applyCommands(commands, { "source.json": source });
  const geoData = JSON.parse(result["out.json"].toString());

  // Ključ države v aplikaciji je properties.country
  for (const feature of geoData.features) {
    const { name, ...codes } = feature.properties;
    feature.properties = { country: name, ...codes, regions: regions[name] };
  }

  const output = JSON.stringify(geoData);
  writeFileSync(path, output);

  const kb = (bytes) => `${Math.round(bytes / 1024)} kB`;
  console.log(
    `${path.pathname}: ${geoData.features.length} držav, ${kb(output.length)}, gzip ${kb(gzipSync(output).length)}`,
  );
}
