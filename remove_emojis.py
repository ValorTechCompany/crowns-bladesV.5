#!/usr/bin/env python3
"""
Remove ALL emoji characters from /home/z/my-project/public/game.html.

Strategy:
- For UI symbols with HTML entity equivalents (× ✓ ✗ ★), use HTML entities.
  These keep the source ASCII-clean and render the same Unicode symbol in HTML.
- For arrows (→ ← ↑ ↓), use ASCII alternatives (-> <- ^ v) because some
  occurrences are in console.log / canvas / comment contexts where HTML
  entities would render as literal text.
- For pictographic emojis (👑 🏰 💰 etc.), use bracketed text labels like
  [CROWN], [CASTLE], [GOLD] — clean, professional, medieval feel.
- Strip U+FE0F (Variation Selector-16) which only ever follows emoji we are
  removing; otherwise the VS16 would remain as an orphaned invisible char.
- Strip U+200D (Zero-Width Joiner) for the same reason (none expected, but safe).
- KEEP pure geometric shapes (▲ ◆ ◉ ○ ● ■) — they are not in the user's
  specified Unicode ranges and render as plain text typography.
- KEEP professional typographic chars (— – … • · " " ' ') — not emoji.

The script:
  1. Loads game.html
  2. Applies the replacement map
  3. Strips residual variation selectors
  4. Saves game.html
  5. Prints a detailed report
"""

from collections import Counter
import sys
import re

PATH = "/home/z/my-project/public/game.html"

# ---------------------------------------------------------------------------
# REPLACEMENT MAP
# ---------------------------------------------------------------------------
# Ordered roughly by Unicode codepoint. Single source of truth — every emoji
# found in the file MUST have an entry here. The verification step at the end
# asserts this.

REPLACEMENTS = {
    # ----- Arrows (U+2190-U+21FF) -----------------------------------------
    # ASCII alternatives — work in HTML, JS, comments, console.log, canvas.
    '\u2190': '->',     # ←
    '\u2191': '^',      # ↑
    '\u2192': '->',     # →
    '\u2193': 'v',      # ↓
    '\u2194': '<->',    # ↔

    # ----- Misc symbols (U+2600-U+26FF) -----------------------------------
    '\u2600': '[SUN]',      # ☀  Sunfire Path faith icon
    '\u2605': '&starf;',    # ★  BLACK STAR — HTML5 entity (keeps visual)
    '\u2620': '[SKULL]',    # ☠  skull (Nemesis marker, dark faction)
    '\u263E': '[MOON]',     # ☾  Cult of Twilight faith icon
    '\u2666': '[GEM]',      # ♦  gems resource icon
    '\u2692': '[WORK]',     # ⚒  hammer & pick (Employer marker)
    '\u2694': '[SWD]',      # ⚔  crossed swords (heavy infantry / war)
    '\u2696': '[LAW]',      # ⚖  scales (merchant guild)
    '\u26A0': '[!]',        # ⚠  warning (crisis indicator)
    '\u26AA': '[Wh]',       # ⚪  white circle (white dragon)
    '\u26AB': '[Bk]',       # ⚫  black circle (black dragon)
    '\u26B0': '[RIP]',      # ⚰  coffin (death of spouse)
    '\u26CF': '[PICK]',     # ⛏  pick (iron resource)
    '\u26E8': '[CROSS]',    # ⛨  black cross on shield (fort marker on map)
    '\u26F0': '[MT]',       # ⛰  mountain (geomancy)
    '\u26F5': '[SHIP]',     # ⛵  sailboat (naval heritage)

    # ----- Dingbats (U+2700-U+27BF) --------------------------------------
    '\u270C': '[V]',        # ✌  victory sign (propose peace)
    '\u2713': '&check;',    # ✓  CHECK MARK — HTML5 entity
    '\u2715': '&times;',    # ✕  multiplication X — HTML5 entity
    '\u2717': '&cross;',    # ✗  ballot X — HTML5 entity
    '\u271A': '[CROSS]',    # ✚  heavy greek cross (Prophet faith, crusader)
    '\u2726': '[*]',        # ✦  star (gold resource)
    '\u2728': '[SPARK]',    # ✨  sparkles (mana construct)
    '\u2740': '[BLOOM]',    # ❀  floral heart (spice resource)
    '\u274C': '[X]',        # ❌  red cross mark (quest failed)
    '\u2764': '[HEART]',    # ❤  red heart (romance)

    # ----- Misc symbols & arrows (U+2B00-U+2BFF) -------------------------
    # (none present in scan)

    # ----- Technical, emoji-presentation chars (U+2300-U+23FF) -----------
    '\u2316': '[+]',            # ⌖  position indicator (center on capital)
    '\u23EF': '[>||]',          # ⏯  play/pause
    '\u23F3': '[TIME]',         # ⏳  hourglass (long reign achievement)
    '\u23F8': '[||]',           # ⏸  pause

    # ----- Geometric shapes with Emoji Presentation (U+25A0-U+25FF) ------
    '\u25B6': '[>]',        # ▶  play (start battle)
    '\u25C0': '[<]',        # ◀  rewind (if present)

    # ----- Emoji & pictographs (U+1F000-U+1FAFF) -------------------------
    '\U0001F30D': '[WORLD]',    # 🌍  globe (world news)
    '\U0001F31F': '[STAR]',     # 🌟  glowing star (golden age, best friend)
    '\U0001F32A': '[WIND]',     # 🌪  tornado (aeromancy)
    '\U0001F332': '[WOOD]',     # 🌲  evergreen tree (timber)
    '\U0001F33E': '[GRAIN]',    # 🌾  sheaf of rice (grain)
    '\U0001F347': '[WINE]',     # 🍇  grapes (wine)
    '\U0001F381': '[GIFT]',     # 🎁  wrapped gift (token accepted)
    '\U0001F392': '[BAG]',      # 🎒  backpack (inventory header)
    '\U0001F393': '[STUDY]',    # 🎓  graduation cap (student)
    '\U0001F3A8': '[ART]',      # 🎨  palette (artistic heritage)
    '\U0001F3AA': '[TENT]',     # 🎪  circus tent (patron of arts)
    '\U0001F3AF': '[XBOW]',     # 🎯  direct hit (crossbowmen)
    '\U0001F3B5': '[SONG]',     # 🎵  musical note (serenade)
    '\U0001F3C6': '[CUP]',      # 🏆  trophy (victorious general)
    '\U0001F3D7': '[BUILD]',    # 🏗  building construction (the builder)
    '\U0001F3F0': '[CASTLE]',   # 🏰  castle (conqueror)
    '\U0001F3F3': '[FLAG]',     # 🏳  white flag (war lost)
    '\U0001F3F9': '[ARC]',      # 🏹  bow & arrow (archers)
    '\U0001F3DB': '[DYN]',      # 🏛  classical building (empire, dynasty)
    '\U0001F409': '[DRGN]',     # 🐉  dragon (dragons section)
    '\U0001F40D': '[SNAKE]',    # 🐍  snake (lamia)
    '\U0001F40E': '[CAV]',      # 🐎  horse (light cavalry)
    '\U0001F418': '[ELE]',      # 🐘  elephant (war elephants)
    '\U0001F432': '[DRGN]',     # 🐲  dragon face (dragon rider)
    '\U0001F43A': '[WOLF]',     # 🐺  wolf (strigoi)
    '\U0001F434': '[HORSE]',    # 🐴  horse face (nomadic heritage)
    '\U0001F441': '[EYE]',      # 👁  eye (scouts)
    '\U0001F451': '[CROWN]',    # 👑  crown (emperor, noble house, liege)
    '\U0001F464': '[CHAR]',     # 👤  bust in silhouette (character)
    '\U0001F465': '[PEOPLE]',   # 👥  busts (notable figures)
    '\U0001F466': '[SON]',      # 👦  boy (Son)
    '\U0001F467': '[DAU]',      # 👧  girl (Daughter)
    '\U0001F468': '[M]',        # 👨  man (Father)
    '\U0001F469': '[F]',        # 👩  woman (Mother)
    '\U0001F476': '[BABY]',     # 👶  baby (Founding a Lineage, Bastard)
    '\U0001F480': '[SKULL]',    # 💀  skull (DEFEAT)
    '\U0001F48C': '[LTR]',      # 💌  love letter (Love Letter item)
    '\U0001F48D': '[RING]',     # 💍  ring (Spouse / Married)
    '\U0001F48E': '[JEWEL]',    # 💎  gem stone (prosperity gospel)
    '\U0001F494': '[SAD]',      # 💔  broken heart (rejected)
    '\U0001F495': '[LOVE]',     # 💕  two hearts (Soulmate)
    '\U0001F4A7': '[WATER]',    # 💧  droplet (hydromancy)
    '\U0001F4AC': '[MSG]',      # 💬  speech balloon (message)
    '\U0001F4B0': '[GOLD]',     # 💰  money bag (Wealth Beyond Measure)
    '\U0001F4C5': '[DATE]',     # 📅  calendar (current tab)
    '\U0001F4CA': '[LOG]',      # 📊  bar chart (romance chronicle)
    '\U0001F4D0': '[FORM]',     # 📐  triangle ruler (cycle formation)
    '\U0001F4D2': '[LEDGER]',   # 📒  notebook (Merchant's Ledger)
    '\U0001F4D6': '[BOOK]',     # 📖  open book (Scholarly heritage)
    '\U0001F4DA': '[BOOKS]',    # 📚  books (Mentor)
    '\U0001F4DC': '[SCROLL]',   # 📜  scroll (Royal Scholar, sign contract)
    '\U0001F4EF': '[HORN]',     # 📯  postal horn (rally)
    '\U0001F50D': '[FIND]',     # 🔍  magnifying glass (Discovery!)
    '\U0001F512': '[LOCK]',     # 🔒  locked (locked achievement)
    '\U0001F525': '[FIRE]',     # 🔥  fire (Affair)
    '\U0001F528': '[ENG]',      # 🔨  hammer (Engineers)
    '\U0001F531': '[PIKE]',     # 🔱  trident (Pikemen)
    '\U0001F52E': '[ORB]',      # 🔮  crystal ball (Arcane Arts header)
    '\U0001F534': '[R]',        # 🔴  red circle (Red dragon)
    '\U0001F535': '[Bl]',       # 🔵  blue circle (Blue dragon)
    '\U0001F575': '[SPY]',      # 🕵  spy (Master Spy)
    '\U0001F577': '[SPIDER]',   # 🕷  spider (Nosferatu)
    '\U0001F578': '[WEB]',      # 🕸  spider web (Master Schemer)
    '\U0001F5E1': '[DAG]',      # 🗡  dagger (Pierce tactic, Assassinate)
    '\U0001F5F3': '[VOTE]',     # 🗳  ballot box (Elective Monarchy)
    '\U0001F5FA': '[MAP]',      # 🗺  world map (Empire Builder)
    '\U0001F5FF': '[TOTEM]',    # 🗿  moai (Ancestor Veneration)
    '\U0001F6A9': '[FLAG2]',    # 🚩  triangular flag (War Banner)
    '\U0001F6B6': '[WALK]',     # 🚶  pedestrian (Merchant Departs)
    '\U0001F6D2': '[SHOP]',     # 🛒  shopping cart (Merchant Visit)
    '\U0001F6E1': '[SHD]',      # 🛡  shield (Shield Wall, Alliance, Regency)
    '\U0001F7E0': '[O]',        # 🟠  orange circle
    '\U0001F7E1': '[Y]',        # 🟡  yellow circle (Gold dragon)
    '\U0001F7E2': '[G]',        # 🟢  green circle (Green dragon)
    '\U0001F7E3': '[P]',        # 🟣  purple circle
    '\U0001F7E4': '[Br]',       # 🟤  brown circle
    '\U0001F91D': '[ALLY]',     # 🤝  handshake (Master Diplomat, Friend)
    '\U0001F92B': '[SHH]',      # 🤫  shushing face (Secret Lover)
    '\U0001F92F': '[MELT]',     # 🤯  exploding head (Mental Break)
    '\U0001F94B': '[MONK]',     # 🥋  martial arts uniform (Warrior Monks)
    '\U0001F95A': '[EGG]',      # 🥚  egg (Dragon Egg)
    '\U0001F97E': '[BOOT]',     # 🥾  hiking boot (Iron Boots)
    '\U0001F987': '[BAT]',      # 🦇  bat (Dracul)
    '\U0001F9D8': '[ZEN]',      # 🧘  person in lotus position (Asceticism)
    '\U0001F9D9': '[MAGE]',     # 🧙  mage (Battle Mage)
    '\U0001F9DB': '[VAMP]',     # 🧛  vampire (Vampire Thrall)
    '\U0001F9E0': '[MIND]',     # 🧠  brain (Dynasty traits)
    '\U0001F9E5': '[CLOAK]',    # 🧥  coat (Vampire Cloak)
    '\U0001F9EA': '[POTION]',   # 🧪  test tube (Potion item type)
    '\U0001F9ED': '[NAV]',      # 🧭  compass (Wanderer / Adventurer)
    '\U0001FA93': '[AXE]',      # 🪓  axe (Tribal Confederation)
    '\U0001FA99': '[COIN]',     # 🪙  coin (Mercantile)
    '\U0001FAA8': '[STONE]',    # 🪨  rock (Stoic Endurance)
    '\U0001F54A': '[DOVE]',     # 🕊  dove (Religious Tolerance)
    '\U0001F56F': '[CAND]',     # 🕯  candle (Religious Devotion)
    '\U0001F5C4': '[CAB]',      # 🗄  file cabinet (Archive tab)
    '\U0001F64F': '[PRAY]',     # 🙏  folded hands (Religious government)  -- found via scan

    # ----- Latin-1 supplement: × (multiplication sign) -------------------
    # User explicitly requested this be replaced with &times; (HTML entity).
    '\u00D7': '&times;',        # ×  multiplication sign (close buttons)
}

# ---------------------------------------------------------------------------
# EMOJI DETECTION (for verification & reporting)
# ---------------------------------------------------------------------------
# The same ranges the user specified, plus emoji-presentation technical chars.
EMOJI_RANGES = [
    (0x1F000, 0x1FAFF),
    (0x2600,  0x27BF),
    (0x2190,  0x21FF),
    (0x2B00,  0x2BFF),
    (0x26AB,  0x26AB),   # ⚫ medium black circle (has Emoji property)
    (0x26AA,  0x26AA),   # ⚪ medium white circle (has Emoji property)
    (0x2316,  0x2316),   # ⌖
    (0x23EF,  0x23EF),   # ⏯
    (0x23F3,  0x23F3),   # ⏳
    (0x23F8,  0x23F8),   # ⏸
    (0x25B6,  0x25B6),   # ▶
    (0x25C0,  0x25C0),   # ◀
    (0x00D7,  0x00D7),   # × (user-requested)
]

def is_emoji(cp):
    for lo, hi in EMOJI_RANGES:
        if lo <= cp <= hi:
            return True
    return False


def main():
    with open(PATH, "r", encoding="utf-8") as f:
        original = f.read()

    # 1. Build per-character occurrence counts BEFORE replacement
    before_counts = Counter()
    for ch in original:
        if is_emoji(ord(ch)):
            before_counts[ch] += 1

    total_before = sum(before_counts.values())
    print(f"[scan] Found {len(before_counts)} unique emoji/symbol chars, "
          f"{total_before} total occurrences")

    # 2. Verify every found emoji has a replacement mapping
    missing = [ch for ch in before_counts if ch not in REPLACEMENTS
               and ch not in ('\uFE0F', '\u200D', '\uFE0E')]  # VS16/ZWJ/VS15 stripped separately
    if missing:
        print("[ERROR] Emojis found in file but missing from REPLACEMENTS map:")
        for ch in missing:
            print(f"  U+{ord(ch):04X} {ch!r} x{before_counts[ch]}")
        sys.exit(1)

    # 3. Apply replacements (sorted by codepoint descending so that
    #    longer/multi-char sequences are matched first if there were any
    #    overlaps — here they're all single chars so order doesn't matter,
    #    but descending order is safer for future maintenance).
    sorted_keys = sorted(REPLACEMENTS.keys(), key=lambda c: -ord(c))
    replaced = original
    per_char_replaced = {}
    for ch in sorted_keys:
        n = replaced.count(ch)
        if n > 0:
            replaced = replaced.replace(ch, REPLACEMENTS[ch])
            per_char_replaced[ch] = n

    # 4. Strip residual variation selectors & ZWJ (these only ever follow
    #    emoji we just replaced; orphaned ones would be invisible garbage).
    vs_count = replaced.count('\uFE0F')
    zwj_count = replaced.count('\u200D')
    vs15_count = replaced.count('\uFE0E')
    replaced = replaced.replace('\uFE0F', '')
    replaced = replaced.replace('\u200D', '')
    replaced = replaced.replace('\uFE0E', '')

    # 5. Verify NO emoji chars remain in the file
    after_counts = Counter()
    for ch in replaced:
        if is_emoji(ord(ch)):
            after_counts[ch] += 1
    if after_counts:
        print("[ERROR] Emoji chars still remain after replacement:")
        for ch, n in after_counts.most_common():
            print(f"  U+{ord(ch):04X} {ch!r} x{n}")
        sys.exit(1)
    print(f"[verify] No emoji chars remain in the file.")

    # 6. Write the file
    with open(PATH, "w", encoding="utf-8") as f:
        f.write(replaced)

    # 7. Report
    total_replaced = sum(per_char_replaced.values())
    print()
    print("=" * 70)
    print("EMOJI REMOVAL REPORT")
    print("=" * 70)
    print(f"File:                  {PATH}")
    print(f"Original size:         {len(original):,} bytes / "
          f"{original.count(chr(10)) + 1:,} lines")
    print(f"New size:              {len(replaced):,} bytes / "
          f"{replaced.count(chr(10)) + 1:,} lines")
    print(f"Total emojis replaced: {total_replaced}")
    print(f"Variation selectors stripped: {vs_count} (VS16) + "
          f"{vs15_count} (VS15) + {zwj_count} (ZWJ)")
    print()
    print("Per-character replacement counts (top 30):")
    print(f"  {'CHAR':<6} {'CODEPOINT':<12} {'COUNT':>6}  REPLACEMENT")
    print(f"  {'-'*5}  {'-'*10}  {'-'*5}  {'-'*40}")
    for ch, n in sorted(per_char_replaced.items(),
                        key=lambda kv: -kv[1])[:30]:
        rep = REPLACEMENTS[ch]
        # Show rep literally (escape newlines just in case)
        rep_display = rep.replace('\n', '\\n').replace('\t', '\\t')
        print(f"  {ch!r:<6} U+{ord(ch):04X}      {n:>6}  {rep_display}")


if __name__ == "__main__":
    main()
