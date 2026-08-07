"""
Process all 3 game asset images:
1. Slice each into a grid of cells
2. Remove backgrounds using rembg
3. Resize/crop to standard sizes
4. Save to organized directories
"""
from rembg import remove
from PIL import Image, ImageOps
import os, io

UPLOAD_DIR = "/home/z/my-project/upload"
OUT = "/home/z/my-project/public/sprites"

# Standard output sizes
UNIT_SIZE = (96, 96)      # unit sprites
PORTRAIT_SIZE = (96, 120) # portraits (taller)
BANNER_SIZE = (80, 100)   # banners/flags
FLAG_SIZE = (80, 100)

def remove_bg(img_pil):
    """Remove background using rembg, return RGBA image."""
    img_bytes = io.BytesIO()
    img_pil.save(img_bytes, format='PNG')
    result_bytes = remove(img_bytes.getvalue())
    return Image.open(io.BytesIO(result_bytes)).convert('RGBA')

def trim_to_content(img_rgba, padding=4):
    """Crop image to bounding box of non-transparent content, with padding."""
    bbox = img_rgba.getbbox()
    if not bbox:
        return img_rgba
    # Add padding
    l, t, r, b = bbox
    l = max(0, l - padding)
    t = max(0, t - padding)
    r = min(img_rgba.width, r + padding)
    b = min(img_rgba.height, b + padding)
    return img_rgba.crop((l, t, r, b))

def resize_fit(img_rgba, target_size):
    """Resize image to fit within target_size while maintaining aspect ratio, center on transparent canvas."""
    img_rgba.thumbnail(target_size, Image.LANCZOS)
    canvas = Image.new('RGBA', target_size, (0, 0, 0, 0))
    x = (target_size[0] - img_rgba.width) // 2
    y = (target_size[1] - img_rgba.height) // 2
    canvas.paste(img_rgba, (x, y), img_rgba)
    return canvas

def process_cell(img, row, col, cell_w, cell_h, out_path, target_size, do_remove_bg=True):
    """Extract a grid cell, remove bg, trim, resize, and save."""
    left = col * cell_w
    top = row * cell_h
    cell = img.crop((left, top, left + cell_w, top + cell_h))
    if do_remove_bg:
        cell = remove_bg(cell)
        cell = trim_to_content(cell)
    cell = resize_fit(cell, target_size)
    cell.save(out_path)
    return out_path

images = [
    ("ChatGPT Image Jun 21, 2026, 07_16_19 PM.png", "img1"),
    ("ChatGPT Image Jun 21, 2026, 07_28_00 PM.png", "img2"),
    ("ChatGPT Image Jun 21, 2026, 07_28_07 PM.png", "img3"),
]

# Process each image
for fname, label in images:
    fpath = os.path.join(UPLOAD_DIR, fname)
    if not os.path.exists(fpath):
        print(f"Skipping {fname} - not found")
        continue
    img = Image.open(fpath).convert('RGBA')
    print(f"\n=== Processing {label}: {fname} ({img.size}) ===")

    # We'll slice each image into a 10x8 grid (80 cells) to capture all assets
    # This is finer than before to capture individual portraits/units
    cols = 10
    rows = 8
    cell_w = img.width // cols   # 153
    cell_h = img.height // rows  # 128
    print(f"  Grid: {rows}x{cols}, cell size: {cell_w}x{cell_h}")

    count = 0
    for r in range(rows):
        for c in range(cols):
            # Determine what type of asset this cell likely is based on row
            # Based on VLM analysis:
            # Rows 0-4: units (infantry, archers, cavalry, commanders, siege)
            # Rows 5-6: squad examples + banners/flags
            # Rows 6-7: portraits
            if r < 5:
                # Unit sprites
                out_dir = os.path.join(OUT, "units")
                out_name = f"{label}_unit_{r}_{c}.png"
                target = UNIT_SIZE
            elif r < 6:
                # Banners/flags area
                out_dir = os.path.join(OUT, "banners")
                out_name = f"{label}_banner_{r}_{c}.png"
                target = BANNER_SIZE
            else:
                # Portraits
                out_dir = os.path.join(OUT, "portraits")
                out_name = f"{label}_portrait_{r}_{c}.png"
                target = PORTRAIT_SIZE

            out_path = os.path.join(out_dir, out_name)
            try:
                process_cell(img, r, c, cell_w, cell_h, out_path, target, do_remove_bg=True)
                count += 1
            except Exception as e:
                print(f"  Error at {r},{c}: {e}")
    print(f"  Processed {count} cells from {label}")

print("\n=== Done processing all images ===")
