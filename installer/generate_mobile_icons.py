# -*- coding: utf-8 -*-
"""
Generate high-DPI supersampled Dokkaebi Travel icons & splash screens for:
  1. Web PWA & iPhone Safari "Add to Home Screen" (public/assets + assets)
  2. Windows .ico & Desktop launcher logo (assets/ + public/assets/)
  3. Android APK adaptive + legacy mipmap launcher icons & splashes (android/app/src/main/res)
"""
import os
from PIL import Image, ImageDraw, ImageFont

BASE = r"D:\prjBtnhom"
ASSETS_DIR = os.path.join(BASE, "assets")
PUB_ASSETS_DIR = os.path.join(BASE, "public", "assets")
ANDROID_RES = os.path.join(BASE, "android", "app", "src", "main", "res")

NAVY = (11, 37, 69)       # #0B2545
AZURE = (2, 132, 199)     # #0284C7
TEAL = (13, 148, 136)     # #0D9488
AMBER = (245, 158, 11)    # #F59E0B
AMBER_HI = (253, 224, 71) # #FDE047
WHITE = (255, 255, 255)


def lerp(c1, c2, t):
    return tuple(int(c1[i] + (c2[i] - c1[i]) * t) for i in range(3))


def load_font(size, bold=False):
    names = ["segoeuib.ttf", "arialbd.ttf"] if bold else ["segoeui.ttf", "arial.ttf"]
    for n in names:
        p = os.path.join(r"C:\Windows\Fonts", n)
        if os.path.exists(p):
            return ImageFont.truetype(p, size)
    return ImageFont.load_default()


def draw_ocean_bg(size):
    img = Image.new("RGBA", (size, size), NAVY + (255,))
    d = ImageDraw.Draw(img)
    for y in range(size):
        t = y / float(max(1, size - 1))
        col = lerp(NAVY, AZURE, t * 0.72) if t < 0.62 else lerp(AZURE, TEAL, (t - 0.62) / 0.38)
        d.line([(0, y), (size, y)], fill=col + (255,))
    # Stylized Nha Trang bay dome & wave crest
    d.pieslice(
        [int(size * 0.06), int(size * 0.54), int(size * 0.94), int(size * 1.18)],
        180,
        360,
        fill=TEAL + (255,),
    )
    d.arc(
        [int(size * 0.13), int(size * 0.62), int(size * 0.87), int(size * 1.10)],
        196,
        344,
        fill=(224, 242, 254, 230),
        width=max(2, int(size * 0.022)),
    )
    return img


def draw_dokkaebi_emblem(canvas_size, scale=1.0, show_wave_badge=False):
    """Draw supersampled Dokkaebi horned map-pin emblem centered at canvas center."""
    c = canvas_size
    em = Image.new("RGBA", (c, c), (0, 0, 0, 0))
    d = ImageDraw.Draw(em)

    cx = c // 2
    cy = int(c * (0.5 - 0.075 * scale))
    r = int(c * 0.19 * scale)

    if show_wave_badge:
        # Subtle sea crest inside adaptive foreground safe zone
        w_rad_x = int(c * 0.28 * scale)
        w_top = cy + int(c * 0.08 * scale)
        w_bot = cy + int(c * 0.48 * scale)
        d.pieslice([cx - w_rad_x, w_top, cx + w_rad_x, w_bot], 180, 360, fill=TEAL + (255,))
        d.arc(
            [cx - int(w_rad_x * 0.82), w_top + int(c * 0.04 * scale), cx + int(w_rad_x * 0.82), w_bot - int(c * 0.03 * scale)],
            195,
            345,
            fill=(224, 242, 254, 235),
            width=max(2, int(c * 0.018 * scale)),
        )

    # Subtle dark drop shadow behind map pin
    sh_off = max(2, int(c * 0.014 * scale))
    d.polygon(
        [
            (cx - int(r * 0.74), cy + int(r * 0.46) + sh_off),
            (cx + int(r * 0.74), cy + int(r * 0.46) + sh_off),
            (cx, cy + int(r * 1.92) + sh_off),
        ],
        fill=(5, 19, 38, 95),
    )
    d.ellipse([cx - r, cy - r + sh_off, cx + r, cy + r + sh_off], fill=(5, 19, 38, 95))

    # Dokkaebi Horns (behind pin head)
    d.polygon(
        [
            (cx - int(r * 0.56), cy - int(r * 0.78)),
            (cx - int(r * 0.20), cy - int(r * 0.86)),
            (cx - int(r * 0.68), cy - int(r * 1.46)),
        ],
        fill=AMBER_HI + (255,),
    )
    d.polygon(
        [
            (cx + int(r * 0.56), cy - int(r * 0.78)),
            (cx + int(r * 0.20), cy - int(r * 0.86)),
            (cx + int(r * 0.68), cy - int(r * 1.46)),
        ],
        fill=AMBER_HI + (255,),
    )

    # Map pin body (Amber gold)
    d.polygon(
        [
            (cx - int(r * 0.76), cy + int(r * 0.45)),
            (cx + int(r * 0.76), cy + int(r * 0.45)),
            (cx, cy + int(r * 1.90)),
        ],
        fill=AMBER + (255,),
    )
    d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=AMBER + (255,))

    # Inner bright eye (GIS target)
    r_w = int(r * 0.47)
    r_p = int(r * 0.22)
    d.ellipse([cx - r_w, cy - r_w, cx + r_w, cy + r_w], fill=WHITE + (255,))
    d.ellipse([cx - r_p, cy - r_p, cx + r_p, cy + r_p], fill=NAVY + (255,))
    return em


def make_full_square_master(size=1024, with_border=True):
    """Master square Maritime Studio + Dokkaebi icon (supersampled from 2048px)."""
    hi = 2048
    base = draw_ocean_bg(hi)
    em = draw_dokkaebi_emblem(hi, scale=0.96, show_wave_badge=False)
    base.alpha_composite(em)
    if with_border:
        d = ImageDraw.Draw(base)
        pad = int(hi * 0.032)
        d.rounded_rectangle(
            [pad, pad, hi - pad, hi - pad],
            radius=int(hi * 0.16),
            outline=AMBER + (255,),
            width=int(hi * 0.032),
        )
    return base.resize((size, size), Image.LANCZOS)


def make_rounded_icon(master_1024, out_size):
    """Create transparent rounded-square PNG icon."""
    src = master_1024.resize((out_size, out_size), Image.LANCZOS)
    mask = Image.new("L", (out_size, out_size), 0)
    pad = max(1, int(out_size * 0.02))
    ImageDraw.Draw(mask).rounded_rectangle(
        [pad, pad, out_size - pad, out_size - pad],
        radius=int(out_size * 0.18),
        fill=255,
    )
    out = Image.new("RGBA", (out_size, out_size), (0, 0, 0, 0))
    out.paste(src, (0, 0), mask)
    return out


def make_circle_icon(master_1024, out_size):
    src = master_1024.resize((out_size, out_size), Image.LANCZOS)
    mask = Image.new("L", (out_size, out_size), 0)
    pad = max(1, int(out_size * 0.02))
    ImageDraw.Draw(mask).ellipse([pad, pad, out_size - pad, out_size - pad], fill=255)
    out = Image.new("RGBA", (out_size, out_size), (0, 0, 0, 0))
    out.paste(src, (0, 0), mask)
    return out


def make_adaptive_foreground(out_size):
    """Centered Dokkaebi emblem inside Android Adaptive Icon safe zone on transparent bg."""
    hi = 1024
    fg = draw_dokkaebi_emblem(hi, scale=0.72, show_wave_badge=True)
    return fg.resize((out_size, out_size), Image.LANCZOS)


def make_splash(w, h, master_1024):
    img = Image.new("RGB", (w, h), NAVY)
    d = ImageDraw.Draw(img)
    mid = (10, 62, 108)
    bot = (12, 108, 120)
    for y in range(h):
        t = y / float(max(1, h - 1))
        col = lerp(NAVY, mid, t / 0.58) if t < 0.58 else lerp(mid, bot, (t - 0.58) / 0.42)
        d.line([(0, y), (w, y)], fill=col)

    short_side = min(w, h)
    logo_sz = max(96, int(short_side * 0.28))
    logo = make_rounded_icon(master_1024, logo_sz)
    lx = (w - logo_sz) // 2
    ly = int(h * 0.36) - logo_sz // 2
    img.paste(logo, (lx, ly), logo)

    title_sz = max(18, int(short_side * 0.062))
    sub_sz = max(12, int(short_side * 0.032))
    ft_b = load_font(title_sz, bold=True)
    ft_r = load_font(sub_sz, bold=False)

    t1 = "DOKKAEBI TRAVEL"
    t2 = "Nha Trang Smart GIS & AI"
    b1 = d.textbbox((0, 0), t1, font=ft_b)
    b2 = d.textbbox((0, 0), t2, font=ft_r)
    ty1 = ly + logo_sz + int(short_side * 0.06)
    ty2 = ty1 + (b1[3] - b1[1]) + int(short_side * 0.025)

    d.text(((w - (b1[2] - b1[0])) // 2, ty1), t1, fill=WHITE, font=ft_b)
    d.text(((w - (b2[2] - b2[0])) // 2, ty2), t2, fill=(186, 230, 253), font=ft_r)
    return img


def main():
    master = make_full_square_master(1024, with_border=True)
    # Full-bleed opaque version without inner corner stroke looks ultra-clean on iOS rounded masks & maskable PWA
    ios_master = make_full_square_master(1024, with_border=False)

    # 1. Web, PWA & iPhone Safari icons (assets/ + public/assets/)
    for d in (ASSETS_DIR, PUB_ASSETS_DIR):
        os.makedirs(d, exist_ok=True)
        # Main crisp app logo (512x512)
        make_rounded_icon(master, 512).save(os.path.join(d, "logo.png"), "PNG")
        # Full-bleed square PWA icons (best for iPhone / Android maskable)
        ios_master.resize((192, 192), Image.LANCZOS).convert("RGB").save(os.path.join(d, "icon-192.png"), "PNG")
        ios_master.resize((512, 512), Image.LANCZOS).convert("RGB").save(os.path.join(d, "icon-512.png"), "PNG")
        # iOS Safari "Add to Home Screen" MUST be opaque 180x180 PNG without alpha transparency
        ios_master.resize((180, 180), Image.LANCZOS).convert("RGB").save(os.path.join(d, "apple-touch-icon.png"), "PNG")
        # Windows crisp multi-size ICO
        ico_src = make_rounded_icon(master, 256)
        ico_src.save(
            os.path.join(d, "dokkaebi.ico"),
            format="ICO",
            sizes=[(16, 16), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)],
        )

    # 2. Android mipmaps (adaptive foreground + legacy square/round icons)
    mipmaps = {
        "mipmap-mdpi": (48, 108),
        "mipmap-hdpi": (72, 162),
        "mipmap-xhdpi": (96, 216),
        "mipmap-xxhdpi": (144, 324),
        "mipmap-xxxhdpi": (192, 432),
    }
    for folder, (legacy_sz, fg_sz) in mipmaps.items():
        mdir = os.path.join(ANDROID_RES, folder)
        os.makedirs(mdir, exist_ok=True)
        make_rounded_icon(master, legacy_sz).save(os.path.join(mdir, "ic_launcher.png"), "PNG")
        make_circle_icon(master, legacy_sz).save(os.path.join(mdir, "ic_launcher_round.png"), "PNG")
        make_adaptive_foreground(fg_sz).save(os.path.join(mdir, "ic_launcher_foreground.png"), "PNG")

    # Adaptive background color -> Deep Ocean Navy #0B2545
    bg_xml_path = os.path.join(ANDROID_RES, "values", "ic_launcher_background.xml")
    with open(bg_xml_path, "w", encoding="utf-8") as f:
        f.write('<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#0B2545</color>\n</resources>\n')

    # Ensure mipmap-anydpi-v26 uses our custom Dokkaebi foreground & navy background
    for name in ("ic_launcher.xml", "ic_launcher_round.xml"):
        p = os.path.join(ANDROID_RES, "mipmap-anydpi-v26", name)
        with open(p, "w", encoding="utf-8") as f:
            f.write(
                '<?xml version="1.0" encoding="utf-8"?>\n'
                '<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">\n'
                '    <background android:drawable="@color/ic_launcher_background"/>\n'
                '    <foreground android:drawable="@mipmap/ic_launcher_foreground"/>\n'
                '</adaptive-icon>\n'
            )

    # 3. Android Splash Screens
    splashes = {
        "drawable": (480, 320),
        "drawable-port-mdpi": (320, 480),
        "drawable-port-hdpi": (480, 800),
        "drawable-port-xhdpi": (720, 1280),
        "drawable-port-xxhdpi": (960, 1600),
        "drawable-port-xxxhdpi": (1280, 1920),
        "drawable-land-mdpi": (480, 320),
        "drawable-land-hdpi": (800, 480),
        "drawable-land-xhdpi": (1280, 720),
        "drawable-land-xxhdpi": (1600, 960),
        "drawable-land-xxxhdpi": (1920, 1280),
    }
    for folder, (sw, sh) in splashes.items():
        sdir = os.path.join(ANDROID_RES, folder)
        os.makedirs(sdir, exist_ok=True)
        make_splash(sw, sh, master).save(os.path.join(sdir, "splash.png"), "PNG")

    print("MOBILE_AND_PWA_ICONS_GENERATED_OK")


if __name__ == "__main__":
    main()
