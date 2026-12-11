"""Pripravi polar-areas.geojson (Python 3 in Shapely 2.1.2)."""
import hashlib
import json
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import urlopen

from shapely import get_parts, make_valid, orient_polygons, segmentize, set_precision, transform, union_all
from shapely.geometry import box, mapping, shape

BACKEND = Path(__file__).resolve().parents[1]
CACHE = BACKEND / ".geo-cache"
FEATURES = BACKEND / "src/data/features"
NE_REGIONS = "ne_10m_geography_regions_polys.geojson"
NE_URL = "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/f1890d9f152c896d250a77557a5751a93d494776/geojson/"


def load(filename, url, checksum, *, wfs=False):
    path = CACHE / filename
    data = path.read_bytes() if path.exists() else urlopen(url, timeout=180).read()
    rows = json.loads(data)["features"]
    # Časovni žig WFS se spreminja tudi pri nespremenjenih objektih.
    content = json.dumps(rows, sort_keys=True, separators=(",", ":")).encode() if wfs else data
    if hashlib.sha256(content).hexdigest() != checksum:
        raise ValueError(f"{filename}: spremenjen vir")
    if not path.exists():
        path.write_bytes(data)
    return rows


def snap_dateline(coords):
    # Poenostavitev ne sme odmakniti umetnega roba poligona od 180. poldnevnika.
    coords[coords[:, 0] < -179.98, 0] = -180
    coords[coords[:, 0] > 179.98, 0] = 180
    return coords


def outline(geometry):
    # Na šolskem zemljevidu ne potrebujemo vsake čeri v arktičnem otočju.
    simplified = make_valid(transform(geometry.simplify(0.02, preserve_topology=False), snap_dateline))
    return union_all([p for p in get_parts(simplified) if p.geom_type in ("Polygon", "MultiPolygon")])


def build():
    CACHE.mkdir(exist_ok=True)
    features = []

    def add(name, geometry, color, source, **metadata):
        # Dolge vzporednike razdelimo tudi za geografske izračune blizu tečajev.
        geometry = orient_polygons(set_precision(segmentize(geometry, 2), 1e-4))
        if geometry.is_empty or not geometry.is_valid:
            raise ValueError(f"Neveljavno območje: {name}")
        features.append({"type": "Feature", "properties": {
            "naturalKey": f"polar_area:{name}", "name": name, "regions": ["polar_areas"],
            "hemisphere": "north" if geometry.bounds[1] > 0 else "south",
            "fill": color, "source": source, **metadata,
        }, "geometry": mapping(geometry)})

    circle = 66 + 33 / 60
    add("Arctic", box(-180, circle, 180, 90), "#d89206", "school_map", arcticCircle=circle)
    countries = json.loads((FEATURES / "countries.geojson").read_bytes())["features"]
    land = {f["properties"]["name"]: outline(shape(f["geometry"])) for f in countries
            if f["properties"]["name"] in ("Antarctica", "Greenland")}
    for name, color in [("Antarctica", "#9062bd"), ("Greenland", "#4bd472")]:
        add(name, land[name], color, "natural_earth", outlineKey=f"country:{name}")

    query = urlencode(dict(service="WFS", version="1.0.0", request="GetFeature",
                           typeName="MarineRegions:goas", outputFormat="application/json",
                           propertyName="name,the_geom", sortBy="name", srsName="EPSG:4326",
                           CQL_FILTER="name IN ('Arctic Ocean','Southern Ocean')"))
    oceans = load("goas-v1-polar.geojson", "https://geo.vliz.be/geoserver/MarineRegions/ows?" + query,
                  "c087e24d3d4857f8823690a6d5722feaebf317b042c702b19f91f116b0a9b6f8", wfs=True)
    for row in oceans:
        name = row["properties"]["name"]
        coast = "Greenland" if name == "Arctic Ocean" else "Antarctica"
        water = outline(shape(row["geometry"])).difference(land[coast])
        add(name, water, "#009eaa", "marine_regions", goasId=row["id"], coastMask=coast)

    regions = load(NE_REGIONS, NE_URL + NE_REGIONS, "b7b26e50ea917d3696aec87f932def2bf5f890f5770e441d59c162c6f4c92a77")
    range_id = 1159104505  # Dela istega gorovja na obeh straneh 180. poldnevnika.
    mountains = union_all([shape(f["geometry"]) for f in regions if f["properties"]["NE_ID"] == range_id])
    add("Transantarctic Mountains", outline(mountains).intersection(land["Antarctica"]), "#d22a04", "natural_earth", neId=range_id)

    rows = ",\n".join(json.dumps(f, separators=(",", ":")) for f in features)
    (FEATURES / "polar-areas.geojson").write_text('{"type":"FeatureCollection","features":[\n' + rows + "\n]}\n")


if __name__ == "__main__":
    build()
