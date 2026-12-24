"""Build the YSSY visual basemap from the open ESA WorldCover Sentinel-2 composite.

Uses only the Sydney windows of the source COGs. No NSW imagery is stored.
Run separately from dist, only when making a new set of world assets.
"""
import io
import math
from pathlib import Path
import struct

import numpy as np
from PIL import Image
import rasterio
from rasterio.transform import from_bounds
from rasterio.warp import reproject, transform_bounds, Resampling
from rasterio.windows import from_bounds as window

OUTPUT = Path(__file__).resolve().parents[3] / '.local/yssy/input/base'
SOURCE = 'https://esa-worldcover-s2.s3.eu-central-1.amazonaws.com/rgbnir/2021'
HALF = math.pi * 6378137
# Top-left web Mercator tile and square width. The scene has five z11 roots per axis.
GRIDS = {11: (1882, 1227, 5), 12: (3764, 2454, 10), 13: (7530, 4912, 12), 14: (15064, 9828, 16)}


def render(z):
    x, y, n = GRIDS[z]
    side = n * 256
    step = 2 * HALF / (1 << z)
    bounds = (x * step - HALF, HALF - (y + n) * step,
              (x + n) * step - HALF, HALF - y * step)
    target = from_bounds(*bounds, side, side)
    west, south, east, north = transform_bounds('EPSG:3857', 'EPSG:4326', *bounds)
    rgb = np.zeros((3, side, side), dtype=np.uint16)
    for lat in range(math.floor(south), math.ceil(north)):
        for lon in range(math.floor(west), math.ceil(east)):
            grid = f'S{-lat:02}E{lon:03}'
            url = f'{SOURCE}/{grid[:3]}/ESA_WorldCover_10m_2021_v200_{grid}_S2RGBNIR.tif'
            print(f'Zoom {z}, reading {grid}', flush=True)
            with rasterio.open(url) as ds:
                # Sample the appropriate overview for each level, in geographic coordinates.
                region = window(max(lon, west), max(lat, south), min(lon+1, east),
                                min(lat+1, north), ds.transform)
                scale = 2 ** (14 - z)
                h, w = math.ceil(region.height/scale), math.ceil(region.width/scale)
                part = ds.read((1, 2, 3), window=region, out_shape=(3, h, w),
                               resampling=Resampling.bilinear)
                transform = ds.window_transform(region) * rasterio.Affine.scale(region.width/w, region.height/h)
                reproject(part, rgb, src_transform=transform, src_crs=ds.crs, src_nodata=0,
                          dst_crs='EPSG:3857', dst_transform=target, init_dest_nodata=False,
                          resampling=Resampling.bilinear, num_threads=1)
    if np.count_nonzero(rgb[0]) < side * side * .3:
        raise ValueError('Insufficient satellite coverage')
    # RGB reflectance is stored in ten-thousandths. Apply a display curve per band.
    out = np.empty((side, side, 3), dtype=np.uint8)
    for i in range(3):
        out[:, :, i] = 255 * np.sqrt(np.clip(rgb[i].astype('float32') / 3600, 0, 1))
    return Image.fromarray(out)


def pack(z, image):
    x, y, n = GRIDS[z]
    data = io.BytesIO()
    # Four uint32 values then one byte offset per tile, plus the end offset.
    data.write(struct.pack('<4I', x, y, n, n))
    data.write(bytes(4 * (n*n + 1)))
    offsets = []
    for j in range(n):
        for i in range(n):
            offsets.append(data.tell())
            tile = image.crop((i*256, j*256, (i+1)*256, (j+1)*256))
            tile.save(data, format='JPEG', quality=85)
    offsets.append(data.tell())
    data.seek(16)
    data.write(struct.pack(f'<{len(offsets)}I', *offsets))
    dest = OUTPUT / f'{z}.bin'
    dest.write_bytes(data.getbuffer())
    print(f'{dest.name} covers {n*n} tiles in {dest.stat().st_size:,} bytes', flush=True)


if __name__ == '__main__':
    OUTPUT.mkdir(parents=True, exist_ok=True)
    with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR', GDAL_NUM_THREADS='1',
                      GDAL_CACHEMAX=64*1024*1024, GDAL_HTTP_TIMEOUT='30', GDAL_HTTP_MAX_RETRY='2'):
        for zoom in GRIDS:
            if not (OUTPUT / f'{zoom}.bin').exists():
                pack(zoom, render(zoom))
