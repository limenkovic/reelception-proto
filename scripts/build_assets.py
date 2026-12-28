"""Builds the web assets in public/assets from the source art in inbox/.

  python scripts/build_assets.py

- Background: base_game_layout.png with the sample numbers in the BET / WIN /
  BALANCE fields erased, so the client can draw live values there.
- Symbols: symbols_all.png cut into one transparent PNG per symbol, all on the
  same square canvas so their relative sizes are kept.
"""

from collections import deque
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
INBOX = ROOT / "inbox"
OUT = ROOT / "public" / "assets"

# Areas holding the sample values baked into the layout (left, top, right, bottom).
HUD_VALUE_BOXES = [
    (425, 852, 515, 891),    # bet
    (740, 852, 845, 891),    # win
    (1065, 852, 1190, 891),  # balance
]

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
SYMBOL_CANVAS = 368
ALPHA_FLOOR = 40  # fainter pixels are stray fringe from the cut-out


def build_background():
    im = Image.open(INBOX / "base_game_layout.png").convert("RGB")
    px = im.load()
    for left, top, right, bottom in HUD_VALUE_BOXES:
        for y in range(top, bottom + 1):
            a, b = px[left - 1, y], px[right + 1, y]
            span = right - left + 2
            for x in range(left, right + 1):
                t = (x - left + 1) / span
                px[x, y] = tuple(round(a[c] + (b[c] - a[c]) * t) for c in range(3))
    im.save(OUT / "base_game.jpg", quality=90)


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


def build_symbols():
    sheet = Image.open(INBOX / "symbols_all.png").convert("RGBA")
    out_dir = OUT / "symbols"
    out_dir.mkdir(parents=True, exist_ok=True)
    for r, names in enumerate(SYMBOL_GRID):
        top, bottom = SYMBOL_ROWS[r]
        for c, name in enumerate(names):
            left, right = SYMBOL_COLS[r][c]
            cell = drop_specks(sheet.crop((left - 4, top - 4, right + 5, bottom + 5)))
            cell = cell.crop(cell.getbbox())
            canvas = Image.new("RGBA", (SYMBOL_CANVAS, SYMBOL_CANVAS), (0, 0, 0, 0))
            canvas.paste(cell, ((SYMBOL_CANVAS - cell.width) // 2, (SYMBOL_CANVAS - cell.height) // 2))
            canvas.save(out_dir / f"{name}.png", optimize=True)
            print(f"{name}: {cell.width}x{cell.height}")


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    build_background()
    build_symbols()
