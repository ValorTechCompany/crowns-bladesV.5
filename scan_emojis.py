#!/usr/bin/env python3
"""Scan game.html for all emoji characters and report counts."""
import sys
from collections import Counter

# Unicode ranges that count as "emoji or symbol-like"
EMOJI_RANGES = [
    (0x1F000, 0x1FAFF),   # Emoji & pictographs (cards, faces, objects, symbols)
    (0x2600, 0x27BF),     # Misc symbols & dingbats (sun, moon, star, etc.)
    (0x2190, 0x21FF),     # Arrows
    (0x2B00, 0x2BFF),     # Misc symbols & arrows
    (0x2300, 0x23FF),     # Misc tech (hourglass, watch, etc.)
    (0x25A0, 0x25FF),     # Geometric shapes (often used as UI elements)
    (0x2B05, 0x2B07),     # Arrow shapes (already in 2B00-2BFF but to be safe)
    (0xFE00, 0xFE0F),     # Variation selectors
    (0x200D, 0x200D),     # ZWJ
    (0x20D0, 0x20FF),     # Combining diacritical marks for symbols
    (0x3000, 0x303F),     # CJK symbols
    (0x2139, 0x2139),     # Information source
    (0x2194, 0x2194),     # Left-right arrow
    (0x2460, 0x24FF),     # Enclosed alphanumerics (circled numbers)
    (0x3297, 0x3299),     # Circled ideographs
]

def is_emoji(cp):
    for lo, hi in EMOJI_RANGES:
        if lo <= cp <= hi:
            return True
    return False

def main():
    path = "/home/z/my-project/public/game.html"
    with open(path, "r", encoding="utf-8") as f:
        text = f.read()

    counts = Counter()
    positions = {}  # char -> list of (line, col, context)
    lines = text.split("\n")
    for ln, line in enumerate(lines, 1):
        for col, ch in enumerate(line):
            cp = ord(ch)
            if is_emoji(cp):
                counts[ch] += 1
                positions.setdefault(ch, []).append((ln, col, line.strip()[:120]))

    print(f"Total unique emoji/symbol chars: {len(counts)}")
    print(f"Total occurrences: {sum(counts.values())}")
    print()
    print("=== Counts (sorted) ===")
    for ch, n in counts.most_common():
        cp = ord(ch)
        ctx = positions[ch][0]
        print(f"U+{cp:04X}  {ch!r}  x{n}  first@line {ctx[0]}: {ctx[2][:80]}")

    print()
    print("=== Per-character contexts (first 3) ===")
    for ch, n in counts.most_common():
        cp = ord(ch)
        print(f"\n--- U+{cp:04X} {ch!r} (x{n}) ---")
        for (ln, col, ctx) in positions[ch][:3]:
            print(f"  L{ln}: {ctx[:100]}")

if __name__ == "__main__":
    main()
