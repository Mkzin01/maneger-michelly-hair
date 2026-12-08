"""Gera os recursos de marca a partir de brand/logo-original.png (logótipo branco sobre preto).

Saídas:
  src/assets/brand/logo-full-ink.png   logótipo completo, cor de tinta, fundo transparente
  src/assets/brand/logo-mark-ink.png   só o monograma MH, cor de tinta
  src/assets/brand/logo-mark-white.png só o monograma MH, branco
  public/pwa-192.png, pwa-512.png, pwa-maskable-512.png, apple-touch-icon.png, favicon.png

Uso: python3 scripts/generate-brand.py   (requer Pillow)
"""
from pathlib import Path
from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / 'brand' / 'logo-original.png'
ASSETS = ROOT / 'src' / 'assets' / 'brand'
PUBLIC = ROOT / 'public'
INK = (31, 27, 24)       # quase preto quente, alinhado com --color-ink
BLACK = (12, 12, 12)     # fundo do ícone da app
WHITE = (255, 255, 255)

gray = ImageOps.grayscale(Image.open(SRC).convert('RGB'))
# Limpa ruído de compressão no fundo e reforça o contraste das linhas finas.
alpha = gray.point(lambda v: 0 if v < 28 else min(255, int((v - 28) * 255 / 200)))


def row_segments(mask, gap=12):
    w, h = mask.size
    px = mask.load()
    rows = [any(px[x, y] > 60 for x in range(0, w, 2)) for y in range(h)]
    segs, start, empty = [], None, 0
    for y, on in enumerate(rows):
        if on:
            if start is None:
                start = y
            empty = 0
        elif start is not None:
            empty += 1
            if empty > gap:
                segs.append((start, y - empty))
                start, empty = None, 0
    if start is not None:
        segs.append((start, h - 1))
    return segs


segs = row_segments(alpha)
assert len(segs) >= 2, f'segmentos inesperados: {segs}'
mark_box = alpha.crop((0, segs[0][0], alpha.width, segs[0][1] + 1)).getbbox()
mark_box = (mark_box[0], mark_box[1] + segs[0][0], mark_box[2], mark_box[3] + segs[0][0])
full_box = alpha.getbbox()


def colored(box, color, pad=0):
    a = alpha.crop(box)
    if pad:
        a = ImageOps.expand(a, border=pad, fill=0)
    img = Image.new('RGBA', a.size, color + (0,))
    img.putalpha(a)
    return img


def fit(img, max_w):
    if img.width <= max_w:
        return img
    return img.resize((max_w, round(img.height * max_w / img.width)), Image.LANCZOS)


ASSETS.mkdir(parents=True, exist_ok=True)
fit(colored(full_box, INK, 4), 720).save(ASSETS / 'logo-full-ink.png', optimize=True)
fit(colored(full_box, WHITE, 4), 720).save(ASSETS / 'logo-full-white.png', optimize=True)
fit(colored(mark_box, INK, 2), 240).save(ASSETS / 'logo-mark-ink.png', optimize=True)
fit(colored(mark_box, WHITE, 2), 240).save(ASSETS / 'logo-mark-white.png', optimize=True)


def icon(size, scale, box=mark_box):
    """Monograma branco centrado num quadrado preto; scale = fração do lado ocupada."""
    mark = colored(box, WHITE)
    target = int(size * scale)
    ratio = min(target / mark.width, target / mark.height)
    mark = mark.resize((max(1, round(mark.width * ratio)), max(1, round(mark.height * ratio))), Image.LANCZOS)
    bg = Image.new('RGBA', (size, size), BLACK + (255,))
    # Ligeiro desvio para cima: o monograma tem a cauda em baixo, o centro ótico fica mais alto.
    bg.alpha_composite(mark, ((size - mark.width) // 2, (size - mark.height) // 2 - size // 60))
    return bg.convert('RGB')


icon(192, 0.62).save(PUBLIC / 'pwa-192.png', optimize=True)
icon(512, 0.62).save(PUBLIC / 'pwa-512.png', optimize=True)
icon(512, 0.48).save(PUBLIC / 'pwa-maskable-512.png', optimize=True)   # zona segura de 80%
icon(180, 0.62).save(PUBLIC / 'apple-touch-icon.png', optimize=True)
icon(64, 0.74).save(PUBLIC / 'favicon.png', optimize=True)
print('segmentos:', segs, 'monograma:', mark_box, 'completo:', full_box)
