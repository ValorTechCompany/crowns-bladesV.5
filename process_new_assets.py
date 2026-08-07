"""Process all 9 new cropped asset images: slice into individual sprites, remove bg, resize."""
from PIL import Image
import numpy as np
import os

UPLOAD = "/home/z/my-project/upload"
OUT = "/home/z/my-project/public/sprites"

def remove_dark_bg(img_rgba):
    arr = np.array(img_rgba)
    r, g, b = arr[:,:,0], arr[:,:,1], arr[:,:,2]
    brightness = (r.astype(int) + g.astype(int) + b.astype(int)) / 3
    dark_mask = brightness < 45
    arr[dark_mask, 3] = 0
    corner = arr[0, 0, :3]
    if corner[0] < 100:
        diff = np.abs(arr[:,:,:3].astype(int) - corner.astype(int)).sum(axis=2)
        arr[diff < 30, 3] = 0
    return Image.fromarray(arr)

def trim_to_content(img, padding=3):
    bbox = img.getbbox()
    if not bbox: return img
    l, t, r, b = bbox
    return img.crop((max(0,l-padding), max(0,t-padding), min(img.width,r+padding), min(img.height,b+padding)))

def resize_fit(img, target):
    img.thumbnail(target, Image.LANCZOS)
    canvas = Image.new('RGBA', target, (0,0,0,0))
    canvas.paste(img, ((target[0]-img.width)//2, (target[1]-img.height)//2), img)
    return canvas

def is_empty(img, thresh=0.95):
    arr = np.array(img)
    return np.mean(arr[:,:,3] == 0) > thresh

def process_grid(img_path, label, cols, rows, out_dir, target_size, name_prefix):
    img = Image.open(img_path).convert('RGBA')
    cell_w = img.width // cols
    cell_h = img.height // rows
    count = 0
    for r in range(rows):
        for c in range(cols):
            cell = img.crop((c*cell_w, r*cell_h, (c+1)*cell_w, (r+1)*cell_h))
            cell = remove_dark_bg(cell)
            if is_empty(cell): continue
            cell = trim_to_content(cell)
            if cell.width < 10 or cell.height < 10: continue
            cell = resize_fit(cell, target_size)
            fname = f"{name_prefix}_{r}_{c}.png"
            cell.save(os.path.join(out_dir, fname))
            count += 1
    print(f"  {label}: {count} sprites from {cols}x{rows} grid")
    return count

os.makedirs(f"{OUT}/commanders", exist_ok=True)
os.makedirs(f"{OUT}/events", exist_ok=True)
os.makedirs(f"{OUT}/landscapes", exist_ok=True)
os.makedirs(f"{OUT}/icons", exist_ok=True)

total = 0
UNIT = (96, 96)
PORTRAIT = (96, 120)
BANNER = (80, 100)
SCENE = (200, 150)
ICON = (48, 48)

# img1: Army formations (931x165) — 1 row of 4 formations
total += process_grid(f"{UPLOAD}/ChatGPT Image Jun 21, 2026, 07_16_19 PMdf.png", "formations", 4, 1, f"{OUT}/units", UNIT, "formation")

# img2: Siege/religious/mercenary/fantasy units (610x361) — ~4 cols x 4 rows
total += process_grid(f"{UPLOAD}/ChatGPT Image Jun 21, 2026, 07_16_19 PMff.png", "special_units", 4, 4, f"{OUT}/units", UNIT, "special")

# img3: Cavalry portraits (394x534) — ~2 cols x 8 rows  
total += process_grid(f"{UPLOAD}/ChatGPT Image Jun 21, 2026, 07_16_19 PMl.png", "cavalry", 2, 8, f"{OUT}/units", UNIT, "cavalry")

# img4: Banners + flags (829x369) — ~10 cols x 2 rows (100 total but we slice finer)
total += process_grid(f"{UPLOAD}/ChatGPT Image Jun 21, 2026, 07_28_00 PMcc.png", "banners", 10, 5, f"{OUT}/banners", BANNER, "banner2")

# img5: Half body portraits (819x267) — ~5 cols x 2 rows = 10 portraits
total += process_grid(f"{UPLOAD}/ChatGPT Image Jun 21, 2026, 07_28_00 PMdd.png", "half_portraits", 5, 2, f"{OUT}/portraits", PORTRAIT, "half")

# img6: Windows/maps/effects/icons (815x366) — slice into 5x4 = 20 cells for icons/scenes
total += process_grid(f"{UPLOAD}/ChatGPT Image Jun 21, 2026, 07_28_00 PMds.png", "misc_assets", 5, 4, f"{OUT}/icons", ICON, "icon")

# img7: Events + war scenes (728x347) — ~5 cols x 2 rows = 10 scenes
total += process_grid(f"{UPLOAD}/ChatGPT Image Jun 21, 2026, 07_28_00 PMggg.png", "event_scenes", 5, 2, f"{OUT}/events", SCENE, "scene")

# img8: Infantry portraits (460x532) — ~2 cols x 5 rows = 10
total += process_grid(f"{UPLOAD}/ggggg.png", "infantry", 2, 5, f"{OUT}/units", UNIT, "infantry2")

# img9: Commander portraits (333x520) — ~1 col x 4 rows = 4
total += process_grid(f"{UPLOAD}/jh.png", "commanders", 1, 4, f"{OUT}/commanders", PORTRAIT, "cmdr")

print(f"\nTotal new sprites: {total}")
