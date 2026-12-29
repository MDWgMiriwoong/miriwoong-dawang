"""Prepare sanitised geographical files for the atlas.

Original supplied GeoJSON files are copied unchanged into data/source/.
The application loads sanitised copies from public/data/.
This script does not modify the original ArcGIS export contents.
"""

from __future__ import annotations

import json
import os
import re
import shutil
from collections import Counter

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
DATA = os.path.join(ROOT, "data")
SOURCE = os.path.join(DATA, "source")
PUBLIC = os.path.join(ROOT, "public", "data")

MAPHUB_RE = re.compile(r'\s*maphub-meta:\{.*?\}\s*', re.IGNORECASE)


def ensure_source_originals() -> None:
    os.makedirs(SOURCE, exist_ok=True)
    for name in ("places.geojson", "rivers.geojson", "waterbodies.geojson"):
        src = os.path.join(DATA, name)
        dst = os.path.join(SOURCE, name)
        if os.path.exists(src) and not os.path.exists(dst):
            shutil.copy2(src, dst)
            print(f"preserved original {name} -> data/source/{name}")
        elif os.path.exists(dst):
            print(f"original already preserved: data/source/{name}")
        else:
            raise FileNotFoundError(f"Missing original file: {src} and {dst}")


def clean_text(value):
    if value is None:
        return None
    text = str(value).replace("\u00a0", " ").strip()
    text = MAPHUB_RE.sub(" ", text)
    text = re.sub(r"[ \t]+", " ", text)
    text = re.sub(r"\s+\n", "\n", text).strip()
    return text or None


def load_json(path):
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def write_json(path, data):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, separators=(",", ":"))
    print(f"wrote {path} ({os.path.getsize(path)} bytes)")


def validate_object_ids(features, label):
    ids = []
    problems = []
    for i, feat in enumerate(features):
        props = feat.get("properties") or {}
        oid = props.get("OBJECTID")
        if oid is None:
            problems.append(f"{label} feature {i} has null OBJECTID")
            continue
        ids.append(oid)
    counts = Counter(ids)
    dups = [oid for oid, n in counts.items() if n > 1]
    if dups:
        problems.append(f"{label} duplicate OBJECTID values: {dups}")
    if problems:
        raise SystemExit("OBJECTID validation failed:\n" + "\n".join(problems))
    print(f"{label}: {len(features)} features, unique non-null OBJECTIDs")
    return ids


def sanitise_places():
    data = load_json(os.path.join(SOURCE, "places.geojson"))
    features = []
    for feat in data["features"]:
        props = feat["properties"]
        features.append(
            {
                "type": "Feature",
                "id": props["OBJECTID"],
                "geometry": feat["geometry"],
                "properties": {
                    "OBJECTID": props["OBJECTID"],
                    "Name": clean_text(props.get("Name")),
                    "EnglishName": clean_text(props.get("EnglishName")),
                    "ExtraInfo": clean_text(props.get("ExtraInfo")),
                },
            }
        )
    validate_object_ids(features, "places")
    return {"type": "FeatureCollection", "features": features}


def sanitise_rivers():
    data = load_json(os.path.join(SOURCE, "rivers.geojson"))
    features = []
    for feat in data["features"]:
        props = feat["properties"]
        name = clean_text(props.get("Name"))
        features.append(
            {
                "type": "Feature",
                "id": props["OBJECTID"],
                "geometry": feat["geometry"],
                "properties": {
                    "OBJECTID": props["OBJECTID"],
                    "Name": name,
                    "Hierarchy": clean_text(props.get("Hierarchy")),
                    "Perennial": clean_text(props.get("Perennial")),
                },
            }
        )
    validate_object_ids(features, "rivers")
    return {"type": "FeatureCollection", "features": features}


def sanitise_waterbodies():
    gdb_export = os.path.join(SOURCE, "waterbodies_from_gdb.geojson")
    supplied = os.path.join(SOURCE, "waterbodies.geojson")
    if os.path.exists(gdb_export):
        data = load_json(gdb_export)
        print("using waterbodies exported from the local geodatabase")
    else:
        data = load_json(supplied)
        print("WARNING: using supplied waterbodies.geojson")
    features = []
    for feat in data["features"]:
        props = feat.get("properties") or {}
        geom_type = (feat.get("geometry") or {}).get("type")
        if geom_type not in ("Polygon", "MultiPolygon"):
            raise SystemExit(
                f"waterbodies geometry must be Polygon or MultiPolygon, found {geom_type}"
            )
        features.append(
            {
                "type": "Feature",
                "id": props["OBJECTID"],
                "geometry": feat["geometry"],
                "properties": {
                    "OBJECTID": props["OBJECTID"],
                    "Name": clean_text(props.get("Name")),
                    "Perennial": clean_text(props.get("Perennial")),
                },
            }
        )
    validate_object_ids(features, "waterbodies")
    return {"type": "FeatureCollection", "features": features}


def main():
    ensure_source_originals()
    places = sanitise_places()
    rivers = sanitise_rivers()
    waterbodies = sanitise_waterbodies()
    for folder in (PUBLIC, DATA):
        write_json(os.path.join(folder, "places.geojson"), places)
        write_json(os.path.join(folder, "rivers.geojson"), rivers)
        write_json(os.path.join(folder, "waterbodies.geojson"), waterbodies)


if __name__ == "__main__":
    main()
