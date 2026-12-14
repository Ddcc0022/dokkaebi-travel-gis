# -*- coding: utf-8 -*-
"""Tai ban do Nha Trang (Google Maps tiles) lam cache offline va tao anh nen ban do cho frmBanDo."""
import os, math, time, urllib.request
from PIL import Image

PI = math.pi


def latlng_to_tile_float(lat, lng, z):
    n = 2.0 ** z
    tx = (lng + 180.0) / 360.0 * n
    r = math.radians(lat)
    ty = (1.0 - math.log(math.tan(r) + 1.0 / math.cos(r)) / PI) / 2.0 * n
    return tx, ty


def tile_url(z, x, y, lyrs="m"):
    s = (x + y) % 4
    return f"https://mt{s}.google.com/vt/lyrs={lyrs}&hl=vi&x={x}&y={y}&z={z}"


def fetch_tile(z, x, y, tiles_dir, lyrs="m"):
    out = os.path.join(tiles_dir, str(z), str(x), f"{y}.png")
    if os.path.exists(out) and os.path.getsize(out) > 200:
        return out
    os.makedirs(os.path.dirname(out), exist_ok=True)
    req = urllib.request.Request(
        tile_url(z, x, y, lyrs=lyrs),
        headers={"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"}
    )
    with urllib.request.urlopen(req, timeout=15) as resp:
        data = resp.read()
    with open(out, "wb") as f:
        f.write(data)
    return out


def build_stitched_map(tiles_dir, z, lat_min, lat_max, lng_min, lng_max, out_path, target_ratio=16.4 / 11.4, lyrs="m"):
    """Ghep cac tile quanh vung Nha Trang va cat dung ty le target_ratio, tra ve (tx0, tx1, ty0, ty1) o zoom z."""
    tx0, ty1 = latlng_to_tile_float(lat_min, lng_min, z)
    tx1, ty0 = latlng_to_tile_float(lat_max, lng_max, z)

    # Mo rong tam de khop ty le target_ratio (W / H)
    cx = (tx0 + tx1) / 2.0
    cy = (ty0 + ty1) / 2.0
    w_t = tx1 - tx0
    h_t = ty1 - ty0
    if w_t / h_t < target_ratio:
        w_t = h_t * target_ratio
    else:
        h_t = w_t / target_ratio
    tx0, tx1 = cx - w_t / 2.0, cx + w_t / 2.0
    ty0, ty1 = cy - h_t / 2.0, cy + h_t / 2.0

    ix0, ix1 = int(math.floor(tx0)), int(math.floor(tx1))
    iy0, iy1 = int(math.floor(ty0)), int(math.floor(ty1))

    canvas = Image.new("RGB", ((ix1 - ix0 + 1) * 256, (iy1 - iy0 + 1) * 256), (230, 240, 248))
    for x in range(ix0, ix1 + 1):
        for y in range(iy0, iy1 + 1):
            tp = fetch_tile(z, x, y, tiles_dir, lyrs=lyrs)
            im = Image.open(tp).convert("RGB")
            canvas.paste(im, ((x - ix0) * 256, (y - iy0) * 256))

    px0 = int(round((tx0 - ix0) * 256))
    py0 = int(round((ty0 - iy0) * 256))
    px1 = int(round((tx1 - ix0) * 256))
    py1 = int(round((ty1 - iy0) * 256))
    cropped = canvas.crop((px0, py0, px1, py1))
    final_w = 1312
    final_h = int(round(final_w / target_ratio))
    cropped = cropped.resize((final_w, final_h), Image.Resampling.LANCZOS)
    if out_path.lower().endswith(".jpg") or out_path.lower().endswith(".jpeg"):
        cropped.save(out_path, "JPEG", quality=84, optimize=True)
    else:
        cropped.save(out_path, "PNG", optimize=True)
    return z, tx0, tx1, ty0, ty1


def prepare_all_map_assets(assets_dir):
    tiles_dir = os.path.join(assets_dir, "tiles")
    tiles_sat_dir = os.path.join(assets_dir, "tiles_sat")
    # 1. Cache tiles z=11..14 cho toan khu vuc Nha Trang (dung cho ca che do offline tren trinh duyet)
    for z in [11, 12, 13, 14]:
        tx0, ty1 = latlng_to_tile_float(12.14, 109.15, z)
        tx1, ty0 = latlng_to_tile_float(12.36, 109.32, z)
        for x in range(int(math.floor(tx0)), int(math.floor(tx1)) + 1):
            for y in range(int(math.floor(ty0)), int(math.floor(ty1)) + 1):
                fetch_tile(z, x, y, tiles_dir, lyrs="m")

    # 2. Tao 3 anh ban do ghep net cho Form frmBanDo ben trong Access (ty le 16.4 : 11.4)
    full_info = build_stitched_map(tiles_dir, 13, 12.155, 12.350, 109.160, 109.315,
                                   os.path.join(assets_dir, "nhatrang_full.png"), lyrs="m")
    center_info = build_stitched_map(tiles_dir, 14, 12.195, 12.305, 109.165, 109.260,
                                     os.path.join(assets_dir, "nhatrang_center.png"), lyrs="m")
    build_stitched_map(tiles_sat_dir, 13, 12.155, 12.350, 109.160, 109.315,
                       os.path.join(assets_dir, "nhatrang_sat.jpg"), lyrs="y")
    return full_info, center_info


if __name__ == "__main__":
    f_info, c_info = prepare_all_map_assets(r"d:\prjBtnhom\assets")
    print("Full map bounds:", f_info)
    print("Center map bounds:", c_info)
