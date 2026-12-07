import gzip
import hashlib
import json
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import urlopen

from shapely import clip_by_rect, get_parts, make_valid, set_precision, union_all
from shapely.geometry import LineString, Polygon, mapping, shape

BACKEND = Path(__file__).resolve().parents[1]
CACHE = BACKEND / ".geo-cache"
NE_COMMIT = "f1890d9f152c896d250a77557a5751a93d494776"

# IHO v3 partitions larger seas into non-overlapping areas.
AREAS = {
    "Mediterranean Sea": [4279, 4280, 3322, 3324, 3346, 3351, 3363, 3386, 3314, 3315],
    "Adriatic Sea": [3314],
    "Aegean Sea": [3315],
    "Black Sea": [3319],
    "Baltic Sea": [2401, 2402, 2407, 2409],
    "North Sea": [2350],
    "Bay of Biscay": [2359],
    "English Channel": [2389],
    "Strait of Gibraltar": [3346],
    "Bosporus": [3369],
    "Gulf of Bothnia": [2402],
    "Gulf of Finland": [2407],
    "Gulf of Trieste": [3314],
}

TRIESTE = Polygon([(13.382, 45.676), (13.491, 45.489), (13.70, 45.47), (14, 45.55), (14, 45.9), (13.38, 45.9)])
BOSPORUS = Polygon([(28.984, 41.003), (29.014, 40.98), (29.23, 41.02), (29.23, 41.25), (29, 41.25), (28.974, 41.03), (28.985, 41.018)])


def load(filename, url, digest, *, wfs=False):
    path = CACHE / filename
    data = path.read_bytes() if path.exists() else urlopen(url, timeout=120).read()
    parsed = json.loads(data)
    # GeoServer adds a fresh timeStamp even when all source records are unchanged.
    content = json.dumps(parsed["features"], sort_keys=True, separators=(",", ":")).encode() if wfs else data
    if hashlib.sha256(content).hexdigest() != digest:
        raise ValueError(f"{filename}: source changed; review before updating the checksum")
    if not path.exists():
        path.write_bytes(data)
    return parsed["features"]


def polygonal(geometry):
    return union_all([part for part in get_parts(geometry) if part.geom_type in ("Polygon", "MultiPolygon")])


def build():
    CACHE.mkdir(exist_ok=True)
    ids = sorted({i for group in AREAS.values() for i in group})
    params = urlencode(dict(service="WFS", version="1.0.0", request="GetFeature",
                            typeName="MarineRegions:iho", outputFormat="application/json",
                            propertyName="mrgid,name,the_geom", sortBy="mrgid", srsName="EPSG:4326",
                            CQL_FILTER=f"mrgid IN ({','.join(map(str, ids))})"))
    iho = load("iho-v3-morja.geojson", "https://geo.vliz.be/geoserver/MarineRegions/ows?" + params,
               "81157854bbd51147e0840f556f4de059f46378a9d84f587f5964d2653786c194", wfs=True)
    ocean = load("ne_10m_ocean.geojson",
                 f"https://raw.githubusercontent.com/nvkelso/natural-earth-vector/{NE_COMMIT}/geojson/ne_10m_ocean.geojson",
                 "f9696a1337c746a0f6c8c13bc60d0f230d2ef8d105198d5657726c8f8e763fc2")
    water = polygonal(make_valid(clip_by_rect(shape(ocean[0]["geometry"]), -10, 29, 44, 68)))
    parts = {}
    for row in iho:
        area = shape(row["geometry"])
        local_water = make_valid(clip_by_rect(water, *area.bounds))
        parts[row["properties"]["mrgid"]] = polygonal(area.intersection(local_water))

    features = []
    for name, members in AREAS.items():
        geometry = union_all([parts[i] for i in members])
        if name == "Bosporus":
            geometry = geometry.intersection(BOSPORUS)
        if name == "Gulf of Trieste":
            geometry = geometry.intersection(TRIESTE)
        geometry = set_precision(polygonal(geometry), 1e-8)
        if geometry.is_empty or not geometry.is_valid:
            raise ValueError(f"Invalid water area: {name}")
        features.append({"type": "Feature", "properties": {
            "naturalKey": f"sea:{name}", "name": name, "source": "marine_regions",
            "mrgids": members, "coastMask": "ne_10m_ocean",
        }, "geometry": mapping(geometry)})

    current = LineString([(-50, 44), (-46, 47), (-44, 50), (-40, 51), (-34, 51.5), (-28, 52.5), (-23, 54), (-18, 55.5), (-14, 57), (-11, 59)])
    features.append({"type": "Feature", "properties": {
        "naturalKey": "sea:North Atlantic Current", "name": "North Atlantic Current",
        "source": "school_map", "reference": "NASA/GSFC: North Atlantic currents",
    }, "geometry": mapping(current)})
    data = json.dumps({"type": "FeatureCollection", "features": features}, separators=(",", ":")).encode()
    output = BACKEND / "src/data/features/seas.geojson.gz"
    output.write_bytes(gzip.compress(data, compresslevel=9, mtime=0))
    print(f"{output.name}: {len(features)} geographic features")


if __name__ == "__main__":
    build()
