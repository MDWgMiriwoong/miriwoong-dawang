# Run with ArcGIS Pro Python.
import arcpy
import os

gdb = r"C:\Users\joshu\Desktop\Miriwoong_map_folder\Miriwoong map\Miriwoong map.gdb"
arcpy.env.workspace = gdb

print("workspace:", gdb)
print("feature classes:", arcpy.ListFeatureClasses())
print("datasets:", arcpy.ListDatasets())
print("tables:", arcpy.ListTables())

for fc in arcpy.ListFeatureClasses() or []:
    desc = arcpy.Describe(fc)
    print("=" * 80)
    print("FC:", fc)
    print("  shapeType:", desc.shapeType)
    print("  spatialReference:", desc.spatialReference.name, desc.spatialReference.factoryCode)
    print("  extent:", desc.extent.XMin, desc.extent.YMin, desc.extent.XMax, desc.extent.YMax)
    print("  count:", int(arcpy.management.GetCount(fc)[0]))
    fields = [(f.name, f.type, f.length) for f in arcpy.ListFields(fc)]
    print("  fields:", fields)
    # sample first 3 rows of non-geometry fields
    names = [f.name for f in arcpy.ListFields(fc) if f.type not in ("Geometry", "Blob")]
    with arcpy.da.SearchCursor(fc, names) as cur:
        for i, row in enumerate(cur):
            if i >= 3:
                break
            print("  sample:", dict(zip(names, row)))
