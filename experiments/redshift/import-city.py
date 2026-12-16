"""Bake Vicmap Transport road traces and City of Melbourne building massing.
See README.md for the CC BY 4.0 data sources and selection parameters.
"""
import json
import math
from pathlib import Path

def metres(point):
    x, y = point
    return (round((x - 144.970791)*88000), round((y + 37.835025)*111000))

def streets():
    features = json.loads(Path("build/network.geojson").read_text())
    assert not features.get("properties", {}).get("exceededTransferLimit")
    roads = {}
    for feature in features["features"]:
        data = feature["properties"]
        name = data["ezi_road_name"]
        line = list(map(metres,feature["geometry"]["coordinates"]))
        if data["direction_code"] == "R":
            line.reverse()
        group = roads.setdefault((name,data["class_code"]),[])
        # Join adjacent segments of the same named road in travel direction.
        for part in group[:]:
            if part[-1] == line[0]:
                line = part + line[1:]
            elif line[-1] == part[0]:
                line = line + part[1:]
            else:
                continue
            group.remove(part)
        group.append(line)
    return roads


def thin(line, gap):
    result = [line[0]]
    for point in line[1:-1]:
        if math.dist(point, result[-1]) >= gap and math.dist(point, line[-1]) >= gap * .5:
            result.append(point)
    return result + [line[-1]]


def length(line):
    return sum(map(math.dist, line, line[1:]))


def transport():
    roads = streets()
    ground = []
    for (name, code), lines in sorted(roads.items()):
        if code <= 1 or 'RAMP' in name or name == 'INGLES STREET':
            continue
        for line in lines:
            line = [pt for pt in line if -4500 < pt[0] < 200 and -100 < pt[1] < 1260]
            if length(line) > 45:
                ground.append(thin(line, 18))
    links = {}
    for key, name in [('todd','WEST GATE OUT-WEST GATE OUT RAMP'),
                      ('feeder','WEST GATE IN-CITYLINK OUT RAMP'),
                      ('out','CITYLINK IN-WEST GATE OUT RAMP'),
                      ('in','CITYLINK IN-WEST GATE IN RAMP')]:
        line = max(roads[name, 0], key=length)
        links[key] = thin(line, 35)
    return ground, links


def buildings():
    # Collapse overlapping roof polygons to a single skyline silhouette.
    best = {}
    for row in json.loads(Path('build/southbank.json').read_text()):
        shape = row['geo_shape']['geometry']
        polygons = shape['coordinates'] if shape['type'] == 'MultiPolygon' else [shape['coordinates']]
        ring = [point for polygon in polygons for point in polygon[0]]
        xs, zs = zip(*map(metres, ring))
        x, z = (min(xs)+max(xs))//2, (min(zs)+max(zs))//2
        w, l = max(xs)-min(xs), max(zs)-min(zs)
        h = round(row['structure_extrusion'])
        if w < 8 or l < 8 or z > 3600 or not -3300 < x < 600:
            continue
        if z > 1800 and h < 55:
            continue
        if any(math.hypot(x-a, z-b) < radius for a,b,radius in [
                (-606,1320,50), (-550,1490,45), (-96,2310,50),
                (-217,1637,50), (-2047,2060,150), (-2918,2570,70)]):
            continue
        # The axis-aligned boxes need space for the widened arcade roads.
        if z < 1100 and (abs(z+x*1.22+130) < 110 or
                         abs(z-max(740, 440-.23*x)) < 100 and x < -600):
            continue
        key = row['structure_id']
        rank = (h, w*l)
        if key not in best or rank > best[key][0]:
            best[key] = rank, [x,z,h,min(86,round(.81*w)),min(86,round(.81*l))]
    return sorted(box for _, box in best.values())


if __name__ == '__main__':
    ground, links = transport()
    blocks = buildings()
    print(len(ground), 'streets,', len(blocks), 'buildings,', len(links), 'ramps')
    def rows(items):
        return "[\n    " + ",\n    ".join(map(json.dumps, items)) + "\n  ]"

    data = (f"  streets: {rows(ground)},\n"
            f"  blocks: {rows(blocks)},\n"
            f"  ramps: {json.dumps(links)},\n")
    Path('src/melbourne.js').write_text(
        '// Adapted from Vicmap Transport © State of Victoria and 2023 Building Footprints\n'
        '// © City of Melbourne. CC BY 4.0 https://creativecommons.org/licenses/by/4.0/\n'
        '// Local metres, simplified by import-city.py. See README.md for source URLs.\n'
        'const melbourne = {\n' + data + '};\n')
