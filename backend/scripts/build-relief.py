"""Rebuild landforms.geojson.gz (Python + Shapely 2.1.2 + GDAL command-line tools)."""
import csv
import gzip
import hashlib
import json
import re
import subprocess
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.parse import urlencode
from urllib.request import urlopen

from shapely import from_wkt, get_parts, make_valid, set_precision, union_all
from shapely.geometry import LineString, Point, Polygon, box, mapping, shape

BACKEND = Path(__file__).resolve().parents[1]
CACHE = BACKEND / ".geo-cache"
FEATURES = BACKEND / "src/data/features"
NE = "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/f1890d9f152c896d250a77557a5751a93d494776/geojson/"
# GMBA_V2_ID -> ključ. Zunaj Evrope samo sloj Standard: višinski pasovi ETOPO pokrivajo le Evropo.
RANGES = {
    # Evropa
    10001: "Alps", 15455: "Julian Alps", 11756: "Pyrenees", 11133: "Apennines",
    11201: "Carpathians", 20323: "Western Carpathians", 11300: "Dinaric Alps",
    11820: "Scandinavian Mountains", 12031: "Ural Mountains", 12686: "Caucasus Mountains",
    11149: "Balkan Mountains", 19059: "Scottish Highlands", 11608: "Massif Central",
    11771: "Rhodope Mountains", 11736: "Shar-Pindus Mountains", 15486: "Ardennes",
    10028: "Central Eastern Alps", 10029: "Northern Limestone Alps", 10030: "Southern Limestone Alps",
    11729: "Pennines", 11195: "Cambrian Mountains", 12042: "Vosges",
    15490: "German Central Uplands", 12457: "Bohemian Massif",
    # Afrika: Atlas, Etiopsko višavje, Kapsko in Zmajevo gorovje so šolski obrisi,
    # izpeljani iz GMBA 10076, 11328, 12166 in 11306 (relief-outlines.json)
    # Azija (Kavkaz je že med evropskimi)
    11400: "Himalayas",
    # Oceanija
    12193: "Southern Alps",
}
# Natural Earth geography_regions_polys: (NAME ali več NAME za unijo, ključ), obrezano ob obali
NE_REGIONS = [
    # Afrika
    ("SAHARA", "Sahara"), ("NAMIB DESERT", "Namib Desert"),
    ("KALAHARI DESERT", "Kalahari Desert"), ("CONGO BASIN", "Congo Basin"),
    # Azija
    ("PLATEAU OF TIBET", "Tibetan Plateau"), ("NORTH CHINA PLAIN", "North China Plain"),
    ("GANGES PLAIN", "Ganges Plain"), ("GOBI DESERT", "Gobi Desert"),
    (("RUB’ AL KHALI", "An Nafud Desert", "SYRIAN DESERT"), "Arabian Desert"),
    ("KOREA", "Korean Peninsula"), ("INDOCHINA PENINSULA", "Indochinese Peninsula"),
    ("MALAY PENINSULA", "Malay Peninsula"),
    # Severna Amerika
    ("CANADIAN SHIELD", "Canadian Shield"), ("APPALACHIAN MTS.", "Appalachian Mountains"),
    ("CENTRAL LOWLAND", "Central Lowland"), (("Ozark Plateau", "Ouachita Mts."), "Interior Highlands"),
    ("GREAT PLAINS", "Great Plains"), ("ROCKY MOUNTAINS", "Rocky Mountains"),
    ("GREAT BASIN", "Great Basin"), ("COASTAL PLAIN", "Atlantic and Gulf Coastal Plain"),
    ("PEN. DE YUCATÁN", "Yucatan Peninsula"), ("BAJA CALIFORNIA", "Baja California Peninsula"),
    # Južna Amerika
    ("ANDES", "Andes"), ("AMAZON BASIN", "Amazon Basin"), ("BRAZILIAN HIGHLANDS", "Brazilian Highlands"),
    ("GUIANA SHIELD", "Guiana Highlands"), ("LLANOS", "Orinoco Lowland"),
    (("GRAN CHACO", "PAMPAS", "Entre Rios", "PANTANAL"), "La Plata Lowland"),
    ("GRAN CHACO", "Gran Chaco"), ("PAMPAS", "Pampas"),
    ("DESIERTO DE ATACAMA", "Atacama Desert"), ("PATAGONIA", "Patagonia"),
    # Oceanija
    ("GREAT DIVIDING RANGE", "Great Dividing Range"), ("GREAT SANDY DESERT", "Great Sandy Desert"),
    (("GREAT SANDY DESERT", "Gibson Desert", "GREAT VICTORIA DESERT", "Tanami Desert", "Simpson Desert",
      "Strzelecki Desert"), "Great Australian Desert"),
]
# Območju NE odštejemo gorstvo GMBA, ki ga prekriva (Tibet sega čez Himalajo)
NE_WITHOUT_RANGES = {"Tibetan Plateau": 11400}


def input_file(filename, url, checksum):
    path = CACHE / filename
    data = path.read_bytes() if path.exists() else urlopen(url, timeout=180).read()
    if hashlib.sha256(data).hexdigest() != checksum:
        raise ValueError(f"{filename}: source changed; review before updating checksum")
    if not path.exists():
        path.write_bytes(data)
    return path


def natural_earth(layer, checksum):
    filename = f"ne_10m_{layer}.geojson"
    return json.loads(input_file(filename, NE + filename, checksum).read_bytes())["features"]


def provinces(service, codes, checksum):
    url = f"https://services.arcgis.com/v01gqwM5QqNysAAi/arcgis/rest/services/{service}_Geology/FeatureServer/1/query?"
    query = urlencode(dict(where=f"CODE IN ({','.join(map(str, codes))})", outFields="CODE,NAME",
                           orderByFields="CODE,OBJECTID", outSR=4326, f="geojson"))
    rows = json.loads(input_file(f"usgs-{service}.geojson", url + query, checksum).read_bytes())["features"]
    return {f["properties"]["CODE"]: make_valid(shape(f["geometry"])) for f in rows}


def elevation_bands():
    # 2 arc-minute samples from NOAA's 60 arc-second pixel-centred ETOPO grid.
    url = ("https://www.ngdc.noaa.gov/thredds/dodsC/global/ETOPO2022/60s/60s_surface_elev_netcdf/"
           "ETOPO_2022_v1_60s_N90W180_surface.nc.ascii?z%5B7920:2:8788%5D%5B10440:2:12598%5D")
    data = input_file("europe-etopo.txt", url, "6fb4fb4894da6cc265d228e8e6ff2ae690cd32e89281a9b26ddb077731f313d6")
    rows = re.findall(r"^\[\d+\], (.+)$", data.read_text(), re.M)
    with TemporaryDirectory() as tmp:
        grid = Path(tmp) / "europe.asc"
        grid.write_text("ncols 1080\nnrows 435\nxllcenter -5.9916666666667\nyllcenter 42.0083333333333\n"
                        "cellsize 0.0333333333333333\n" + "\n".join(row.replace(",", "") for row in reversed(rows)))
        output = Path(tmp) / "heights.geojson"
        subprocess.run(["gdal_contour", "-q", "-p", "-fl", "-12000", "250", "9000", "-amax", "top",
                        str(grid), str(output)], check=True)
        areas = json.loads(output.read_bytes())["features"]
    return {f["properties"]["top"]: make_valid(shape(f["geometry"])) for f in areas}


def istria():
    url = "https://ipi.eprostor.gov.si/wfs-si-gurs-rpe/wfs?"
    query = urlencode(dict(service="WFS", version="1.0.0", request="GetFeature", typeName="SI.GURS.RPE:OBCINE_H",
                           srsName="EPSG:4326", outputFormat="csv", sortBy="SIFRA",
                           CQL_FILTER="SIFRA IN (40,50,90,213) AND DATUM_OD <= '2025-01-01' AND DATUM_DO > '2025-01-01'"))
    path = input_file("istria-rpe-2025.csv", url + query, "b33f841dbb61f2d320d042b0110739aaf13d34220ce72c62d919c64e637a7560")
    csv.field_size_limit(2_000_000)
    with path.open() as file:
        return union_all([make_valid(from_wkt(row["GEOM"])) for row in csv.DictReader(file)])


def mountain_ranges(extent, records, checksum):
    archive = input_file(f"GMBA_{extent}.zip", f"https://data.earthenv.org/mountains/{extent}/GMBA_Inventory_v2.0_{extent}.zip", checksum)
    selection = f"GMBA_V2_ID IN ({','.join(map(str, sorted(records)))})"
    rows = json.loads(subprocess.check_output(["ogr2ogr", "-f", "GeoJSON", "/vsistdout/", f"/vsizip/{archive}",
                                               "-where", selection, "-select", "GMBA_V2_ID"]))["features"]
    return {row["properties"]["GMBA_V2_ID"]: make_valid(shape(row["geometry"])) for row in rows}


def build():
    CACHE.mkdir(exist_ok=True)
    features = []

    def add(name, geometry, source, **metadata):
        if geometry.geom_type == "LineString":
            geometry = set_precision(geometry, 0.000001)
        elif geometry.geom_type != "Point":
            parts = [p for p in get_parts(make_valid(geometry)) if p.geom_type in ("MultiPolygon", "Polygon")]
            geometry = set_precision(union_all(parts), 0.000001)
        if geometry.is_empty or not geometry.is_valid:
            raise ValueError(f"Invalid landform: {name}")
        features.append({"type": "Feature", "properties": {
            "naturalKey": f"landform:{name}", "name": name, "source": source, **metadata,
        }, "geometry": mapping(geometry)})

    country_rows = json.loads((FEATURES / "countries.geojson").read_bytes())["features"]
    countries = {f["properties"]["name"]: make_valid(shape(f["geometry"])) for f in country_rows
                 if f["properties"]["name"] in ("Germany", "Poland", "Romania")}
    land = natural_earth("land", "1ac90796408bc6ad6911d69448485d3c4dbf2190370080368a09976e1c9f7416")
    land_parts = [p for f in land for p in get_parts(shape(f["geometry"]))]
    mainland = next(p for p in land_parts if p.covers(Point(14, 48)))
    all_land = union_all(land_parts)
    outlines = {name: Polygon(ring) for name, ring in
                json.loads(Path(__file__).with_name("relief-outlines.json").read_text()).items()}
    regions = natural_earth("geography_regions_polys", "b7b26e50ea917d3696aec87f932def2bf5f890f5770e441d59c162c6f4c92a77")
    ural = next(f for f in regions if f["properties"]["NAME"] == "URAL MOUNTAINS")

    bands = elevation_bands()
    below250 = bands[250]
    uplands = {15486, 15490, 12457, 11729, 11195, 11608}
    ranges = mountain_ranges("standard", RANGES.keys() - uplands, "3d67de8143beba5ce427cb2c3041194079fe070b371ac0a2bce91f3bc62d9d27")
    broad = mountain_ranges("broad", uplands, "5840914988bbb9cb31fb0881262ad206895d95d361f7929da67f3984cb6c1c72")

    ranges.update({record: geom.intersection(bands[9000]) for record, geom in broad.items()})
    for record, geom in ranges.items():
        if record == 15490:
            geom = geom.intersection(countries["Germany"])
        metadata = {"gmbaId": record, "extent": "broad" if record in uplands else "standard"}
        if record == 12031:
            geom = geom.union(shape(ural["geometry"]))
            metadata["neId"] = ural["properties"]["NE_ID"]
        add(RANGES[record], geom, "gmba", **metadata)

    europe = provinces("Europe", [4040, 4048, 4055, 4060],
                       "b35bd84d58266a1a290602c13efc95cf48579d64975a0c91340a2967d7e9de0f")
    add("Paris Basin", mainland.intersection(europe[4040]), "usgs", provinceCodes=[4040])
    basin = europe[4048].difference(union_all([ranges[i] for i in [10001, 11201, 11300]]))
    add("Upper Rhine Graben", europe[4055], "usgs", provinceCodes=[4055])
    add("Pannonian Plain", basin.intersection(below250), "usgs", provinceCodes=[4048], etopoMaxM=250)
    po = europe[4060].intersection(mainland).intersection(box(7, 43.95, 13.65, 46.5))
    add("Po Valley", po.intersection(below250), "usgs", provinceCodes=[4060], etopoMaxM=250)
    russian_plate = [1003, 1004, 1005, 1006, 1009, 1010, 1011, 1012, 1015, 1016, 4021]
    fsu = provinces("FSU", russian_plate, "66fa11e7b750c8b06c19e456c6d0cc886c9afc838f6f24b8b101f67cd2f010f5")
    add("Russian Platform", union_all([fsu[i] for i in russian_plate]), "usgs", provinceCodes=russian_plate)

    lowland_masks = {
        "German-Polish Plain": countries["Germany"].union(countries["Poland"]),
        "Wallachian Plain": countries["Romania"],
    }
    for name, outline in outlines.items():
        # Obris obrežemo s kopnim (celina ali otok), ki ga najbolj prekriva
        geom = outline.intersection(max(land_parts, key=lambda p: p.intersection(outline).area))
        if name.endswith("Peninsula"):
            geom = max(get_parts(geom), key=lambda p: p.area)
        if name in lowland_masks:
            geom = geom.intersection(lowland_masks[name]).intersection(below250)
        add(name, geom, "school_map", outline=name)
    # Šolske črte (prelomi), točkovane po oddaljenosti kot reke
    for name, line in json.loads(Path(__file__).with_name("relief-lines.json").read_text()).items():
        add(name, LineString(line), "school_map", outline=name)
    add("Slovenian Istria", istria(), "gurs_rpe", sifreObcin=[40, 50, 90, 213])

    plateau = next(f for f in regions if f["properties"]["NAME"] == "CENTRAL SIBERIAN PLATEAU")
    add("Central Siberian Plateau", shape(plateau["geometry"]), "natural_earth", neId=plateau["properties"]["NE_ID"])
    for ne_names, key in NE_REGIONS:
        names = {ne_names} if isinstance(ne_names, str) else set(ne_names)
        # Isto ime ima lahko več zapisov (npr. CANADIAN SHIELD), zato vzamemo vse
        rows = [f for f in regions if f["properties"]["NAME"] in names]
        if {f["properties"]["NAME"] for f in rows} != names:
            raise ValueError(f"Natural Earth region missing: {names}")
        geom = union_all([shape(f["geometry"]) for f in rows]).intersection(all_land)
        if key in NE_WITHOUT_RANGES:
            geom = geom.difference(ranges[NE_WITHOUT_RANGES[key]])
        ids = [f["properties"]["NE_ID"] for f in rows]
        add(key, geom, "natural_earth", **({"neId": ids[0]} if len(ids) == 1 else {"neIds": ids}))
    peaks = natural_earth("geography_regions_elevation_points", "f98a16867867146ec4146d6d4b18c823eeedb2825947de666116cf9a4e3f43cb")
    for name, key in [("Monte Etna", "Mount Etna"), ("Vesuvio", "Mount Vesuvius"), ("Mount Everest", "Mount Everest"),
                      ("Uluru (Ayers Rock)", "Uluru")]:
        peak = next(f for f in peaks if f["properties"]["name"] == name)
        add(key, shape(peak["geometry"]), "natural_earth", neId=peak["properties"]["ne_id"])
    # Greben leži v morju, zato ga ne obrežemo ob obali; vzamemo največji poligon s tem imenom
    marine = natural_earth("geography_marine_polys", "53f865e8ffa966cdd402145c82c5cd14ee7ce974cd0eb9a3f59f03a4cfd2d66c")
    reef = max((f for f in marine if f["properties"]["name"] == "Great Barrier Reef"),
               key=lambda f: shape(f["geometry"]).area)
    add("Great Barrier Reef", shape(reef["geometry"]), "natural_earth", neId=reef["properties"]["ne_id"])
    add("Stromboli", Point(15.213, 38.789), "smithsonian_gvp", volcanoNumber=211040)

    plates_file = input_file("PB2002_plates.json", "https://raw.githubusercontent.com/fraxen/tectonicplates/"
                             "339b0c56563c118307b1f4542703047f5f698fae/GeoJSON/PB2002_plates.json",
                             "922918f970baf7e645821a4a728b945dbb5eeac1337d71d087fba021bcc79e21")
    plates = {f["properties"]["Code"]: shape(f["geometry"]) for f in json.loads(plates_file.read_bytes())["features"]}
    add("Eurasian Plate", plates["EU"], "pb2002", plateCodes=["EU"])
    add("African Plate", plates["AF"].union(plates["SO"]), "pb2002", plateCodes=["AF", "SO"])

    features.sort(key=lambda f: f["properties"]["naturalKey"])
    data = json.dumps({"type": "FeatureCollection", "features": features}, separators=(",", ":")).encode()
    (FEATURES / "landforms.geojson.gz").write_bytes(gzip.compress(data, compresslevel=9, mtime=0))
    print(f"landforms.geojson.gz: {len(features)} geographic features")


if __name__ == "__main__":
    build()
