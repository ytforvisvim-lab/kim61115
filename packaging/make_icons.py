"""Generate macOS (.icns) and Windows (.ico) app icons for Stem Studio."""

import shutil
import subprocess
import sys
from pathlib import Path
from PIL import Image, ImageDraw

OUT_DIR = Path(__file__).resolve().parent


def render_icon(size: int = 1024) -> Image.Image:
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)

    # Rounded macOS squircle-like dark graphite icon background
    pad = int(size * 0.08)
    radius = int(size * 0.22)
    draw.rounded_rectangle(
        [pad, pad, size - pad, size - pad],
        radius=radius,
        fill=(34, 36, 42, 255),
        outline=(78, 84, 96, 255),
        width=max(2, size // 128),
    )

    # Subtle inner top highlight
    inner = pad + max(4, size // 64)
    draw.rounded_rectangle(
        [inner, inner, size - inner, size - inner],
        radius=max(8, radius - size // 64),
        fill=(28, 30, 36, 255),
    )

    # 6 colorful stem bars (matching our 6 stems: Vocals, Drums, Bass, Guitar, Piano, Other)
    colors = [
        (244, 63, 94, 255),   # Vocals - Rose
        (245, 158, 11, 255),  # Drums  - Amber
        (99, 102, 241, 255),  # Bass   - Indigo
        (16, 185, 129, 255),  # Guitar - Emerald
        (6, 182, 212, 255),   # Piano  - Cyan
        (168, 85, 247, 255),  # Other  - Purple
    ]
    heights = [0.46, 0.72, 0.58, 0.80, 0.64, 0.42]

    bar_area_w = int(size * 0.62)
    start_x = (size - bar_area_w) // 2
    gap = int(bar_area_w * 0.055)
    bar_w = (bar_area_w - gap * (len(colors) - 1)) // len(colors)
    mid_y = size // 2
    max_bar_h = int(size * 0.62)

    for idx, (col, frac) in enumerate(zip(colors, heights)):
        bh = int(max_bar_h * frac)
        x0 = start_x + idx * (bar_w + gap)
        x1 = x0 + bar_w
        y0 = mid_y - bh // 2
        y1 = mid_y + bh // 2
        draw.rounded_rectangle([x0, y0, x1, y1], radius=bar_w // 2, fill=col)

    return img


def main() -> None:
    png_path = OUT_DIR / "icon.png"
    ico_path = OUT_DIR / "icon.ico"
    icns_path = OUT_DIR / "icon.icns"

    base = render_icon(1024)
    base.save(png_path)
    base.save(
        ico_path,
        format="ICO",
        sizes=[(256, 256), (128, 128), (64, 64), (48, 48), (32, 32), (16, 16)],
    )
    base.save(icns_path, format="ICNS")
    print(f"Saved {png_path}, {ico_path}, and {icns_path}")


if __name__ == "__main__":
    main()
