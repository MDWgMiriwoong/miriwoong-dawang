import json
import collections

with open("data/places.geojson", encoding="utf-8") as f:
    places = json.load(f)

print("=== PLACE NAMES ===")
names = []
for feat in places["features"]:
    p = feat["properties"]
    names.append(p["Name"])
    print(
        f"{p['OBJECTID']:3} | {p['Name']!r:40} | EN={p.get('EnglishName')!r} | "
        f"Extra={p.get('ExtraInfo')!r} | LabelID={p.get('LabelID')} | "
        f"coords={feat['geometry']['coordinates']}"
    )

print()
print("duplicate names:")
for n, c in collections.Counter(names).items():
    if c > 1:
        print(" ", n, c)

print()
print("=== SENSITIVE / CULTURAL FLAGS ===")
keywords = [
    "dream",
    "Dream",
    "Women",
    "women",
    "business",
    "Business",
    "spirit",
    "Spirit",
    "sacred",
    "Sacred",
    "Restricted",
    "restricted",
    "maphub",
    "Ref Map",
    "DN",
]
for feat in places["features"]:
    p = feat["properties"]
    blob = " | ".join(str(p.get(k) or "") for k in ["Name", "EnglishName", "ExtraInfo", "PopupInfo"])
    hits = [k for k in keywords if k in blob]
    if hits:
        print(p["OBJECTID"], p["Name"], "HITS", hits)
        print("  EN:", p.get("EnglishName"))
        print("  Extra:", p.get("ExtraInfo"))

print()
print("empty EnglishName:", sum(1 for f in places["features"] if not f["properties"].get("EnglishName")))
print("empty ExtraInfo:", sum(1 for f in places["features"] if not f["properties"].get("ExtraInfo")))
print("empty PopupInfo:", sum(1 for f in places["features"] if not f["properties"].get("PopupInfo")))
print("FolderPath values:", set(f["properties"].get("FolderPath") for f in places["features"]))
print("SymbolID values:", sorted(set(f["properties"].get("SymbolID") for f in places["features"])))
print("LabelID values:", collections.Counter(f["properties"].get("LabelID") for f in places["features"]))

print()
print("=== COORDINATE DUPLICATES ===")
coord_map = collections.defaultdict(list)
for feat in places["features"]:
    coord_map[tuple(feat["geometry"]["coordinates"])].append(
        (feat["properties"]["OBJECTID"], feat["properties"]["Name"])
    )
for coord, items in coord_map.items():
    if len(items) > 1:
        print(coord, items)
