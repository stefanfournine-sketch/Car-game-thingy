#!/usr/bin/env python3
"""Generate crisp neon Overdrive Bay Android launcher icons for all mipmap densities."""
import math
import os
from PIL import Image, ImageDraw, ImageFilter

SIZES = {
    "mipmap-mdpi": 48,
    "mipmap-hdpi": 72,
    "mipmap-xhdpi": 96,
    "mipmap-xxhdpi": 144,
    "mipmap-xxxhdpi": 192,
}

def render_master(size=512, round_mask=False):
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    bg = Image.new("RGBA", (size, size), (7, 11, 20, 255))
    draw = ImageDraw.Draw(bg)

    # Diagonal sunset-to-midnight gradient
    for y in range(size):
        t = y / (size - 1)
        r = int(11 + t * 28)
        g = int(18 + (1 - abs(t - 0.5) * 2) * 20)
        b = int(38 + (1 - t) * 48)
        draw.line([(0, y), (size, y)], fill=(r, g, b, 255))

    # Glowing neon sunset sun disc behind car
    glow = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    cx, cy = size * 0.5, size * 0.44
    gd.ellipse([cx - 170, cy - 170, cx + 170, cy + 170], fill=(255, 77, 109, 130))
    gd.ellipse([cx - 125, cy - 125, cx + 125, cy + 125], fill=(255, 190, 11, 180))
    glow = glow.filter(ImageFilter.GaussianBlur(26))
    bg = Image.alpha_composite(bg, glow)

    draw = ImageDraw.Draw(bg)
    # Sun stripes
    sun_r = 128
    draw.ellipse([cx - sun_r, cy - sun_r, cx + sun_r, cy + sun_r], fill=(255, 86, 118, 255))
    for i, sy in enumerate(range(int(cy + 10), int(cy + sun_r), 24)):
        h = 5 + i * 2
        draw.rectangle([cx - sun_r, sy, cx + sun_r, sy + h], fill=(15, 23, 42, 255))

    # Perspective highway road
    draw.polygon(
        [(size * 0.36, size * 0.56), (size * 0.64, size * 0.56), (size * 0.94, size), (size * 0.06, size)],
        fill=(24, 34, 52, 255),
    )
    # Neon cyan road edges
    draw.line([(size * 0.36, size * 0.56), (size * 0.06, size)], fill=(0, 245, 255, 255), width=10)
    draw.line([(size * 0.64, size * 0.56), (size * 0.94, size)], fill=(0, 245, 255, 255), width=10)
    # Center dashed yellow road stripe
    draw.polygon(
        [(size * 0.49, size * 0.59), (size * 0.51, size * 0.59), (size * 0.525, size * 0.72), (size * 0.475, size * 0.72)],
        fill=(250, 204, 21, 230),
    )

    # Top-down / angled sports car hero silhouette
    car_layer = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    cd = ImageDraw.Draw(car_layer)

    # Underglow
    cd.rounded_rectangle([146, 268, 366, 446], radius=40, fill=(0, 245, 255, 90))
    car_layer = car_layer.filter(ImageFilter.GaussianBlur(14))
    bg = Image.alpha_composite(bg, car_layer)
    draw = ImageDraw.Draw(bg)

    # Wheels
    draw.rounded_rectangle([156, 290, 182, 342], radius=6, fill=(10, 15, 28, 255))
    draw.rounded_rectangle([330, 290, 356, 342], radius=6, fill=(10, 15, 28, 255))
    draw.rounded_rectangle([152, 378, 182, 434], radius=6, fill=(10, 15, 28, 255))
    draw.rounded_rectangle([330, 378, 360, 434], radius=6, fill=(10, 15, 28, 255))

    # Car chassis (Sleek Cyan Hypercar)
    draw.rounded_rectangle([170, 260, 342, 444], radius=38, fill=(0, 212, 255, 255), outline=(224, 242, 254, 255), width=5)
    # Racing stripes
    draw.rectangle([240, 264, 251, 440], fill=(255, 255, 255, 220))
    draw.rectangle([261, 264, 272, 440], fill=(255, 255, 255, 220))
    # Tinted cockpit windshield
    draw.rounded_rectangle([192, 306, 320, 404], radius=22, fill=(15, 23, 42, 255))
    draw.rounded_rectangle([206, 336, 306, 390], radius=14, fill=(14, 116, 144, 255))
    # Rear wing spoiler
    draw.rounded_rectangle([162, 426, 350, 448], radius=8, fill=(15, 23, 42, 255), outline=(255, 77, 109, 255), width=4)
    # Headlights
    draw.rounded_rectangle([182, 260, 212, 274], radius=5, fill=(254, 249, 195, 255))
    draw.rounded_rectangle([300, 260, 330, 274], radius=5, fill=(254, 249, 195, 255))
    # Tail flames
    draw.polygon([(205, 448), (222, 496), (238, 448)], fill=(255, 77, 109, 255))
    draw.polygon([(274, 448), (290, 496), (307, 448)], fill=(255, 77, 109, 255))

    # Outer mask (squircle for launcher, circle for round icon)
    mask = Image.new("L", (size, size), 0)
    md = ImageDraw.Draw(mask)
    if round_mask:
        md.ellipse([16, 16, size - 16, size - 16], fill=255)
    else:
        md.rounded_rectangle([16, 16, size - 16, size - 16], radius=104, fill=255)

    # Subtle glossy border
    border = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    bd = ImageDraw.Draw(border)
    if round_mask:
        bd.ellipse([18, 18, size - 18, size - 18], outline=(0, 245, 255, 190), width=10)
    else:
        bd.rounded_rectangle([18, 18, size - 18, size - 18], radius=102, outline=(0, 245, 255, 190), width=10)
    bg = Image.alpha_composite(bg, border)

    img.paste(bg, (0, 0), mask)
    return img

def main():
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    res_dir = os.path.join(root, "android", "res")
    master_sq = render_master(512, round_mask=False)
    master_rd = render_master(512, round_mask=True)

    for folder, px in SIZES.items():
        out_dir = os.path.join(res_dir, folder)
        os.makedirs(out_dir, exist_ok=True)
        master_sq.resize((px, px), Image.Resampling.LANCZOS).save(os.path.join(out_dir, "ic_launcher.png"))
        master_rd.resize((px, px), Image.Resampling.LANCZOS).save(os.path.join(out_dir, "ic_launcher_round.png"))
    print("Generated launcher icons in android/res/mipmap-*")

if __name__ == "__main__":
    main()
