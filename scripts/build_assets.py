"""Builds the web assets in public/assets from the source art in inbox/.

  python scripts/build_assets.py

- Backgrounds: the base game and free spins layouts with the sample numbers in the
  BET / WIN / BALANCE fields erased, so the client can draw live values there, and
  the horizontal row lines of the reel window removed, so each reel reads as one strip.
- Symbols: symbols_all.png cut into one transparent PNG per symbol, all on the
  same square canvas so their relative sizes are kept.
- Low symbols (J Q K A): symbols_lp.png has four looks, one for the base game and
  one per free spins level. The base look replaces the letters from symbols_all;
  the others go to symbols/fs1, fs2 and fs3.
- Dialogs: one frame per mode, delivered on a magenta background, which is keyed
  out to transparency.
- Music: the theme for each mode is copied as is.
"""

import shutil

from collections import deque
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
INBOX = ROOT / "inbox"
OUT = ROOT / "public" / "assets"

# Source layout -> output name. All four share the same geometry.
BACKGROUNDS = {
    "base_game_layout_3.png": "base_game.jpg",
    # The previous base layout, shown only for the spin that buys a bonus.
    "base_game_layout_2.png": "base_game_buy.jpg",
    "freespins_lvl1.png": "freespins_lvl1.jpg",
    "freespins_lvl2.png": "freespins_lvl2.jpg",
    "freespins_lvl3.png": "freespins_lvl3.jpg",
}

# Areas holding the sample values baked into the layouts (left, top, right, bottom).
HUD_VALUE_BOXES = [
    (425, 852, 515, 891),    # bet
    (740, 852, 845, 891),    # win
    (1065, 852, 1190, 891),  # balance
]

# The two horizontal lines that split the reel window into rows: (top, bottom) of each
# band, and the x range they span. Same in all four layouts to within a pixel or two.
ROW_LINE_BANDS = [(385, 395), (556, 566)]
ROW_LINE_X = (336, 1336)
# Layouts whose reel panel is wider than that.
ROW_LINE_X_FOR = {"base_game_layout_3.png": (331, 1341)}

# Sheet order, left to right, top to bottom.
SYMBOL_GRID = [
    ["j", "q", "k", "a"],
    ["agent", "hacker", "architect", "soldier"],
    ["boss", "wild", "bonus", "cash"],
]
# Cell bounds in symbols_all.png: row bands and, per row, column bands.
SYMBOL_ROWS = [(22, 313), (335, 681), (702, 1065)]
SYMBOL_COLS = [
    [(63, 315), (397, 702), (770, 1054), (1113, 1422)],
    [(21, 340), (384, 704), (744, 1065), (1107, 1427)],
    [(18, 342), (381, 703), (740, 1068), (1108, 1427)],
]

# The high paying symbols (the five portraits) come from symbols_all_2.png, which has
# the same grid. Its frames are a few pixels larger, so each cell is cut that much
# wider on every side; the symbol stays centred where it was.
HP_NAMES = ["agent", "hacker", "architect", "soldier", "boss"]
HP_SHEET = "symbols_all_2.png"
HP_PAD = 4

# symbols_lp.png: columns are J Q K A, rows are the look for each mode. An empty
# folder means the base game (written next to the other symbols).
LP_NAMES = ["j", "q", "k", "a"]
LP_FOLDERS = ["", "fs1", "fs2", "fs3"]
LP_ROWS = [(19, 296), (333, 608), (646, 924), (960, 1238)]
LP_COLS = [(33, 277), (324, 620), (653, 925), (942, 1234)]
LP_SCALE = 1.04  # this sheet is drawn slightly smaller than symbols_all.png

SYMBOL_CANVAS = 368

# symbol_reelception.png: the scatter of the gem math versions in four materials
# (columns) and, like the letters, one look per mode (rows).
GEM_NAMES = ["silver", "gold", "diamond", "emerald"]
GEM_ROWS = [(17, 292), (330, 609), (645, 923), (958, 1235)]
GEM_COLS = [(40, 310), (342, 612), (644, 915), (946, 1220)]
GEM_ALPHA_FLOOR = 150  # the sheet has a faint coloured fringe; anything fainter is dropped

# Dialog frames, source -> output. They come on solid magenta and in slightly
# different sizes, so each is keyed, trimmed and centred on the same canvas.
DIALOGS = {
    "dialog_base.png": "dialog_base.png",
    "dialog_fs1.png": "dialog_fs1.png",
    "dialog_fs2.png": "dialog_fs2.png",
    "dialog_fs3.png": "dialog_fs3.png",
    "dialog_wheel.png": "dialog_wheel.png",
}
DIALOG_CANVAS = (1480, 790)
DIALOG_SCALE = 0.75  # shown at about half the screen width, so full size is not needed

THEMES = {
    "theme_base_game.mp3": "theme_base.mp3",
    "theme_free_spins_1.mp3": "theme_fs1.mp3",
    "theme_free_spins_2.mp3": "theme_fs2.mp3",
    "theme_free_spins_3.mp3": "theme_fs3.mp3",
    "theme_wheel.mp3": "theme_wheel.mp3",
}
ALPHA_FLOOR = 40  # fainter pixels are stray fringe from the cut-out


def build_background(source, target):
    im = Image.open(INBOX / source).convert("RGB")
    px = im.load()
    for left, top, right, bottom in HUD_VALUE_BOXES:
        for y in range(top, bottom + 1):
            a, b = px[left - 1, y], px[right + 1, y]
            span = right - left + 2
            for x in range(left, right + 1):
                t = (x - left + 1) / span
                px[x, y] = tuple(round(a[c] + (b[c] - a[c]) * t) for c in range(3))
    # Row lines: blend each column between the pixels just above and below the line,
    # which leaves the vertical reel dividers running straight through.
    for top, bottom in ROW_LINE_BANDS:
        span = bottom - top + 2
        line_x = ROW_LINE_X_FOR.get(source, ROW_LINE_X)
        for x in range(line_x[0], line_x[1] + 1):
            a, b = px[x, top - 1], px[x, bottom + 1]
            for y in range(top, bottom + 1):
                t = (y - top + 1) / span
                px[x, y] = tuple(round(a[c] + (b[c] - a[c]) * t) for c in range(3))
    im.save(OUT / target, quality=90)


def drop_specks(im):
    """Clears faint pixels and small detached blobs left over from the cut-out."""
    w, h = im.size
    px = im.load()
    for y in range(h):
        for x in range(w):
            if px[x, y][3] < ALPHA_FLOOR:
                px[x, y] = (0, 0, 0, 0)

    seen = [[False] * w for _ in range(h)]
    blobs = []
    for sy in range(h):
        for sx in range(w):
            if seen[sy][sx] or px[sx, sy][3] == 0:
                continue
            blob = []
            queue = deque([(sx, sy)])
            seen[sy][sx] = True
            while queue:
                x, y = queue.popleft()
                blob.append((x, y))
                for nx, ny in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
                    if 0 <= nx < w and 0 <= ny < h and not seen[ny][nx] and px[nx, ny][3] > 0:
                        seen[ny][nx] = True
                        queue.append((nx, ny))
            blobs.append(blob)

    biggest = max(len(b) for b in blobs)
    for blob in blobs:
        if len(blob) < biggest * 0.02:
            for x, y in blob:
                px[x, y] = (0, 0, 0, 0)
    return im


def cut_symbol(sheet, left, top, right, bottom, target, scale=1.0):
    """Cuts one symbol out of a sheet, cleans it and centres it on the shared canvas."""
    cell = drop_specks(sheet.crop((left - 4, top - 4, right + 5, bottom + 5)))
    cell = cell.crop(cell.getbbox())
    if scale != 1.0:
        size = (round(cell.width * scale), round(cell.height * scale))
        cell = cell.resize(size, Image.LANCZOS)
    canvas = Image.new("RGBA", (SYMBOL_CANVAS, SYMBOL_CANVAS), (0, 0, 0, 0))
    canvas.paste(cell, ((SYMBOL_CANVAS - cell.width) // 2, (SYMBOL_CANVAS - cell.height) // 2))
    target.parent.mkdir(parents=True, exist_ok=True)
    canvas.save(target, optimize=True)
    print(f"{target.relative_to(OUT).as_posix()}: {cell.width}x{cell.height}")


def build_symbols():
    out_dir = OUT / "symbols"
    sheet = Image.open(INBOX / "symbols_all.png").convert("RGBA")
    hp_sheet = Image.open(INBOX / HP_SHEET).convert("RGBA")
    for r, names in enumerate(SYMBOL_GRID):
        top, bottom = SYMBOL_ROWS[r]
        for c, name in enumerate(names):
            if name in LP_NAMES:
                continue  # taken from symbols_lp.png below
            left, right = SYMBOL_COLS[r][c]
            if name in HP_NAMES:
                cut_symbol(hp_sheet, left - HP_PAD, top - HP_PAD, right + HP_PAD, bottom + HP_PAD,
                           out_dir / f"{name}.png")
            else:
                cut_symbol(sheet, left, top, right, bottom, out_dir / f"{name}.png")

    lp = Image.open(INBOX / "symbols_lp.png").convert("RGBA")
    for folder, (top, bottom) in zip(LP_FOLDERS, LP_ROWS):
        for name, (left, right) in zip(LP_NAMES, LP_COLS):
            cut_symbol(lp, left, top, right, bottom, out_dir / folder / f"{name}.png", LP_SCALE)


def build_gems():
    """Cuts the gem scatters: one per material and mode, on the shared symbol canvas."""
    sheet = Image.open(INBOX / "symbol_reelception.png").convert("RGBA")
    alpha = sheet.getchannel("A").point(lambda a: 0 if a < GEM_ALPHA_FLOOR else a)
    sheet.putalpha(alpha)
    out_dir = OUT / "symbols"
    for folder, (top, bottom) in zip(LP_FOLDERS, GEM_ROWS):
        for name, (left, right) in zip(GEM_NAMES, GEM_COLS):
            cut_symbol(sheet, left, top, right, bottom, out_dir / folder / f"{name}.png")


LOCK_ALPHA_FLOOR = 235  # the sheet has a faint coloured haze around the chains
LOCK_SIZE = 360


def build_locks():
    """Cuts the chain-and-padlock frames laid over frozen wilds: silver left, gold right."""
    sheet = Image.open(INBOX / "lock_overlay_1.png").convert("RGBA")
    half = sheet.width // 2
    for name, left in (("silver", 0), ("gold", half)):
        im = sheet.crop((left, 0, left + half, sheet.height))
        im.putalpha(im.getchannel("A").point(lambda a: 0 if a < LOCK_ALPHA_FLOOR else 255))
        im = drop_specks(im)
        im = im.crop(im.getbbox())
        side = max(im.size)
        canvas = Image.new("RGBA", (side, side), (0, 0, 0, 0))
        canvas.paste(im, ((side - im.width) // 2, (side - im.height) // 2))
        canvas.resize((LOCK_SIZE, LOCK_SIZE), Image.LANCZOS).save(OUT / f"lock_{name}.png", optimize=True)
        print(f"lock_{name}.png: {im.width}x{im.height}")


def key_out_magenta(im):
    """Turns the magenta backdrop transparent, with a soft edge and no pink fringe."""
    rgb = im.convert("RGB").tobytes()
    out = bytearray(len(rgb) // 3 * 4)
    for i in range(0, len(rgb), 3):
        r, g, b = rgb[i], rgb[i + 1], rgb[i + 2]
        magenta = min(r, b) - g  # how far the pixel leans towards the backdrop colour
        o = i // 3 * 4
        if magenta >= 120:
            continue  # fully transparent
        if magenta <= 30:
            out[o:o + 4] = bytes((r, g, b, 255))
        else:
            alpha = round(255 * (120 - magenta) / 90)
            spill = round(magenta * 0.9)
            out[o:o + 4] = bytes((max(r - spill, 0), g, max(b - spill, 0), alpha))
    return Image.frombytes("RGBA", im.size, bytes(out))


def build_dialogs():
    for source, target in DIALOGS.items():
        frame = key_out_magenta(Image.open(INBOX / source))
        frame = frame.crop(frame.getbbox())
        canvas = Image.new("RGBA", DIALOG_CANVAS, (0, 0, 0, 0))
        canvas.paste(frame, ((DIALOG_CANVAS[0] - frame.width) // 2, (DIALOG_CANVAS[1] - frame.height) // 2))
        size = (round(DIALOG_CANVAS[0] * DIALOG_SCALE), round(DIALOG_CANVAS[1] * DIALOG_SCALE))
        canvas.resize(size, Image.LANCZOS).save(OUT / target, optimize=True)
        print(f"{target}: frame {frame.width}x{frame.height}")


def copy_themes():
    audio = OUT / "audio"
    audio.mkdir(parents=True, exist_ok=True)
    for source, target in THEMES.items():
        shutil.copyfile(INBOX / source, audio / target)
        print(f"audio/{target}")


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    for source, target in BACKGROUNDS.items():
        build_background(source, target)
    build_symbols()
    build_gems()
    build_locks()
    build_dialogs()
    copy_themes()
