"""Build App Store header, search, and captioned screenshots from captured UI."""

from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path("/Users/timothymyers/conductor/workspaces/network/dubai/store/app-store")
RAW = ROOT / "raw"
OUT = ROOT
FONT = "/System/Library/Fonts/Avenir Next.ttc"
# Avenir Next: 0 Regular, 1 Italic, 2 Medium, 3 Medium Italic, 4 Demi Bold, 5 Demi Bold Italic,
# 6 Bold, 7 Bold Italic, 8 Heavy, 9 Heavy Italic
REGULAR = 0
MEDIUM = 2
DEMIBOLD = 4
BOLD = 6

START = (0x5B, 0x5B, 0xD6)
END = (0x7C, 0x5B, 0xE0)
PAPER = (0xFB, 0xFB, 0xFD)
WHITE = (255, 255, 255)


def font(size, index=BOLD):
    return ImageFont.truetype(FONT, size, index=index)


def gradient(w, h, start=START, end=END):
    img = Image.new("RGB", (w, h))
    px = img.load()
    span = w + h
    for y in range(h):
        for x in range(0, w, 2):
            t = (x + y) / span
            color = tuple(int(start[i] + (end[i] - start[i]) * t) for i in range(3))
            px[x, y] = color
            if x + 1 < w:
                px[x + 1, y] = color
    return img


def mark(size):
    """Three-node mark, matching LogoMark, on a rounded gradient tile."""
    tile = gradient(size, size).resize((size, size), Image.Resampling.LANCZOS)
    mask = Image.new("L", (size, size), 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, size - 1, size - 1), radius=int(size * 0.28), fill=255)
    out = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    out.paste(tile, (0, 0), mask)
    draw = ImageDraw.Draw(out)
    line = max(2, int(size * 0.045))
    nodes = [
        (0.50, 0.28),
        (0.30, 0.66),
        (0.70, 0.66),
    ]
    pts = [(int(x * size), int(y * size)) for x, y in nodes]
    for a, b in ((0, 1), (0, 2), (1, 2)):
        draw.line([pts[a], pts[b]], fill=(255, 255, 255, 210), width=line)
    r = int(size * 0.075)
    for x, y in pts:
        draw.ellipse((x - r, y - r, x + r, y + r), fill=WHITE)
    return out


def paste_mark(base, size, xy):
    tile = mark(size)
    # Flatten onto the base so the file stays opaque.
    base.paste(tile, xy, tile)


def phone(path, height):
    im = Image.open(path).convert("RGB")
    w = round(im.width * (height / im.height))
    im = im.resize((w, height), Image.Resampling.LANCZOS)
    radius = max(28, int(height * 0.045))
    mask = Image.new("L", im.size, 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, im.width - 1, im.height - 1), radius=radius, fill=255)
    framed = Image.new("RGBA", im.size, (0, 0, 0, 0))
    framed.paste(im, (0, 0), mask)
    return framed


def shadow_paste(base, tile, xy, blur=28, alpha=70):
    shadow = Image.new("RGBA", base.size, (0, 0, 0, 0))
    shade = Image.new("RGBA", tile.size, (20, 16, 60, alpha))
    shadow.paste(shade, (xy[0], xy[1] + 18), tile)
    shadow = shadow.filter(ImageFilter.GaussianBlur(blur))
    base.paste(shadow, (0, 0), shadow)
    base.paste(tile, xy, tile)


def header():
    w, h = 3840, 1646
    img = gradient(w, h)
    paste_mark(img, 168, (220, 220))
    draw = ImageDraw.Draw(img)
    draw.text((220, 440), "Sidebarr", font=font(210), fill=WHITE)
    draw.text(
        (224, 700),
        "People, events, and the conversations\nthat grow your career.",
        font=font(64, MEDIUM),
        fill=(255, 255, 255),
        spacing=16,
    )
    shot = phone(RAW / "iphone" / "people.png", 1360)
    shadow_paste(img, shot, (3840 - shot.width - 180, (h - shot.height) // 2))
    img.save(OUT / "header-21x9.jpg", quality=92, optimize=True)
    print("header", img.size)


def search():
    w, h = 3840, 2560
    img = gradient(w, h)
    paste_mark(img, 220, ((w - 220) // 2, 280))
    draw = ImageDraw.Draw(img)
    name = "Sidebarr"
    f = font(240)
    tw = draw.textlength(name, font=f)
    draw.text(((w - tw) / 2, 560), name, font=f, fill=WHITE)
    line = "People, events, and experts"
    f2 = font(84, MEDIUM)
    tw2 = draw.textlength(line, font=f2)
    draw.text(((w - tw2) / 2, 860), line, font=f2, fill=WHITE)
    shot = phone(RAW / "iphone" / "people.png", 1180)
    shadow_paste(img, shot, ((w - shot.width) // 2, 1240))
    img.save(OUT / "search-3x2.jpg", quality=92, optimize=True)
    print("search", img.size)


def captioned(kind, canvas, band, shots):
    """Caption bar over a full-bleed screenshot, output exact store size."""
    cw, ch = canvas
    dest = OUT / kind
    dest.mkdir(parents=True, exist_ok=True)
    for name, title, subtitle in shots:
        raw = Image.open(RAW / kind / f"{name}.png").convert("RGB")
        if raw.size != canvas:
            raw = raw.resize(canvas, Image.Resampling.LANCZOS)
        img = raw.copy()
        overlay = gradient(cw, band)
        # Soft edge into the screenshot.
        fade = Image.new("L", (cw, band), 255)
        fd = ImageDraw.Draw(fade)
        for y in range(band - 80, band):
            fd.line([(0, y), (cw, y)], fill=int(255 * (band - y) / 80))
        img.paste(overlay, (0, 0), fade)
        draw = ImageDraw.Draw(img)
        title_size = 72 if kind == "iphone" else 84
        sub_size = 34 if kind == "iphone" else 40
        draw.text((64, 78 if kind == "iphone" else 96), title, font=font(title_size), fill=WHITE)
        draw.text((64, 78 + title_size + 18), subtitle, font=font(sub_size, MEDIUM), fill=(255, 255, 255))
        path = dest / f"{name}.jpg"
        img.save(path, quality=92, optimize=True)
        print(kind, name, img.size, img.mode)


SHOTS = [
    ("welcome", "Networking, reimagined.", "People, events, and experts in one place."),
    ("people", "Meet people who fit.", "Goals and expertise, not just job titles."),
    ("events", "Events worth showing up for.", "Nearby gatherings, plus Luma and Eventbrite."),
    ("profile", "A profile with a past.", "Experience and expertise, in your own words."),
    ("person", "See why you match.", "Shared interests, mutuals, and a clear fit."),
    ("relations", "Bring your network with you.", "Import a LinkedIn connections export."),
]

if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    header()
    search()
    captioned("iphone", (1206, 2622), 280, SHOTS)
    captioned("ipad", (2064, 2752), 300, SHOTS)
