"""Build both galleries from one complete set of Chrome captures."""
from pathlib import Path
import re
import subprocess
import sys
import tempfile

from PIL import Image

from capture import ROOT, SCENES, capture

TOUR = ["projects", "history", "frames/actions", "frames/search", "branches", "changes", "menu", "compare",
        "edit", "settings", "authors", "server", "console", "console-compare"]
BASE = "https://raw.githubusercontent.com/LunevNF/EGit/gallery/docs/media/"


def ffmpeg(*args):
    subprocess.run(["ffmpeg", "-loglevel", "error", "-y", *args], check=True)


def build(folder, locale):
    gallery = ROOT/"docs/media"/locale/"README.md"
    text = gallery.read_text("utf8")
    prefix = BASE + ("ru/" if locale else "")
    if set(re.findall(re.escape(prefix)+r"([a-z-]+)\.jpg", text)) != set(SCENES):
        raise ValueError(f"Gallery and scenes differ in {gallery}")
    for scene in SCENES:
        portrait = scene.endswith("portrait")
        source = folder/(scene+".jpg")
        with Image.open(source) as image:
            expected = (1080, 1920) if portrait else (1920, 1080)
            if image.size != expected or source.stat().st_size < 40000:
                raise ValueError(f"Unexpected capture {source}")
            image.load()
        sizes = {"thumb": 400 if portrait else 640}
        if scene in ("history", "console"):
            sizes["preview"] = 1120
        for suffix, width in sizes.items():
            ffmpeg("-i", source, "-vf", f"scale={width}:-2:flags=lanczos",
                   "-quality", "89", folder/f"{scene}-{suffix}.webp")
    with tempfile.TemporaryDirectory() as work:
        sequence = Path(work)/"tour.txt"
        sequence.write_text("".join(f"file '{(folder/(scene+'.jpg')).resolve().as_posix()}'\nduration 2.6\n"
                                    for scene in TOUR), "utf8")
        ffmpeg("-f", "concat", "-safe", "0", "-i", sequence,
               "-filter_complex", "scale=1280:720:flags=lanczos,split[a][b];[a]palettegen[p];[b][p]paletteuse=dither=bayer:bayer_scale=4",
               "-fps_mode", "vfr", "-final_delay", "300", "-loop", "0", folder/"tour.gif")
    with Image.open(folder/"tour.gif") as gif:
        if gif.n_frames != len(TOUR):
            raise ValueError("Incomplete tour")
    for frame in ('actions', 'search'):
        (folder/'frames'/(frame+'.jpg')).unlink()
    (folder/'frames').rmdir()
    # Keep a browsable, self-contained gallery at each media commit.
    page = text.replace(prefix, "").replace("](explorer.svg)", "](https://github.com/LunevNF/EGit/blob/main/docs/media/"+("ru/" if locale else "")+"explorer.svg)")
    page = re.sub(r"\]\((?:\.\./)+(?=README.md#|shell.md)", "](https://github.com/LunevNF/EGit/blob/main/", page)
    page = page.replace("/main/shell.md", "/main/docs/shell.md")
    (folder/"README.md").write_text(page, "utf8")


if __name__ == "__main__":
    output = Path(sys.argv[1])
    capture(output)
    for lang in ("", "ru"):
        build(output/lang, lang)
