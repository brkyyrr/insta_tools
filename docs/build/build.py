"""Rehber görsellerini üretir: araçların gerçek panelleri örnek kişilerle çizilir, docs/img altına WebP yazılır.
Kullanım: python docs/build/build.py [ad ...]   (Chrome ve Pillow gerekir)"""
import functools, http.server, os, subprocess, sys, tempfile, threading
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from PIL import Image, ImageChops

ROOT = Path(__file__).resolve().parents[2]
NAMES = ["baslangic", "takip-etmeyenler", "takipten-cikanlar", "yorumcu-takipci", "takip-istekleri", "uyuyan-hesaplar"]
CHROME = os.environ.get("CHROME", r"C:\Program Files\Google\Chrome\Application\chrome.exe")


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def shoot(name, port, tmp):
    png = Path(tmp) / f"{name}.png"
    subprocess.run([CHROME, "--headless=new", "--hide-scrollbars", "--force-device-scale-factor=2", "--window-size=990,800",
                    f"--user-data-dir={Path(tmp) / name}", "--virtual-time-budget=15000", f"--screenshot={png}",
                    f"http://127.0.0.1:{port}/docs/build/guide.html?{name}"], check=True, timeout=60, capture_output=True)
    img = Image.open(png).convert("RGB")
    box = ImageChops.difference(img, Image.new("RGB", img.size, img.getpixel((2, 2)))).getbbox()
    img = img.crop((0, 0, 1980, min(img.height, box[3] + 60)))
    img.save(ROOT / "docs" / "img" / f"{name}.webp", quality=88, method=6)
    return f"{name}: {img.size}"


if __name__ == "__main__":
    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=str(ROOT)))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as tmp, ThreadPoolExecutor(3) as pool:
        for line in pool.map(lambda n: shoot(n, server.server_port, tmp), sys.argv[1:] or NAMES):
            print(line)
