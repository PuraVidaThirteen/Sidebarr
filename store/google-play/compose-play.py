"""Build the Google Play icon, feature graphic, and phone screenshots.

    python3 store/google-play/compose-play.py

Reads Android captures from store/google-play/raw (1080 x 2400) and writes
the finished images next to this file. The look matches the App Store images
in store/compose-store.py, whose helpers it reuses.
"""

import importlib.util
import tempfile
from pathlib import Path

from PIL import Image, ImageDraw

HERE = Path(__file__).resolve().parent
RAW = HERE / "raw"
REPO = HERE.parent.parent

_spec = importlib.util.spec_from_file_location("compose_store", HERE.parent / "compose-store.py")
style = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(style)

WHITE = style.WHITE


def _by_name():
    """Avenir Next's style numbers differ between macOS versions, so pick by name."""
    from PIL import ImageFont

    names = {}
    for i in range(32):
        try:
            names[ImageFont.truetype(style.FONT, 10, index=i).getname()[1]] = i
        except OSError:
            break
    style.BOLD, style.MEDIUM = names["Bold"], names["Medium"]
    style.DEMIBOLD, style.REGULAR = names["Demi Bold"], names["Regular"]


_by_name()


def centered(draw, y, text, size, weight=None, width=1080, margin=72):
    """Centred, and smaller if needed so it keeps a margin on both sides."""
    weight = style.BOLD if weight is None else weight
    f = style.font(size, weight)
    while draw.textlength(text, font=f) > width - 2 * margin:
        size -= 2
        f = style.font(size, weight)
    draw.text(((width - draw.textlength(text, font=f)) / 2, y), text, font=f, fill=WHITE)


CLEAN = Path(tempfile.mkdtemp(prefix="play-"))


def clean(name):
    """Path to the capture with the status bar's signal icons removed. The test
    phone has no internet, so they carry a warning mark. The clock stays."""
    im = Image.open(RAW / f"{name}.png").convert("RGB")
    px = im.load()
    for y in range(14, 112):
        fill = px[820, y]
        for x in range(830, im.width):
            px[x, y] = fill
    path = CLEAN / f"{name}.png"
    im.save(path)
    return path


def icon():
    """512 x 512, square and opaque. Google rounds the corners itself."""
    img = Image.open(REPO / "assets/images/icon.png").convert("RGB")
    img = img.resize((512, 512), Image.Resampling.LANCZOS)
    img.save(HERE / "icon-512.png", optimize=True)
    print("icon", img.size)


def feature():
    """1024 x 500. Google may crop the edges, so the words stay well inside."""
    w, h = 1024, 500
    img = style.gradient(w, h)
    style.paste_mark(img, 84, (72, 92))
    draw = ImageDraw.Draw(img)
    draw.text((70, 196), "Sidebarr", font=style.font(92, style.BOLD), fill=WHITE)
    draw.text(
        (74, 316),
        "People, events, and the\nconversations that grow\nyour career.",
        font=style.font(30, style.MEDIUM),
        fill=WHITE,
        spacing=8,
    )
    shot = style.phone(clean("people"), 760)
    # Only the top of the phone shows; the rest runs off the bottom edge.
    style.shadow_paste(img, shot, (w - shot.width - 70, 56), blur=18, alpha=60)
    img.save(HERE / "feature-graphic.png", optimize=True)
    print("feature", img.size)


def screenshots(shots):
    """1080 x 1920 (9:16): caption on top, the whole Android screen below."""
    w, h = 1080, 1920
    dest = HERE / "phone"
    dest.mkdir(exist_ok=True)
    for i, (name, title, subtitle) in enumerate(shots, 1):
        img = style.gradient(w, h)
        draw = ImageDraw.Draw(img)
        centered(draw, 120, title, 72)
        centered(draw, 222, subtitle, 38, style.MEDIUM)
        shot = style.phone(clean(name), 1500)
        style.shadow_paste(img, shot, ((w - shot.width) // 2, 360), blur=24, alpha=70)
        path = dest / f"{i}-{name}.png"
        img.save(path, optimize=True)
        print("phone", path.name, img.size)


SHOTS = [
    ("welcome", "Networking, reimagined.", "People, events, and experts in one place."),
    ("people", "Meet people who fit.", "Goals and expertise, not just job titles."),
    ("events", "Events worth showing up for.", "Nearby gatherings, plus Luma and Eventbrite."),
    ("person", "See why you match.", "Shared interests, mutuals, and a clear fit."),
    ("profile", "A profile with a past.", "Experience and expertise, in your own words."),
    ("relations", "Bring your friends along.", "Invite them, or import your LinkedIn network."),
]

if __name__ == "__main__":
    icon()
    feature()
    screenshots(SHOTS)
