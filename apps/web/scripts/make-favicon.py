from PIL import Image
from pathlib import Path

root = Path(__file__).resolve().parents[1]
src = Image.open(root / "public" / "giwalaunchpad-logo.png").convert("RGBA")
pub = root / "public"
app = root / "src" / "app"


def save_png(size: int, path: Path) -> None:
    src.resize((size, size), Image.Resampling.LANCZOS).save(
        path, format="PNG", optimize=True
    )


save_png(16, pub / "favicon-16.png")
save_png(32, pub / "favicon-32.png")
save_png(48, pub / "favicon-48.png")
save_png(180, pub / "apple-touch-icon.png")
save_png(512, app / "icon.png")
save_png(180, app / "apple-icon.png")

src.resize((48, 48), Image.Resampling.LANCZOS).save(
    pub / "favicon.ico",
    format="ICO",
    sizes=[(16, 16), (32, 32), (48, 48)],
)
print("favicon assets ready")
