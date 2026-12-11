"""Rebuild the inland-water additions to Natural Earth (Shapely 2.1.2, pyshp 2.3.1)."""
import gzip
import hashlib
import json
import shutil
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.parse import urlencode
from urllib.request import urlopen
from zipfile import ZipFile

import shapefile
from shapely import force_2d, get_parts, line_merge, make_valid, set_precision, union_all
from shapely.geometry import LineString, Point, mapping, shape
from shapely.ops import substring

BACKEND = Path(__file__).resolve().parents[1]
CACHE = BACKEND / ".geo-cache"
NE = "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/f1890d9f152c896d250a77557a5751a93d494776/geojson/"
DRSV = "https://geohub.gov.si/ags/rest/services/DRSV/"

# IME_ID distinguishes namesakes
SLOVENIAN_RIVERS = [
    ("Sava", 4846, "7cbe6c0b158e970a02481da1c8d17b8670ebb440a66cff56e2933d189a026d87"),
    ("Sava", 209, "37ec679bc8b872cf09960ec02991acb66bc1dd2f61300c847c555f2917c1ef7e"),
    ("Sava", 346, "d5f1592886d6c78f5f204cadcd0c0b69f48287a4dd0fd8284e01bfb7c2d15ef2"),
    ("Drava", 1754, "86c01551a9d037a8d1604d811d0a292f8347a574bb1d1e29a9f073831b79530c"),
    ("Mur", 1047, "5b4c26f6f959da06003195370c9d9689630c8a5942a9e6568ece37c5f7a08e84"),
    ("Soča", 248, "995ca20af70dbedd3f3f2f902fa6ae0942979a37611db310c5a0f67c4d42869e"),
    ("Ljubljanica", 5798, "f8a702f7ee39d0704b023dee8de3d92e536fe6617663451a609b69cc2b5b519f"),
    ("Savinja", 3451, "3b3b7c764f915edf03e14747bac6a50de5d2ee6124ee69ef64ff73e6b958aec1"),
    ("Kolpa", 635, "e6b3c45c46d51ff555a053666e709a0aed320a8e42c5aea9483b2b5f5f9e1f66"),
    ("Krka", 6988, "6c79833436898084fd5324a2bf9926cb5b92d481ebc0d406f1056e8bf161f6f5"),
    ("Sotla", 3991, "87398ade83cc906010d905827f5bc21bbf9483ac0d5e6549f8370b9f721122ff"),
    ("Vipava", 6129, "9ff49570100f2074245a39f337db267906cfbd78ccf0a172d3f9bd24bb51f2a2"),
    ("Idrijca", 4689, "874e6ec4420821afa8f0b072e3db016791ac018365e45581bcc8b06380d1d9c0"),
    ("Reka", 7554, "9752d139aafc16f7964150ff90066b48c524acf630f83908fc24793c46e194ac"),
    ("Pivka", 7285, "0c24d8a92da3607f2f97d54822ae82d48bbc1a06910678d6d15480a87087b07d"),
    ("Dragonja", 8466, "3a61f76fd0c03bb8a6593421e1e48d8d5fce22248d2555844d21545fdac22b84"),
]

ATLAS_ROUTES = [
    ("Vardar", 20574312, 20602907, None, None),
    ("Tisa", 20424243, 20500701, None, None),
    ("Velika Morava", 20530664, 20510739, None, None),
    ("Drava", 20461873, 20464859, None, (14.954, 46.633)),
    ("Drava", 20471181, 20491431, (16.275, 46.376), None),
    ("Mur", 20451075, 20462407, None, (15.648, 46.7056)),
    ("Mur", 20468877, 20472832, (16.613, 46.4674), None),
    ("Sava", 20484373, 20508135, (15.7106, 45.8445), None),
    ("Soča", 20481265, 20486748, (13.644, 45.9733), None),
    ("Vipava", 20483182, 20483182, (13.5884, 45.8896), None),
    ("Kolpa", 20492610, 20493000, None, (14.7024, 45.5301)),
    ("Kolpa", 20489446, 20493113, (15.4105, 45.6485), None),
]


def input_file(filename, url, checksum):
    path = CACHE / filename
    if path.exists():
        with path.open("rb") as file:
            if hashlib.file_digest(file, "sha256").hexdigest() != checksum:
                raise ValueError(f"{filename}: unexpected cached file")
        return path
    with TemporaryDirectory(dir=CACHE) as tmp:
        download = Path(tmp) / filename
        with urlopen(url, timeout=300) as response, download.open("wb") as out:
            shutil.copyfileobj(response, out)
        with download.open("rb") as file:
            digest = hashlib.file_digest(file, "sha256").hexdigest()
        if digest != checksum:
            raise ValueError(f"{filename}: source changed; review before updating checksum")
        download.replace(path)
    return path


def drsv(layer, where, fields, filename, checksum):
    query = urlencode(dict(f="geojson", where=where, outFields=fields, outSR=4326,
                           geometryPrecision=7, orderByFields=fields.split(",")[0]))
    path = input_file(filename + ".geojson", DRSV + layer + "/query?" + query, checksum)
    return json.loads(path.read_bytes())["features"]


def atlas_routes():
    archive = input_file("RiverATLAS_v10.zip", "https://api.figshare.com/v2/file/download/20087486",
                         "d8781793a2c2aae425417641a0e62b7f8f07efbba2b01357387acf898c82eae4")
    stem = "RiverATLAS_v10_shp/RiverATLAS_v10_eu"
    with TemporaryDirectory() as tmp, ZipFile(archive) as zip_file:
        for extension in (".dbf", ".shp", ".shx"):
            zip_file.extract(stem + extension, tmp)
        with shapefile.Reader(str(Path(tmp) / stem)) as reader:
            first_id = reader.record(0, fields=["HYRIV_ID"])[0]
            for name, first, last, start, end in ATLAS_ROUTES:
                coordinates = []
                reach = first
                while reach:
                    index = reach - first_id
                    current, downstream = reader.record(index, fields=["HYRIV_ID", "NEXT_DOWN"])
                    if current != reach:
                        raise ValueError(f"Unexpected RiverATLAS record: {current} != {reach}")
                    points = reader.shape(index).points
                    if coordinates and coordinates[-1] != points[0]:
                        raise ValueError(f"Disconnected reaches at {reach} ({name})")
                    coordinates.extend(points[1:] if coordinates else points)
                    if reach == last:
                        break
                    reach = downstream
                else:
                    raise ValueError(f"{name}: outlet precedes expected reach {last}")
                line = LineString(coordinates)
                section = substring(line, line.project(Point(start)) if start else 0,
                                    line.project(Point(end)) if end else line.length)
                yield name, first, last, section


def feature(kind, name, geometry, source, **metadata):
    geometry = set_precision(geometry, 0.0000001)
    types = ("Polygon", "MultiPolygon") if kind == "lake" else ("LineString", "MultiLineString")
    if geometry.is_empty or not geometry.is_valid or geometry.geom_type not in types:
        raise ValueError(f"Invalid {kind}: {name} ({geometry.geom_type})")
    return dict(type="Feature", properties=dict(naturalKey=f"{kind}:{name}", name=name, source=source,
                                                **metadata), geometry=mapping(geometry))


def rivers():
    lines, metadata = {}, {}
    for name, name_id, checksum in SLOVENIAN_RIVERS:
        rows = drsv("Hidrografija/MapServer/4202", f"IME_ID='{name_id}'", "HLINPV_ID,IME_ID",
                    f"drsv-river-{name_id}", checksum)
        lines.setdefault(name, []).extend(force_2d(shape(f["geometry"])) for f in rows)
        metadata.setdefault(name, {}).setdefault("imeIds", []).append(name_id)
    for name, first, last, line in atlas_routes():
        lines.setdefault(name, []).append(line)
        metadata.setdefault(name, {}).setdefault("atlasReaches", []).append([first, last])
    answers = []
    for name, parts in lines.items():
        info = metadata[name]
        source = "drsv" if "imeIds" in info else "riveratlas"
        answers.append(feature("river", name, line_merge(union_all(parts)), source, **info))

    layer = "ne_10m_rivers_lake_centerlines.geojson"
    path = input_file(layer, NE + layer, "bb854a900ecbd3b408df46d5e16e3e0f974ba55993f9d8b5c26e855273c0905a")
    parts = [shape(f["geometry"]) for f in json.loads(path.read_bytes())["features"]
             if f["properties"]["rivernum"] in (113, 145)]
    answers.append(feature("river", "Yenisey", line_merge(union_all(parts)), "natural_earth", riverNums=[113, 145]))
    return answers


def lakes():
    names = {"Blejsko jezero": "Bled", "Bohinjsko jezero": "Bohinj", "Ptujsko jezero": "Ptuj",
             "Krnsko jezero": "Krnsko jezero", "Velenjsko jezero": "Velenje",
             "Spodnje Kriško jezero": "Kriška jezera", "Srednje Kriško jezero": "Kriška jezera",
             "Zgornje Kriško jezero": "Kriška jezera"}
    triglav = [f"HOBMPV_{i}" for i in (51958, 51963, 51445, 51968, 51964, 51969, 51970, 51912)]
    where = f"IME IN ({','.join(map(repr, names))}) OR HOBMPV_ID IN ({','.join(map(repr, triglav))})"
    rows = drsv("Hidrografija/MapServer/4205", where, "HOBMPV_ID,IME", "drsv-lakes",
                "b756f796eee4be579e8bbdb3c7b3ae649f20cb1f4e9b681db8efd9fb2df755f1")
    groups, ids = {}, {}
    for row in rows:
        p = row["properties"]
        name = "Triglavska jezera" if p["HOBMPV_ID"] in triglav else names[p["IME"]]
        groups.setdefault(name, []).extend(part for part in get_parts(make_valid(shape(row["geometry"])))
                                            if part.geom_type in ("Polygon", "MultiPolygon"))
        ids.setdefault(name, []).append(p["HOBMPV_ID"])
    answers = [feature("lake", name, union_all(parts), "drsv", hobmpvIds=ids[name]) for name, parts in groups.items()]
    cerknica = drsv("Vodna_telesa/MapServer/5506", "VTPV_ID='SI141VT2'", "VTPV_ID,VTPV_IME", "drsv-cerknica",
                    "f1cfa3d4faa3f01f3cc784247d0890d4e9c343e5a620c699b1e02ae3c5d1f668")
    answers.append(feature("lake", "Cerknica", shape(cerknica[0]["geometry"]), "drsv", vtpvId="SI141VT2"))
    layer = "ne_10m_lakes_europe.geojson"
    path = input_file(layer, NE + layer, "b4dd9e7a5edd0d07b54768b5404d1ebe77f80b9d579c85fff65f90cf50369769")
    como = next(f for f in json.loads(path.read_bytes())["features"] if f["properties"]["ne_id"] == 1159109333)
    answers.append(feature("lake", "Como", shape(como["geometry"]), "natural_earth", neId=1159109333))
    return answers


if __name__ == "__main__":
    CACHE.mkdir(exist_ok=True)
    for layer, answers in [("rivers", rivers()), ("lakes", lakes())]:
        data = dict(type="FeatureCollection", features=sorted(answers, key=lambda f: f["properties"]["naturalKey"]))
        output = BACKEND / f"src/data/features/curriculum-{layer}.geojson.gz"
        output.write_bytes(gzip.compress(json.dumps(data, ensure_ascii=False, separators=(",", ":")).encode(), mtime=0))
        print(f"{output.name}: {len(answers)} features")
