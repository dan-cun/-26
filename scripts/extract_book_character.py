from __future__ import print_function

import collections
import os

from PIL import Image, ImageFilter


def is_near(c1, c2, tol):
    return (
        abs(c1[0] - c2[0]) <= tol
        and abs(c1[1] - c2[1]) <= tol
        and abs(c1[2] - c2[2]) <= tol
    )


def is_background_like(rgb, bg_refs):
    r, g, b = rgb
    mx = max(r, g, b)
    mn = min(r, g, b)
    neutral = (mx - mn) <= 28
    bright = ((r + g + b) // 3) >= 145
    if neutral and bright:
        return True
    for ref in bg_refs:
        if is_near(rgb, ref, 26):
            return True
    return False


def collect_bg_refs(img, w, h):
    px = img.load()
    samples = []
    for x in range(w):
        samples.append(px[x, 0][:3])
        samples.append(px[x, h - 1][:3])
    for y in range(h):
        samples.append(px[0, y][:3])
        samples.append(px[w - 1, y][:3])

    counts = collections.Counter(samples)
    refs = []
    for color, _ in counts.most_common(8):
        refs.append(color)
        if len(refs) >= 2:
            break
    if not refs:
        refs = [(220, 220, 220), (245, 245, 245)]
    if len(refs) == 1:
        refs.append(refs[0])
    return refs


def remove_checkerboard(input_path, output_path, blurred_output_path):
    img = Image.open(input_path).convert("RGBA")
    w, h = img.size
    px = img.load()
    bg_refs = collect_bg_refs(img, w, h)

    visited = [[False for _ in range(w)] for _ in range(h)]
    q = collections.deque()

    for x in range(w):
        q.append((x, 0))
        q.append((x, h - 1))
    for y in range(h):
        q.append((0, y))
        q.append((w - 1, y))

    while q:
        x, y = q.popleft()
        if x < 0 or y < 0 or x >= w or y >= h:
            continue
        if visited[y][x]:
            continue
        visited[y][x] = True

        r, g, b, a = px[x, y]
        if a == 0:
            continue
        if not is_background_like((r, g, b), bg_refs):
            continue

        px[x, y] = (r, g, b, 0)

        q.append((x + 1, y))
        q.append((x - 1, y))
        q.append((x, y + 1))
        q.append((x, y - 1))

    # Mild edge feathering: smooth alpha without washing out details.
    alpha = img.split()[3].filter(ImageFilter.GaussianBlur(radius=0.8))
    img.putalpha(alpha)

    # Tight crop around visible character.
    bbox = img.getbbox()
    if bbox:
        img = img.crop(bbox)

    img.save(output_path, "PNG")

    blurred = img.copy().filter(ImageFilter.GaussianBlur(radius=3.0))
    blurred.save(blurred_output_path, "PNG")


if __name__ == "__main__":
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    in_file = os.path.join(root, "public", "props_cutout", "book_character.png")
    out_file = os.path.join(root, "public", "props_cutout", "book_character.png")
    blurred_file = os.path.join(root, "public", "props_cutout", "book_character_blurred.png")

    remove_checkerboard(in_file, out_file, blurred_file)
    print("done:", out_file)
    print("done:", blurred_file)
