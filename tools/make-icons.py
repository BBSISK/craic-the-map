"""Draws the Home Screen icons for the installable app (public/icons/).

The island of Ireland from public/counties.json in field green on Craic's Atlantic teal,
with a flame-orange map pin. Run from the repo root: python3 tools/make-icons.py
"""
import json
import math
import os

from PIL import Image, ImageDraw

ROOT = os.path.join(os.path.dirname(__file__), "..")
OUT = os.path.join(ROOT, "public", "icons")
SEA, LAND, PIN = (14, 74, 82), (63, 176, 99), (255, 106, 43)
SS = 4  # supersample for smooth edges

with open(os.path.join(ROOT, "public", "counties.json")) as f:
    feats = json.load(f)["features"]
rings = []
for ft in feats:
    g = ft["geometry"]
    polys = g["coordinates"] if g["type"] == "MultiPolygon" else [g["coordinates"]]
    for poly in polys:
        rings.append(poly[0])

# Web Mercator-ish projection: scale longitude by cos(lat) so the island isn't squashed.
K = math.cos(math.radians(53.4))
pts = [(x * K, -y) for r in rings for x, y in r]
minx, maxx = min(p[0] for p in pts), max(p[0] for p in pts)
miny, maxy = min(p[1] for p in pts), max(p[1] for p in pts)
w, h = maxx - minx, maxy - miny


def icon(size, land_frac, rounded):
    S = size * SS
    im = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    if rounded:
        d.rounded_rectangle([0, 0, S - 1, S - 1], radius=int(S * 0.22), fill=SEA)
    else:
        d.rectangle([0, 0, S, S], fill=SEA)
    scale = S * land_frac / max(w, h)
    ox = (S - w * scale) / 2 - S * 0.02
    oy = (S - h * scale) / 2

    def proj(x, y):
        return (ox + (x * K - minx) * scale, oy + (-y - miny) * scale)

    for r in rings:
        d.polygon([proj(x, y) for x, y in r], fill=LAND)
    # Map pin roughly over the midlands (Athlone)
    px, py = proj(-7.94, 53.42)
    R = S * 0.085
    d.polygon([(px - R * 0.78, py - R * 1.25), (px + R * 0.78, py - R * 1.25), (px, py + R * 0.15)], fill=PIN)
    d.ellipse([px - R, py - R * 2.4, px + R, py - R * 0.4], fill=PIN)
    d.ellipse([px - R * 0.42, py - R * 1.82, px + R * 0.42, py - R * 0.98], fill=(255, 255, 255))
    return im.resize((size, size), Image.LANCZOS)


os.makedirs(OUT, exist_ok=True)
icon(192, 0.74, True).save(os.path.join(OUT, "icon-192.png"))
icon(512, 0.74, True).save(os.path.join(OUT, "icon-512.png"))
# Maskable: full-bleed square, island inside the 80% safe circle
icon(192, 0.56, False).save(os.path.join(OUT, "maskable-192.png"))
icon(512, 0.56, False).save(os.path.join(OUT, "maskable-512.png"))
# iOS draws its own rounded corners, so a full square
icon(180, 0.70, False).convert("RGB").save(os.path.join(OUT, "apple-touch-icon.png"))
# Small favicon-size icons for the shortcut menu
icon(96, 0.74, True).save(os.path.join(OUT, "icon-96.png"))
print("icons written to", OUT)
