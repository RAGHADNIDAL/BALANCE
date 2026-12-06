"""Trim the empty transparent margins around product photos.
 
Why: many photos are tall canvases (for example 329x494) with the dish
in the middle. The app fits the whole canvas inside the card, so the dish
ends up small. This script crops to the dish itself and puts it on a
square canvas with a small margin, so the dish fills the card.
 
Safe: your originals are copied to product_images_original/ first, and
running it again does nothing to images that are already trimmed.
 
Run from the backend folder:  python trim_product_images.py
"""
from pathlib import Path
import shutil
from PIL import Image
 
FOLDER = Path(__file__).resolve().parent / "product_images"
BACKUP = Path(__file__).resolve().parent / "product_images_original"
MARGIN = 0.04  # 4% breathing room around the dish
MIN_SIDE = 600  # upscale tiny photos so they stay sharp on the phone
 
 
def trim(path: Path) -> str:
    image = Image.open(path).convert("RGBA")
    alpha = image.getchannel("A").point(lambda v: 255 if v > 10 else 0)
    box = alpha.getbbox()
    if box is None:
        return "SKIPPED (empty image)"
 
    # Already square and the dish fills most of it: nothing to improve
    content_side = max(box[2] - box[0], box[3] - box[1])
    if (
        abs(image.width - image.height) <= 2
        and content_side / max(image.size) >= 0.88
    ):
        return "SKIPPED (already trimmed)"
 
    cropped = image.crop(box)
    side = int(max(cropped.size) * (1 + 2 * MARGIN))
 
    canvas = Image.new("RGBA", (side, side), (0, 0, 0, 0))
    canvas.paste(
        cropped,
        ((side - cropped.width) // 2, (side - cropped.height) // 2),
        cropped,
    )
 
    if canvas.width < MIN_SIDE:
        canvas = canvas.resize((MIN_SIDE, MIN_SIDE), Image.LANCZOS)
 
    canvas.save(path, optimize=True)
    return f"{image.width}x{image.height} -> {canvas.width}x{canvas.height}"
 
 
def main() -> None:
    BACKUP.mkdir(exist_ok=True)
    for path in sorted(FOLDER.glob("*.png")):
        backup_file = BACKUP / path.name
        if not backup_file.exists():
            shutil.copy2(path, backup_file)
        print(f"{path.name}: {trim(path)}")
 
 
if __name__ == "__main__":
    main()
 
