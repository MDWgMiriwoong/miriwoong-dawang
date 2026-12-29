# Export Miriwoong_Waterbodies from the local file geodatabase to WGS 84 GeoJSON.
# Does not modify the original supplied GeoJSON files.
import json
import os

import arcpy

gdb = r"C:\Users\joshu\Desktop\Miriwoong_map_folder\Miriwoong map\Miriwoong map.gdb"
fc = os.path.join(gdb, "Miriwoong_Waterbodies")
out_dir = r"C:\Users\joshu\Desktop\Miriwoong_map_folder\miriwoong-atlas\data\source"
os.makedirs(out_dir, exist_ok=True)
out_path = os.path.join(out_dir, "waterbodies_from_gdb.geojson")

sr_wgs84 = arcpy.SpatialReference(4326)
features = []
fields = ["OBJECTID", "Name", "Perennial", "WStorName", "SHAPE@"]

with arcpy.da.SearchCursor(fc, fields) as cursor:
    for objectid, name, perennial, wstor_name, shape in cursor:
        projected = shape.projectAs(sr_wgs84)
        geometry = projected.__geo_interface__
        features.append(
            {
                "type": "Feature",
                "id": int(objectid),
                "geometry": geometry,
                "properties": {
                    "OBJECTID": int(objectid),
                    "Name": name,
                    "Perennial": perennial,
                    "WStorName": wstor_name,
                },
            }
        )
        print("OBJECTID", objectid)
        print("Name", name)
        print("geom_type", geometry.get("type"))
        print("extent", projected.extent.XMin, projected.extent.YMin, projected.extent.XMax, projected.extent.YMax)
        print("parts", projected.partCount, "points", projected.pointCount)
        print("sr", projected.spatialReference.name, projected.spatialReference.factoryCode)

collection = {"type": "FeatureCollection", "features": features}
with open(out_path, "w", encoding="utf-8") as f:
    json.dump(collection, f, ensure_ascii=False)
print("wrote", out_path, "size", os.path.getsize(out_path), "features", len(features))
