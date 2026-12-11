"""Pripravi world-seas.geojson.gz: morja zunaj Evrope (Shapely 2.1.2)."""
import gzip
import hashlib
import json
from pathlib import Path
from urllib.request import urlopen

from shapely import clip_by_rect, get_parts, make_valid, set_precision, union_all
from shapely.geometry import Polygon, mapping, shape

BACKEND = Path(__file__).resolve().parents[1]
CACHE = BACKEND / ".geo-cache"
NE = "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/f1890d9f152c896d250a77557a5751a93d494776/geojson/"
MARINE_SHA256 = "53f865e8ffa966cdd402145c82c5cd14ee7ce974cd0eb9a3f59f03a4cfd2d66c"
LAND_SHA256 = "1ac90796408bc6ad6911d69448485d3c4dbf2190370080368a09976e1c9f7416"

# Angleška imena iz Natural Earth; morje brez dodanih delov je samo svoj obris.
NE_SEAS = [
    # Afrika
    "Gulf of Guinea", "Red Sea", "Gulf of Aden", "Gulf of Suez", "Gulf of Aqaba",
    "Mozambique Channel", "Gulf of Sidra", "Bight of Benin", "Bight of Biafra",
    # Azija
    "Persian Gulf", "Arabian Sea", "Bay of Bengal", "South China Sea", "East China Sea", "Yellow Sea",
    "Sea of Japan", "Sea of Okhotsk", "Philippine Sea", "Andaman Sea", "Strait of Malacca",
    # Severna Amerika
    "Gulf of Mexico", "Hudson Bay", "Bering Sea", "Labrador Sea", "Baffin Bay", "Gulf of California",
    "Gulf of Alaska", "Gulf of Saint Lawrence", "Sargasso Sea",
    # Južna Amerika
    "Caribbean Sea", "Río de la Plata", "Strait of Magellan", "Gulf of Panama", "Gulf of Guayaquil", "San Jorge Gulf",
    # Oceanija
    "Coral Sea", "Tasman Sea", "Timor Sea", "Arafura Sea", "Solomon Sea", "Great Australian Bight",
    "Gulf of Carpentaria", "Bass Strait", "Torres Strait", "Cook Strait",
]
# Natural Earth zalive loči od morij, v igri pa so del večjega morja.
PARTS = {
    "Gulf of Guinea": ["Bight of Benin", "Bight of Biafra"],
    "Red Sea": ["Gulf of Suez", "Gulf of Aqaba", "Bab-el-Mandeb"],
    "Gulf of Mexico": ["Bay of Campeche"],
    "Hudson Bay": ["James Bay"],
    "South China Sea": ["Gulf of Tonkin", "Gulf of Thailand"],
    "Yellow Sea": ["Bohai Sea"],
    "Bering Sea": ["Norton Sound", "Bristol Bay", "Gulf of Anadyr", "Karaginsky Gulf", "Kamchatka Gulf"],
    "Sea of Okhotsk": ["Shelikhov Gulf", "Uda Gulf", "Sakhalin Gulf"],
    "Caribbean Sea": ["Gulf of Honduras", "Gulf of Urabá"],
    "Timor Sea": ["Joseph Bonaparte Gulf"],
    "Andaman Sea": ["Gulf of Martaban"],
    "Sea of Japan": ["Strait of Tartary", "East Korea Bay"],
    "Arabian Sea": ["Gulf of Oman", "Gulf of Kutch", "Gulf of Khambhat"],
    "Gulf of Alaska": ["Prince William Sound", "Tikahtnu Inlet"],
}


def load(filename, checksum):
    path = CACHE / filename
    data = path.read_bytes() if path.exists() else urlopen(NE + filename, timeout=180).read()
    if hashlib.sha256(data).hexdigest() != checksum:
        raise ValueError(f"{filename}: source changed; review before updating checksum")
    if not path.exists():
        path.write_bytes(data)
    return json.loads(data)["features"]


def polygonal(geometry):
    return union_all([part for part in get_parts(make_valid(geometry)) if part.geom_type in ("Polygon", "MultiPolygon")])


def feature(name, geometry, source, **metadata):
    geometry = polygonal(set_precision(polygonal(geometry), 1e-6))
    if geometry.is_empty or not geometry.is_valid:
        raise ValueError(f"Invalid water area: {name}")
    return {"type": "Feature", "properties": {"naturalKey": f"sea:{name}", "name": name, "source": source, **metadata},
            "geometry": mapping(geometry)}


def build():
    CACHE.mkdir(exist_ok=True)
    areas = {}
    for row in load("ne_10m_geography_marine_polys.geojson", MARINE_SHA256):
        p = row["properties"]
        areas.setdefault(p.get("name_en") or p.get("name"), []).append(shape(row["geometry"]))
    features = []
    for name in NE_SEAS:
        members = [name, *PARTS.get(name, [])]
        # Majhna razširitev in skrčitev zapre reže na stikih sosednjih območij.
        merged = union_all([make_valid(g) for member in members for g in areas[member]])
        if len(members) > 1:
            merged = merged.buffer(0.002).buffer(-0.002)
        features.append(feature(name, merged, "natural_earth", neNames=members))

    land = union_all([make_valid(shape(f["geometry"])) for f in load("ne_10m_land.geojson", LAND_SHA256)])
    outlines = json.loads((BACKEND / "scripts/sea-outlines.json").read_text())
    for name, ring in outlines.items():
        outline = Polygon(ring)
        water = outline.difference(make_valid(clip_by_rect(land, *outline.bounds)))
        # Brez drobnih koščkov vode za obalo
        parts = [part for part in get_parts(polygonal(water)) if part.area > water.area * 0.01]
        features.append(feature(name, union_all(parts), "school_map", coastMask="ne_10m_land"))

    data = json.dumps({"type": "FeatureCollection", "features": features}, ensure_ascii=False, separators=(",", ":")).encode()
    output = BACKEND / "src/data/features/world-seas.geojson.gz"
    output.write_bytes(gzip.compress(data, compresslevel=9, mtime=0))
    print(f"{output.name}: {len(features)} geographic features")


if __name__ == "__main__":
    build()
