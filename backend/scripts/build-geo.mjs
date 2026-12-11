// Iz Natural Earth pripravi sloje za PostGIS.
// Zaženi z: npm run geo:build
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";

// Vir je pripet na commit, da skript ob vsakem zagonu da enak rezultat
const SOURCE_COMMIT = "72f7d8069cbeef76757b3a49a1c38f8a7b5b5fd0";
const SOURCE_URL = `https://raw.githubusercontent.com/datasets/geo-countries/${SOURCE_COMMIT}/data/countries.geojson`;
const SOURCE_SHA256 = "392a03db8aa3ba82c105852655620129b11182b95dfc34ef046827ea7d0e5b8c";

const backendDir = new URL("../", import.meta.url);
const featureDir = new URL("src/data/features/", backendDir);
const neCommit = "f1890d9f152c896d250a77557a5751a93d494776"; // Natural Earth v5.1.2
const neLayers = [
  ["capitals", "ne_10m_populated_places", "9b8e3de09048ef00dfc70357dbb9fa324493f214b5e0ae4daf1aa79a8d10116b"],
  ["rivers", "ne_10m_rivers_lake_centerlines", "bb854a900ecbd3b408df46d5e16e3e0f974ba55993f9d8b5c26e855273c0905a"],
  ["lakes", "ne_10m_lakes", "2d036f53dedec578001c5c30c2959ee7d4eebc1306900fa4367c49929ec8f2d9"],
];

// Regije države, imena so enaka kot v enumu question_region. Država brez regije se nikoli ne obarva.
const regions = JSON.parse(readFileSync(new URL("regions.json", import.meta.url), "utf8"));
const REGION_IDS = ["europe", "asia", "africa", "north_america", "south_america", "oceania"];

const sha256 = (text) => createHash("sha256").update(text).digest("hex");

const loadSource = async (filename, url, checksum) => {
  const cachedSource = new URL(`.geo-cache/${filename}`, backendDir);
  if (!existsSync(cachedSource)) {
    console.log(`Prenašam ${url}`);
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`Prenos ni uspel: ${response.status} ${response.statusText}`);
    }
    mkdirSync(new URL("./", cachedSource), { recursive: true });
    writeFileSync(cachedSource, await response.text());
  }
  const text = readFileSync(cachedSource, "utf8");
  if (sha256(text) !== checksum) {
    throw new Error(`Vir v ${cachedSource.pathname} ni pričakovana datoteka; izbriši ga in poženi znova`);
  }
  return text;
};

const loadNeLayer = async (layer, checksum) => {
  const filename = `${layer}.geojson`;
  const url = `https://raw.githubusercontent.com/nvkelso/natural-earth-vector/${neCommit}/geojson/${filename}`;
  return JSON.parse(await loadSource(filename, url, checksum));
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

const source = await loadSource("countries.geojson", SOURCE_URL, SOURCE_SHA256);
const countries = JSON.parse(source).features;
checkRegions(countries.map(({ properties }) => properties.name));

// Vsaka vrstica je en del iz vira, brez poenostavljanja; dele združi PostGIS pri uvozu.
mkdirSync(featureDir, { recursive: true });
const writeFeatures = (filename, features) => {
  const rows = features.map((f) => JSON.stringify(f)).join(",\n");
  writeFileSync(new URL(`${filename}.geojson`, featureDir), `{"type":"FeatureCollection","features":[\n${rows}\n]}\n`);
  console.log(`${filename}.geojson: ${features.length} zapisov`);
};
const feature = (geometry, properties) => ({ type: "Feature", properties, geometry });
const countryParts = JSON.parse(readFileSync(new URL("src/data/countryParts.json", backendDir), "utf8"));
const canonicalCountries = new Map(countries.map(({ properties }) => [properties.name, properties]));
for (const [name, parts] of Object.entries(countryParts)) {
  for (const part of parts) {
    if (!canonicalCountries.has(part)) throw new Error(`Manjka obris: ${part}`);
    canonicalCountries.set(part, canonicalCountries.get(name));
  }
}
const adminCountries = await loadNeLayer("ne_10m_admin_0_countries", "239eec57ac17f100a11e2536cffc56752c318b50ae765b0918ff7aab4ce8f255");
const countryColors = new Map(adminCountries.features.map(({ properties: { ADMIN, MAPCOLOR7 } }) => [ADMIN, MAPCOLOR7]));
writeFeatures("countries", countries.map(({ properties, geometry }) => {
  const { name, ...codes } = canonicalCountries.get(properties.name);
  const colorIndex = countryColors.get(name);
  if (!Number.isInteger(colorIndex) || colorIndex < 1 || colorIndex > 7) throw new Error(`Neveljaven MAPCOLOR7: ${name}`);
  return feature(geometry, { naturalKey: `country:${name}`, name, ...codes, regions: regions[name], colorIndex });
}));

// Dodatna glavna mesta
const additionalCapitalIds = new Set([
  1159121947, // Ramallah
  1159146001, // Gitega
  1159146343, // Lobamba
  1159149449, // Juba
  1159149593, // Sri Jayawardenepura Kotte
  1159149731, // Dodoma
  1159150345, // Porto-Novo
]);
const wikidataCapitals = [
  { name: "Ciudad de la Paz", adm0name: "Equatorial Guinea", wikidataId: "Q1140136", coordinates: [10.822222, 1.591667] },
  { name: "Ngerulmud", adm0name: "Palau", wikidataId: "Q515229", coordinates: [134.624167, 7.500556] },
  { name: "Yaren", adm0name: "Nauru", wikidataId: "Q31026", coordinates: [166.920867, -0.5477] },
];

// Različne vode z istim angleškim imenom ločimo z identifikatorjem vira.
// Pri ostalih imena povezujejo tudi odseke, ki imajo v NE različne rivernum (npr. Donava).
const riverHomonyms = new Set([
  "Baoulé", "Black", "Chico", "Churchill", "Colorado", "Fitzroy", "Fraser", "Grand", "Grande",
  "Han", "Mackenzie", "Min", "Morava", "Negro", "Oka", "Ou", "Quan", "Red", "Salado",
  "San Juan", "San Miguel", "Severn", "Verde", "Waiau", "Wairoa", "White",
]);
const lakeHomonyms = new Set(["Khantayskoye", "Mille Lacs", "Murray", "Ozero Yambuto", "Pyhäjärvi", "Trout"]);
// V tem viru se tudi islandska Þjórsá imenuje Drau. Loči jo od Drave po polju dissolve.
const riverNames = {
  "303Thjrs": "Þjórsá", "303Drau": "Drava",
  "165River": "Tagus", "165Lake Centerline": "Tagus", "255Lake Centerline": "Rhône",
  "65River": "Euphrates", "65Lake Centerline": "Euphrates", "69River": "Euphrates", "69Lake Centerline": "Euphrates",
  "120River": "Tigris", "95River": "Huang", "47River": "Brahmaputra",
};
// Odseki, ki so v viru del napačne reke ali tečejo čez jezero. Vrne pare [ime reke, črte].
const riverSplits = {
  "36River": ([paraguay, ...parana]) => [["Paraguay", [paraguay]], ["Paraná", parana]],
  "103River": ([columbia, ...snake]) => [["Columbia", [columbia]], ["Snake", snake]],
  // Uele se pri sotočju z Bomujem preimenuje v Ubangi.
  "83River": ([line]) => {
    const distance = ([lng, lat]) => Math.hypot(lng - 22.42, lat - 4.13);
    const junction = line.reduce((best, point, i) => distance(point) < distance(line[best]) ? i : best, 0);
    return [["Uele", [line.slice(0, junction + 1)]], ["Ubangi", [line.slice(junction)]]];
  },
  "275Lake Centerline": (lines) => [["Nelson", lines.slice(0, -1)]], // brez Winnipeškega jezera
  "34Lake Centerline": () => [], // Mackenzie čez Veliko suženjsko jezero
  "5Lake Centerline": (lines) => [["Victoria Nile", lines.slice(0, -1)]], // brez Viktorijinega jezera
};
// Beli Nil v igri sega do Viktorijinega jezera, Nil pa vključuje še Beli Nil in delto.
const upperNile = ["5River", "5Lake Centerline", "9River", "9Lake Centerline", "14River"];
const riverGroups = {
  "White Nile": upperNile,
  "Nile": [...upperNile, "16River", "17River", "19River", "20River"],
};
// Reke iz avstralskega sloja: ime v viru -> ime v ključu (Cooper je tudi reka v ZDA)
const australianRivers = {
  Murrumbidgee: "Murrumbidgee", Gascoyne: "Gascoyne", Flinders: "Flinders", Cooper: "Cooper Creek", Diamantina: "Diamantina",
};
const australianChecksum = "2ea77b867b1ff0440e996f5fab369af6a74fc2da6ebf4006654a96430c171ea7";
// Približki spodnjih tokov, ki jih v sloju rek ni
const riverOutlets = JSON.parse(readFileSync(new URL("river-outlets.json", import.meta.url), "utf8"));

// Jezera, ki v igri obsegajo več zapisov iz sloja jezer (NE ID).
const lakeGroups = {
  "Great Lakes": [1159112991, 1159113005, 1159113021, 1159106757, 1159106765], // Superior, Michigan, Huron, Erie, Ontario
  "Aral Sea": [1159126555, 1729982865], // South, North
  "Eyre": [1159126091, 1159126189], // North, South
};
// Jezera in lagune, ki so v Natural Earth v sloju morij.
const marineLakes = { "Caspian Sea": 1159115461, "Maracaibo": 1159119215, "Patos Lagoon": 1159119943 };
const marineChecksum = "53f865e8ffa966cdd402145c82c5cd14ee7ce974cd0eb9a3f59f03a4cfd2d66c";

for (const [kind, layer, checksum] of neLayers) {
  const data = await loadNeLayer(layer, checksum);
  const features = [];
  for (const { properties: p, geometry } of data.features) {
    if (kind === "capitals") {
      const isCapital = p.ADM0CAP === 1 && p.FEATURECLA === "Admin-0 capital";
      if (!isCapital && !additionalCapitalIds.has(p.NE_ID)) continue;
      const sourceName = p.NAME_EN || p.NAME;
      const name = p.NE_ID === 1159150965 ? "Astana" : sourceName;
      features.push(feature(geometry, {
        naturalKey: `capital:${sourceName}`, name, adm0name: p.ADM0NAME, scaleRank: p.SCALERANK,
      }));
      continue;
    }

    // Brez imena ni ključa za vprašanje; vir vsebuje tudi prazen odsek Loare.
    let name = p.name_en || p.name;
    // Ohridsko jezero v tem sloju nima imena, ima pa stalni NE ID.
    if (kind === "lakes" && p.ne_id === 1159116675) name = "Ohrid";
    if (!name || !geometry.coordinates.length) continue;
    let naturalKey;
    if (kind === "rivers") {
      const split = riverSplits[p.dissolve]?.(geometry.coordinates);
      const groups = Object.keys(riverGroups).filter((group) => riverGroups[group].includes(p.dissolve));
      if (split || groups.length) {
        const parts = split ?? [[name, geometry.coordinates]];
        for (const [river, coordinates] of parts) {
          for (const key of [river, ...groups]) {
            features.push(feature({ type: "MultiLineString", coordinates }, {
              naturalKey: `river:${key}`, name: key, scaleRank: p.scalerank,
            }));
          }
        }
        continue;
      }
      name = riverNames[p.dissolve] ?? (name === "Rhein" ? "Rhine" : name);
      naturalKey = riverHomonyms.has(name) ? `river:${name}:${p.rivernum}` : `river:${name}`;
      // V viru se črta Mure po sotočju nadaljuje po Dravi vse do Donave.
      if (p.dissolve === "208River" && name === "Mur") {
        const [line] = geometry.coordinates;
        const junction = line.findIndex(([lng, lat]) => lng === 16.87794 && lat === 46.314073);
        if (junction < 1) throw new Error("Manjka sotočje Mure in Drave");
        features.push(feature({ type: "LineString", coordinates: line.slice(junction) }, {
          naturalKey: "river:Drava", name: "Drava", scaleRank: p.scalerank,
        }));
        geometry.coordinates = [line.slice(0, junction + 1)];
      }
    } else {
      naturalKey = lakeHomonyms.has(name) ? `lake:${name}:${p.ne_id}` : `lake:${name}`;
    }
    features.push(feature(geometry, { naturalKey, name, scaleRank: p.scalerank }));
  }
  if (kind === "capitals") {
    for (const { name, adm0name, wikidataId, coordinates } of wikidataCapitals) {
      features.push(feature({ type: "Point", coordinates }, {
        naturalKey: `capital:${name}`, name, adm0name, source: "wikidata", wikidataId,
      }));
    }
  }
  if (kind === "rivers") {
    const australia = await loadNeLayer("ne_10m_rivers_australia", australianChecksum);
    for (const { properties: p, geometry } of australia.features) {
      const name = australianRivers[p.name];
      if (name) features.push(feature(geometry, { naturalKey: `river:${name}`, name, scaleRank: p.scalerank }));
    }
    for (const [name, coordinates] of Object.entries(riverOutlets)) {
      features.push(feature({ type: "LineString", coordinates }, { naturalKey: `river:${name}`, name, scaleRank: 10 }));
    }
  }
  if (kind === "lakes") {
    const addLake = (source, id, name) => {
      const found = source.features.find(({ properties: p }) => p.ne_id === id);
      if (!found) throw new Error(`Manjka jezero: ${name} (${id})`);
      features.push(feature(found.geometry, { naturalKey: `lake:${name}`, name, scaleRank: found.properties.scalerank }));
    };
    for (const [name, ids] of Object.entries(lakeGroups)) {
      for (const id of ids) addLake(data, id, name);
    }
    const marine = await loadNeLayer("ne_10m_geography_marine_polys", marineChecksum);
    for (const [name, id] of Object.entries(marineLakes)) addLake(marine, id, name);
  }
  writeFeatures(kind, features);
}
