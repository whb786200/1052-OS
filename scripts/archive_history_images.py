from __future__ import annotations

import shutil
import sys
from pathlib import Path


def main() -> int:
    if len(sys.argv) < 4 or (len(sys.argv) - 2) % 2 != 0:
        print(
            "Usage: python scripts/archive_history_images.py <target_dir> <src1> <dst_name1> [<src2> <dst_name2> ...]"
        )
        return 2

    target_dir = Path(sys.argv[1])
    target_dir.mkdir(parents=True, exist_ok=True)

    pairs = sys.argv[2:]
    for i in range(0, len(pairs), 2):
        src = Path(pairs[i])
        dst_name = pairs[i + 1]
        if not src.exists():
            print(f"MISSING: {src}")
            return 1
        dst = target_dir / dst_name
        shutil.copy2(src, dst)
        print(dst)

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
