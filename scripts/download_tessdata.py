"""
Download Tesseract Chinese language data for local OCR.
Run this when internet is available.

Usage:
  python scripts/download_tessdata.py

This will download chi_sim.traineddata and place it in the Tesseract tessdata directory.
"""
import os
import platform
import urllib.request
import urllib.error
import sys

# Known mirrors for tessdata (tried in order)
MIRRORS = [
    # Try env var first
    os.environ.get("TESSDATA_MIRROR"),
    # GitHub (original)
    "https://github.com/tesseract-ocr/tessdata/raw/main",
    # Chinese mirrors
    "https://gitee.com/mirrors/tesseract-ocr-tessdata/raw/master",
    "https://mirror.ghproxy.com/https://github.com/tesseract-ocr/tessdata/raw/main",
]

FILES = [
    ("chi_sim.traineddata", "Chinese Simplified (required for Chinese OCR)"),
    ("eng.traineddata", "English (usually already installed)"),
]


def find_tessdata_dir() -> str | None:
    """Locate the Tesseract tessdata directory."""
    # Check TESSDATA_PREFIX env var
    prefix = os.environ.get("TESSDATA_PREFIX")
    if prefix:
        candidate = os.path.join(prefix, "tessdata")
        if os.path.isdir(candidate):
            return candidate
        if os.path.isdir(prefix):
            return prefix

    # Common install paths
    if platform.system() == "Windows":
        candidates = [
            r"C:\Program Files\Tesseract-OCR\tessdata",
            r"C:\Program Files (x86)\Tesseract-OCR\tessdata",
        ]
    elif platform.system() == "Darwin":
        candidates = [
            "/usr/local/share/tessdata",
            "/opt/homebrew/share/tessdata",
            "/usr/share/tessdata",
        ]
    else:  # Linux
        candidates = [
            "/usr/share/tesseract-ocr/5/tessdata",
            "/usr/share/tesseract-ocr/4.00/tessdata",
            "/usr/share/tessdata",
            "/usr/local/share/tessdata",
        ]

    for candidate in candidates:
        if os.path.isdir(candidate):
            return candidate

    return None


def download_file(url: str, dest: str) -> bool:
    """Download a single file, return True on success."""
    try:
        print(f"  Downloading: {url}")
        urllib.request.urlretrieve(url, dest)
        size = os.path.getsize(dest)
        print(f"    ✓ {size / 1024 / 1024:.1f} MB")
        return True
    except (urllib.error.URLError, urllib.error.HTTPError, OSError) as e:
        print(f"    ✗ {e}")
        return False


def main():
    tessdata_dir = find_tessdata_dir()
    if not tessdata_dir:
        print("Error: Cannot find Tesseract tessdata directory.")
        print("Please set TESSDATA_PREFIX environment variable to your Tesseract installation.")
        sys.exit(1)

    print(f"Tessdata directory: {tessdata_dir}")
    print()

    for filename, description in FILES:
        dest = os.path.join(tessdata_dir, filename)
        if os.path.exists(dest):
            size = os.path.getsize(dest)
            print(f"{filename} ({description}): already exists ({size / 1024 / 1024:.1f} MB)")
            continue

        print(f"{filename} ({description}): not found, downloading...")
        downloaded = False
        for mirror in MIRRORS:
            if not mirror:
                continue
            url = f"{mirror}/{filename}"
            if download_file(url, dest):
                downloaded = True
                break

        if not downloaded:
            print(f"  Failed to download {filename} from all mirrors.")
            print(f"  Please manually download and place it in: {tessdata_dir}")
            print(f"  URL: https://github.com/tesseract-ocr/tessdata/raw/main/{filename}")

    print()
    print("Done! Check Tesseract with:")
    print(f'  tesseract --list-langs')


if __name__ == "__main__":
    main()
