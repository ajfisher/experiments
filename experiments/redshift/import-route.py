"""Convert one full-resolution OSRM GeoJSON route to local metres, east/north."""
import json
import math
import sys

with open(sys.argv[1]) as source:
    route = json.load(source)["routes"][0]
coords = route["geometry"]["coordinates"]
lon, lat = coords[0]
east = round(111320 * math.cos(math.radians(lat)) / 100) * 100
points = [((x - lon) * east, (y - lat) * 111000) for x, y in coords]
distance = [0.0]
for a, b in zip(points, points[1:]):
    distance.append(distance[-1] + math.dist(a, b))
scale = route["distance"] / distance[-1]
print("// © OpenStreetMap contributors, ODbL 1.0. Route via OSRM. See README.md.")
print(f"// [distance, east, north] in metres from ({lon}, {lat}).")
print("const centreline = [")
for d, (x, z) in zip(distance, points):
    print(f"  [{d * scale:.1f}, {x:.1f}, {z:.1f}],")
print("];")
print("if (typeof module === 'object') module.exports = centreline;")
