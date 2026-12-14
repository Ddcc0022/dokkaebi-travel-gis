# -*- coding: utf-8 -*-
"""Generate Nha Trang real road & sea routing graph (nt_road_network.json) from OSRM + port corridors."""
import json
import math
import os
import time
import urllib.request

OUT_PATH = os.path.join(os.path.dirname(__file__), "nt_road_network.json")

NODES = {
    # Coastal corridor south -> north (Tran Phu -> Cau Tran Phu -> Pham Van Dong)
    "PORT_VIN": {"name": "Ga Cáp treo Vinpearl (Cầu Đá)", "lat": 12.2016, "lng": 109.2159, "kind": "port"},
    "BAODAI": {"name": "Khu biệt thự Bảo Đại (Cầu Đá)", "lat": 12.2028, "lng": 109.2178, "kind": "road"},
    "PORT_CAUDA": {"name": "Cảng Du lịch Cầu Đá", "lat": 12.2066, "lng": 109.2155, "kind": "port"},
    "TP_HAIDUONG": {"name": "Viện Hải dương học (Cầu Đá)", "lat": 12.2075, "lng": 109.2144, "kind": "road"},
    "TP_HAISAN": {"name": "Đầu đường Cầu Đá - Trần Phú", "lat": 12.2102, "lng": 109.2118, "kind": "road"},
    "TP_ANVIEN": {"name": "Trần Phú - An Viên / Phước Long", "lat": 12.2160, "lng": 109.2055, "kind": "road"},
    "TP_SAIL": {"name": "Trần Phú - Hoàng Diệu (Sailing Club)", "lat": 12.2335, "lng": 109.1988, "kind": "road"},
    "TP_NTMK": {"name": "Trần Phú - Nguyễn Thị Minh Khai", "lat": 12.2386, "lng": 109.1972, "kind": "road"},
    "TP_QT24": {"name": "Quảng trường 2/4 (Trần Phú)", "lat": 12.2422, "lng": 109.1967, "kind": "road"},
    "TP_LTT": {"name": "Trần Phú - Lê Thánh Tôn", "lat": 12.2435, "lng": 109.1962, "kind": "road"},
    "TP_SHER": {"name": "Trần Phú - Pasteur (Sheraton)", "lat": 12.2448, "lng": 109.1959, "kind": "road"},
    "TP_YERSIN": {"name": "Trần Phú - Yersin (Bảo tàng Yersin)", "lat": 12.2480, "lng": 109.1963, "kind": "road"},
    "TP_CAUTR": {"name": "Đầu nam Cầu Trần Phú", "lat": 12.2562, "lng": 109.1958, "kind": "road"},
    "CAU_TP_BAC": {"name": "Đầu bắc Cầu Trần Phú (Cù Lao - Xóm Cồn)", "lat": 12.2620, "lng": 109.1992, "kind": "road"},
    "PVD_HC": {"name": "Phạm Văn Đồng - Nguyễn Đình Chiểu (Hòn Chồng)", "lat": 12.2720, "lng": 109.2044, "kind": "road"},
    "PVD_BAITIEN": {"name": "Đường Phạm Văn Đồng (Bãi Tiên)", "lat": 12.2994, "lng": 109.2116, "kind": "road"},
    "DOCLET_VL": {"name": "Quốc lộ 1A (Vĩnh Lương)", "lat": 12.3418, "lng": 109.2145, "kind": "road"},

    # Inner city grid
    "HV_GAL": {"name": "Hùng Vương - Nguyễn Thị Minh Khai", "lat": 12.2392, "lng": 109.1945, "kind": "road"},
    "THT_VP": {"name": "Tô Hiến Thành - Nguyễn Thị Minh Khai", "lat": 12.2405, "lng": 109.1925, "kind": "road"},
    "NGT_BS": {"name": "Ngô Gia Tự - Hồng Bàng", "lat": 12.2408, "lng": 109.1892, "kind": "road"},
    "LTT_CHODAM": {"name": "Lê Thánh Tôn - Hùng Vương", "lat": 12.2442, "lng": 109.1932, "kind": "road"},
    "TN_NTMK": {"name": "Ngã 6 Nhà thờ Núi (Thái Nguyên - Lê Thánh Tôn)", "lat": 12.2468, "lng": 109.1889, "kind": "road"},
    "LO_QT": {"name": "Quang Trung - Lãn Ông (Chợ Đầm Nam)", "lat": 12.2522, "lng": 109.1922, "kind": "road"},
    "PBC_DAM": {"name": "Phan Bội Châu - Chợ Đầm", "lat": 12.2545, "lng": 109.1917, "kind": "road"},
    "NBK_LAC": {"name": "Nguyễn Bỉnh Khiêm - Lê Lợi", "lat": 12.2535, "lng": 109.1936, "kind": "road"},
    "LONGSON": {"name": "Đường 23/10 (Chùa Long Sơn)", "lat": 12.2506, "lng": 109.1806, "kind": "road"},
    "NGH_2310": {"name": "Nút giao Ngọc Hội (Đường 23/10)", "lat": 12.2545, "lng": 109.1665, "kind": "road"},
    "MALI_24": {"name": "Đầu nam Cầu Xóm Bóng - Hai Tháng Tư", "lat": 12.2602, "lng": 109.1924, "kind": "road"},

    # North of Cai River
    "PONAGAR": {"name": "Hai Tháng Tư - Tháp Bà Ponagar", "lat": 12.2654, "lng": 109.1951, "kind": "road"},
    "ND_TAMBUN": {"name": "Ngô Đến - Suối khoáng nóng Tháp Bà", "lat": 12.2681, "lng": 109.1899, "kind": "road"},
    "IRESORT": {"name": "Đường Xuân Ngọc - I-Resort Vĩnh Ngọc", "lat": 12.2921, "lng": 109.1715, "kind": "road"},
    "CAU_VINHNGOC": {"name": "Lương Định Của - Vĩnh Ngọc", "lat": 12.2750, "lng": 109.1715, "kind": "road"},

    # Offshore Islands (reachable only via sea or cable car edges)
    "ISL_HONTAM": {"name": "Đảo Hòn Tằm (Vịnh Nha Trang)", "lat": 12.1792, "lng": 109.2542, "kind": "island"},
    "ISL_HONMUN": {"name": "Đảo Hòn Mun (Vịnh Nha Trang)", "lat": 12.1676, "lng": 109.3011, "kind": "island"},
    "ISL_HONTRE": {"name": "VinWonders Nha Trang (Đảo Hòn Tre)", "lat": 12.2183, "lng": 109.2420, "kind": "island"},
}

ROAD_EDGES = [
    ("PORT_VIN", "BAODAI", "Đường Cầu Đá"),
    ("BAODAI", "PORT_CAUDA", "Đường Cầu Đá"),
    ("PORT_CAUDA", "TP_HAIDUONG", "Đường Cầu Đá"),
    ("TP_HAIDUONG", "TP_HAISAN", "Đường Trần Phú"),
    ("TP_HAISAN", "TP_ANVIEN", "Đường Trần Phú"),
    ("TP_ANVIEN", "TP_SAIL", "Đường Trần Phú"),
    ("TP_SAIL", "TP_NTMK", "Đường Trần Phú"),
    ("TP_NTMK", "TP_QT24", "Đường Trần Phú"),
    ("TP_QT24", "TP_LTT", "Đường Trần Phú"),
    ("TP_LTT", "TP_SHER", "Đường Trần Phú"),
    ("TP_SHER", "TP_YERSIN", "Đường Trần Phú"),
    ("TP_YERSIN", "TP_CAUTR", "Đường Trần Phú"),
    ("TP_CAUTR", "CAU_TP_BAC", "Cầu Trần Phú"),
    ("CAU_TP_BAC", "PVD_HC", "Đường Phạm Văn Đồng"),
    ("PVD_HC", "PVD_BAITIEN", "Đường Phạm Văn Đồng"),
    ("PVD_BAITIEN", "DOCLET_VL", "Đường Phạm Văn Đồng - QL1A"),

    ("TP_NTMK", "HV_GAL", "Đường Nguyễn Thị Minh Khai"),
    ("HV_GAL", "THT_VP", "Đường Nguyễn Thị Minh Khai"),
    ("THT_VP", "NGT_BS", "Tô Hiến Thành - Ngô Gia Tự"),
    ("TP_LTT", "LTT_CHODAM", "Đường Lê Thánh Tôn"),
    ("LTT_CHODAM", "HV_GAL", "Đường Hùng Vương"),
    ("LTT_CHODAM", "THT_VP", "Đường Tô Hiến Thành"),
    ("LTT_CHODAM", "TN_NTMK", "Đường Lê Thánh Tôn"),
    ("NGT_BS", "TN_NTMK", "Đường Hồng Bàng - Thái Nguyên"),
    ("TN_NTMK", "LONGSON", "Đường Thái Nguyên - 23 Tháng 10"),
    ("LONGSON", "NGH_2310", "Đường 23 Tháng 10"),
    ("TN_NTMK", "LO_QT", "Đường Quang Trung"),
    ("LO_QT", "PBC_DAM", "Đường Phan Bội Châu"),
    ("LO_QT", "NBK_LAC", "Lãn Ông - Nguyễn Bỉnh Khiêm"),
    ("NBK_LAC", "TP_YERSIN", "Đường Pasteur - Nguyễn Bỉnh Khiêm"),
    ("NBK_LAC", "TP_CAUTR", "Đường Trần Phú"),
    ("PBC_DAM", "MALI_24", "Đường Hai Tháng Tư"),

    ("MALI_24", "PONAGAR", "Cầu Xóm Bóng - Hai Tháng Tư"),
    ("CAU_TP_BAC", "PONAGAR", "Đường Tháp Bà (Xóm Cồn)"),
    ("PONAGAR", "PVD_HC", "Đường Tháp Bà - Phạm Văn Đồng"),
    ("PONAGAR", "ND_TAMBUN", "Đường Hai Tháng Tư - Ngô Đến"),
    ("PONAGAR", "IRESORT", "Đường Hai Tháng Tư - Xuân Ngọc"),
    ("ND_TAMBUN", "IRESORT", "Đường Ngô Đến - Xuân Ngọc"),
    ("LONGSON", "CAU_VINHNGOC", "Đường Hương Lộ Ngọc Hiệp - Lương Định Của"),
    ("NGH_2310", "CAU_VINHNGOC", "Đường Vành đai Ngọc Hội - Vĩnh Ngọc"),
    ("CAU_VINHNGOC", "IRESORT", "Đường Xuân Ngọc"),
    ("IRESORT", "DOCLET_VL", "Đường Hai Tháng Tư - Quốc lộ 1A"),
]

WATER_EDGES = [
    ("PORT_CAUDA", "ISL_HONTAM", "Tàu thủy / Cano Vịnh Nha Trang", "sea", [
        [12.2066, 109.2155], [12.1965, 109.2280], [12.1865, 109.2420], [12.1792, 109.2542]
    ]),
    ("ISL_HONTAM", "ISL_HONMUN", "Tàu thủy / Cano Hòn Tằm - Hòn Mun", "sea", [
        [12.1792, 109.2542], [12.1745, 109.2720], [12.1705, 109.2880], [12.1676, 109.3011]
    ]),
    ("PORT_CAUDA", "ISL_HONMUN", "Tàu thủy / Cano Vịnh Nha Trang", "sea", [
        [12.2066, 109.2155], [12.1945, 109.2400], [12.1810, 109.2720], [12.1676, 109.3011]
    ]),
    ("PORT_VIN", "ISL_HONTRE", "Cáp treo vượt biển / Tàu cao tốc Vinpearl", "cable", [
        [12.2016, 109.2159], [12.2072, 109.2248], [12.2128, 109.2336], [12.2183, 109.2420]
    ]),
]


def haversine(lat1, lng1, lat2, lng2):
    R = 6371.0
    dlat = math.radians(lat2 - lat1)
    dlng = math.radians(lng2 - lng1)
    a = math.sin(dlat / 2) ** 2 + math.cos(math.radians(lat1)) * math.cos(math.radians(lat2)) * math.sin(dlng / 2) ** 2
    return R * 2 * math.atan2(math.sqrt(min(1.0, a)), math.sqrt(max(0.0, 1.0 - a)))


def poly_dist(pts):
    return round(sum(haversine(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]) for i in range(len(pts) - 1)), 3)


def dp_simplify(pts, eps=0.00016):
    if len(pts) <= 2:
        return pts
    lat1, lng1 = pts[0]
    lat2, lng2 = pts[-1]
    dx = lng2 - lng1
    dy = lat2 - lat1
    denom = math.hypot(dx, dy)
    best_d = -1.0
    best_i = 0
    for i in range(1, len(pts) - 1):
        lat0, lng0 = pts[i]
        d = math.hypot(lng0 - lng1, lat0 - lat1) if denom == 0 else abs(dy * lng0 - dx * lat0 + lng2 * lat1 - lat2 * lng1) / denom
        if d > best_d:
            best_d = d
            best_i = i
    if best_d > eps:
        left = dp_simplify(pts[: best_i + 1], eps)
        right = dp_simplify(pts[best_i:], eps)
        return left[:-1] + right
    return [pts[0], pts[-1]]


def fetch_osrm(lat1, lng1, lat2, lng2, profile="driving"):
    url = f"https://router.project-osrm.org/route/v1/{profile}/{lng1},{lat1};{lng2},{lat2}?overview=full&geometries=geojson"
    req = urllib.request.Request(url, headers={"User-Agent": "DokkaebiTravelBuild/1.0"})
    with urllib.request.urlopen(req, timeout=8) as r:
        data = json.loads(r.read().decode("utf-8"))
    if not data.get("routes"):
        return None, 9999.0
    rt = data["routes"][0]
    coords = [[round(c[1], 5), round(c[0], 5)] for c in rt["geometry"]["coordinates"]]
    pts = dp_simplify(coords, eps=0.00015)
    return pts, poly_dist(pts)


def best_road_geom(nu, nv):
    s_km = haversine(nu["lat"], nu["lng"], nv["lat"], nv["lng"])
    candidates = []
    for prof, rev in [("driving", False), ("driving", True)]:
        try:
            a, b = (nv, nu) if rev else (nu, nv)
            pts, d = fetch_osrm(a["lat"], a["lng"], b["lat"], b["lng"], prof)
            if pts:
                if rev:
                    pts = list(reversed(pts))
                candidates.append((d, pts))
            time.sleep(0.05)
        except Exception:
            pass
    best_d, best_pts = min(candidates, key=lambda x: x[0]) if candidates else (9999.0, None)
    # If one-way car restriction created a >1.7x U-turn detour on a short urban edge, fetch bidirectional street geometry via walking centerline
    if best_d > max(0.32, s_km * 1.75):
        try:
            fpts, fd = fetch_osrm(nu["lat"], nu["lng"], nv["lat"], nv["lng"], "foot")
            if fpts and fd < best_d:
                best_d, best_pts = fd, fpts
        except Exception:
            pass
    if not best_pts:
        best_pts = [[round(nu["lat"], 5), round(nu["lng"], 5)], [round(nv["lat"], 5), round(nv["lng"], 5)]]
    best_pts[0] = [round(nu["lat"], 5), round(nu["lng"], 5)]
    best_pts[-1] = [round(nv["lat"], 5), round(nv["lng"], 5)]
    return best_pts, poly_dist(best_pts)


def main():
    edges = []
    for u, v, street in ROAD_EDGES:
        nu, nv = NODES[u], NODES[v]
        pts, dkm = best_road_geom(nu, nv)
        s_km = round(haversine(nu["lat"], nu["lng"], nv["lat"], nv["lng"]), 3)
        edges.append({"u": u, "v": v, "kind": "road", "street": street, "km": dkm, "pts": pts})
        print(f"Road {u} <-> {v}: {len(pts)} pts, {dkm} km (straight {s_km} km) [{street}]")

    for u, v, street, kind, pts in WATER_EDGES:
        dkm = poly_dist(pts)
        edges.append({"u": u, "v": v, "kind": kind, "street": street, "km": dkm, "pts": pts})
        print(f"{kind.title()} {u} <-> {v}: {len(pts)} pts, {dkm} km [{street}]")

    out = {"nodes": NODES, "edges": edges}
    with open(OUT_PATH, "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, separators=(",", ":"))
    print(f"Wrote {OUT_PATH}: {len(NODES)} nodes, {len(edges)} edges, {os.path.getsize(OUT_PATH)} bytes")


if __name__ == "__main__":
    main()
