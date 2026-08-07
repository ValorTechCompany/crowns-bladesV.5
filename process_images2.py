"""
Fast image processing: slice all 3 images into grid cells,
remove dark backgrounds using PIL (faster than rembg),
resize and save.
"""
from PIL import Image, ImageOps, ImageChops
import os, numpy as np

UPLOAD_DIR = "/home/z/my-project/upload"
OUT = "/home/z/my-project/public/sprites"

UNIT_SIZE = (96, 96)
PORTRAIT_SIZE = (96, 120)
BANNER_SIZE = (80, 100)
FLAG_SIZE = (80, 100)

def remove_dark_bg(img_rgba):
    """Remove dark/colored backgrounds by making near-black pixels transparent.
    Also tries to remove common solid background colors."""
    arr = np.array(img_rgba)
    r, g, b, a = arr[:,:,0], arr[:,:,1], arr[:,:,2], arr[:,:,3]

    # Remove very dark pixels (background is typically dark brown/black)
    brightness = (r.astype(int) + g.astype(int) + b.astype(int)) / 3
    # Pixels darker than threshold → transparent
    dark_mask = brightness < 45
    arr[dark_mask, 3] = 0

    # Also remove pixels that are very close to the corner colors (solid bg)
    # Get corner color
    corner = arr[0, 0, :3]
    if corner[0] < 100:  # dark corner = likely background
        diff = np.abs(arr[:,:,:3].astype(int) - corner.astype(int)).sum(axis=2)
        bg_mask = diff < 30
        arr[bg_mask, 3] = 0

    return Image.fromarray(arr)

def trim_to_content(img_rgba, padding=3):
    """Crop to bounding box of non-transparent content."""
    bbox = img_rgba.getbbox()
    if not bbox:
        return img_rgba
    l, t, r, b = bbox
    l = max(0, l - padding)
    t = max(0, t - padding)
    r = min(img_rgba.width, r + padding)
    b = min(img_rgba.height, b + padding)
    return img_rgba.crop((l, t, r, b))

def resize_fit(img_rgba, target_size):
    """Resize to fit within target, center on transparent canvas."""
    img_rgba.thumbnail(target_size, Image.LANCZOS)
    canvas = Image.new('RGBA', target_size, (0, 0, 0, 0))
    x = (target_size[0] - img_rgba.width) // 2
    y = (target_size[1] - img_rgba.height) // 2
    canvas.paste(img_rgba, (x, y), img_rgba)
    return canvas

def is_mostly_empty(img_rgba, threshold=0.95):
    """Check if a cell is mostly transparent/empty (likely a label or gap)."""
    arr = np.array(img_rgba)
    transparent_pct = np.mean(arr[:,:,3] == 0)
    return transparent_pct > threshold

def process_cell(img, row, col, cell_w, cell_h, out_path, target_size):
    left = col * cell_w
    top = row * cell_h
    cell = img.crop((left, top, left + cell_w, top + cell_h)).convert('RGBA')
    cell_no_bg = remove_dark_bg(cell)
    if is_mostly_empty(cell_no_bg):
        return False
    cell_trimmed = trim_to_content(cell_no_bg)
    if cell_trimmed.width < 10 or cell_trimmed.height < 10:
        return False
    cell_resized = resize_fit(cell_trimmed, target_size)
    cell_resized.save(out_path)
    return True

images = [
    ("ChatGPT Image Jun 21, 2026, 07_16_19 PM.png", "img1"),
    ("ChatGPT Image Jun 21, 2026, 07_28_00 PM.png", "img2"),
    ("ChatGPT Image Jun 21, 2026, 07_28_07 PM.png", "img3"),
]

total = 0
for fname, label in images:
    fpath = os.path.join(UPLOAD_DIR, fname)
    if not os.path.exists(fpath):
        continue
    img = Image.open(fpath).convert('RGBA')
    print(f"\n=== {label}: {fname} ({img.size}) ===")
    cols, rows = 10, 8
    cell_w = img.width // cols
    cell_h = img.height // rows
    count = 0
    for r in range(rows):
        for c in range(cols):
            if r < 5:
                out_dir = os.path.join(OUT, "units")
                out_name = f"{label}_unit_{r}_{c}.png"
                target = UNIT_SIZE
            elif r < 6:
                out_dir = os.path.join(OUT, "banners")
                out_name = f"{label}_banner_{r}_{c}.png"
                target = BANNER_SIZE
            else:
                out_dir = os.path.join(OUT, "portraits")
                out_name = f"{label}_portrait_{r}_{c}.png"
                target = PORTRAIT_SIZE
            out_path = os.path.join(out_dir, out_name)
            try:
                if process_cell(img, r, c, cell_w, cell_h, out_path, target):
                    count += 1
            except Exception as e:
                pass
    print(f"  Saved {count} sprites")
    total += count

print(f"\n=== Total: {total} sprites saved ===")

# Also re-process the original image's identified sprites with bg removal
print("\n=== Re-processing original named sprites with bg removal ===")
old_sprites = ['heavy_infantry','archers','light_cavalry','pikemen','engineers','commander',
               'enemy_heavy','enemy_archer','enemy_cavalry','enemy_pikemen','militia','fantasy_unit','enemy_commander']
img1 = Image.open(os.path.join(UPLOAD_DIR, "ChatGPT Image Jun 21, 2026, 07_16_19 PM.png")).convert('RGBA')
cols, rows = 8, 6
cell_w = img1.width // cols
cell_h = img1.height // rows
for name in old_sprites:
    src = os.path.join(OUT, f"{name}.png")
    if not os.path.exists(src):
        continue
    img = Image.open(src).convert('RGBA')
    img_nobg = remove_dark_bg(img)
    img_trimmed = trim_to_content(img_nobg)
    target = PORTRAIT_SIZE if 'commander' in name or 'fantasy' in name else UNIT_SIZE
    img_resized = resize_fit(img_trimmed, target)
    img_resized.save(src)
    print(f"  Re-processed {name}.png")
print("Done!")
