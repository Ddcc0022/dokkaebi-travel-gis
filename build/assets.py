# -*- coding: utf-8 -*-
"""Sinh anh banner dang nhap va logo Maritime Studio cho he thong Dokkaebi Travel bang Pillow."""
import os
from PIL import Image, ImageDraw, ImageFont


def _font(size, bold=False):
    names = ["segoeuib.ttf", "arialbd.ttf"] if bold else ["segoeui.ttf", "arial.ttf"]
    for n in names:
        p = os.path.join(r"C:\Windows\Fonts", n)
        if os.path.exists(p):
            return ImageFont.truetype(p, size)
    return ImageFont.load_default()


def _lerp_color(c1, c2, t):
    return tuple(int(c1[i] + (c2[i] - c1[i]) * t) for i in range(3))


def make_assets(out_dir):
    os.makedirs(out_dir, exist_ok=True)
    logo_path = os.path.join(out_dir, "logo.png")
    banner_path = os.path.join(out_dir, "login_banner.png")

    navy = (11, 37, 69)      # #0B2545
    azure = (2, 132, 199)    # #0284C7
    teal = (13, 148, 136)    # #0D9488
    amber = (245, 158, 11)   # #F59E0B
    amber_hi = (253, 224, 71)

    # 1. Logo 180x180 (Maritime Studio)
    S = 180
    img = Image.new("RGBA", (S, S), navy + (255,))
    d = ImageDraw.Draw(img)
    for y in range(S):
        t = y / float(S - 1)
        col = _lerp_color(navy, azure, t * 0.75) if t < 0.65 else _lerp_color(azure, teal, (t - 0.65) / 0.35)
        d.line([(0, y), (S, y)], fill=col + (255,))
    # Vien bo goc mau ho phach (Amber)
    d.rounded_rectangle([6, 6, S - 7, S - 7], radius=28, outline=amber + (255,), width=5)
    # Song bien Nha Trang cach dieu phia duoi
    d.pieslice([14, 98, S - 14, S + 28], 180, 360, fill=teal + (255,))
    d.arc([24, 112, S - 24, S + 18], 195, 345, fill=(224, 242, 254, 210), width=3)
    # Map pin mau Amber o trung tam
    cx, cy = S // 2, 74
    r = 33
    d.polygon([(cx - 24, cy + 16), (cx + 24, cy + 16), (cx, cy + 64)], fill=amber + (255,))
    d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=amber + (255,))
    d.ellipse([cx - 15, cy - 15, cx + 15, cy + 15], fill=(255, 255, 255, 255))
    d.ellipse([cx - 7, cy - 7, cx + 7, cy + 7], fill=navy + (255,))
    # Sung nho Dokkaebi than thien tren dinh pin
    d.polygon([(cx - 18, cy - 28), (cx - 8, cy - 26), (cx - 22, cy - 46)], fill=amber_hi + (255,))
    d.polygon([(cx + 18, cy - 28), (cx + 8, cy - 26), (cx + 22, cy - 46)], fill=amber_hi + (255,))
    img.convert("RGB").save(logo_path, "PNG")

    # 1b. Windows multi-size .ico (transparent rounded corners)
    ico_path = os.path.join(out_dir, "dokkaebi.ico")
    ico_base = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    mask = Image.new("L", (S, S), 0)
    ImageDraw.Draw(mask).rounded_rectangle([6, 6, S - 7, S - 7], radius=28, fill=255)
    ico_base.paste(img, (0, 0), mask)
    ico_256 = ico_base.resize((256, 256), Image.LANCZOS)
    ico_256.save(ico_path, format="ICO", sizes=[(16, 16), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)])

    # 2. Login Banner 520x620 (Ocean Navy -> Azure -> Teal gradient)
    W, H = 520, 620
    b = Image.new("RGB", (W, H), navy)
    bd = ImageDraw.Draw(b)
    for y in range(H):
        t = y / float(H - 1)
        if t < 0.56:
            col = _lerp_color(navy, azure, t / 0.56)
        else:
            col = _lerp_color(azure, teal, (t - 0.56) / 0.44)
        bd.line([(0, y), (W, y)], fill=col)

    # Luoi toa do GIS mo o nen tren
    for gx in range(40, W, 80):
        bd.line([(gx, 0), (gx, 345)], fill=(20, 72, 120), width=1)
    for gy in range(40, 345, 70):
        bd.line([(0, gy), (W, gy)], fill=(20, 72, 120), width=1)

    # Mat troi / quang sang ho phach
    bd.ellipse([402, 26, 492, 116], fill=amber)
    bd.ellipse([416, 40, 478, 102], fill=amber_hi)

    # Dao Hon Tre / Hon Mun xa xa
    bd.polygon([(0, 355), (92, 308), (198, 332), (265, 355)], fill=(12, 62, 96))
    bd.polygon([(270, 355), (362, 312), (468, 326), (520, 355)], fill=(15, 78, 112))

    # Mat bien Azure -> Teal
    for y in range(355, H):
        t = (y - 355) / float(H - 355)
        bd.line([(0, y), (W, y)], fill=_lerp_color((10, 108, 148), teal, t))
    for i in range(6):
        yy = 376 + i * 36
        bd.line([(30 + (i % 2) * 40, yy), (185 + (i % 3) * 50, yy)], fill=(125, 211, 252), width=2)
        bd.line([(285, yy + 12), (475, yy + 12)], fill=(94, 234, 212), width=2)

    # Bo bien cat vang & Thap Ba Ponagar cach dieu
    bd.pieslice([-140, 435, 390, 765], 180, 360, fill=(241, 212, 158))
    tx, ty = 88, 448
    bd.rectangle([tx - 24, ty - 52, tx + 24, ty], fill=(162, 74, 42))
    bd.rectangle([tx - 18, ty - 74, tx + 18, ty - 52], fill=(182, 86, 48))
    bd.polygon([(tx - 15, ty - 74), (tx + 15, ty - 74), (tx, ty - 98)], fill=(205, 102, 55))

    # Lo trinh toi uu (duong net dut Amber + cac diem 1 -> 2 -> 3 -> 4)
    pts = [(95, 468), (212, 416), (366, 390), (422, 492)]
    for i in range(len(pts) - 1):
        x1, y1 = pts[i]
        x2, y2 = pts[i + 1]
        steps = 14
        for s in range(0, steps, 2):
            xa = x1 + (x2 - x1) * s / steps
            ya = y1 + (y2 - y1) * s / steps
            xb = x1 + (x2 - x1) * (s + 1) / steps
            yb = y1 + (y2 - y1) * (s + 1) / steps
            bd.line([(xa, ya), (xb, yb)], fill=amber_hi, width=4)

    f_num = _font(16, bold=True)
    for idx, (px, py) in enumerate(pts, 1):
        bd.ellipse([px - 18, py - 18, px + 18, py + 18], fill=amber, outline=(255, 255, 255), width=3)
        bd.text((px - 5, py - 11), str(idx), fill=(255, 255, 255), font=f_num)

    # Tieu de thuong hieu phia tren banner
    f_h1 = _font(28, bold=True)
    f_h2 = _font(14, bold=False)
    f_tag = _font(13, bold=True)
    bd.rounded_rectangle([32, 32, 248, 64], radius=14, fill=amber)
    bd.text((46, 38), "DOKKAEBI TRAVEL", fill=(255, 255, 255), font=f_tag)
    bd.text((32, 80), "HỆ THỐNG TỐI ƯU HÓA", fill=(255, 255, 255), font=f_h1)
    bd.text((32, 116), "LỊCH TRÌNH CÁ NHÂN", fill=amber_hi, font=f_h1)
    bd.text((32, 164), "37 Tô Hiến Thành, P. Tân Lập, TP. Nha Trang", fill=(224, 242, 254), font=f_h2)
    bd.text((32, 192), "• Lộ trình tối ưu theo khung giờ & tọa độ GIS", fill=(241, 245, 249), font=f_h2)
    bd.text((32, 216), "• GIS Đa lớp: Đa giác Xã/Phường, Vùng đệm & Đo đạc", fill=(241, 245, 249), font=f_h2)
    bd.text((32, 240), "• Gợi ý bán chéo & tái tối ưu thời gian thực", fill=(241, 245, 249), font=f_h2)

    b.save(banner_path, "PNG")
    return logo_path, banner_path
