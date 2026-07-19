#!/usr/bin/env python
import sys
import json
from pathlib import Path
from graphify.detect import detect

print("Starting detection...", flush=True)
try:
    result = detect(Path('F:/Civil Engineering Knowledge-base'))
    print("Detection done, writing result...", flush=True)
    with open('D:/1052-OS/detect_result.json', 'w', encoding='utf-8') as f:
        json.dump(result, f, indent=2)
    print("Detection complete")
except Exception as e:
    print(f"Error: {e}", flush=True, file=sys.stderr)
    import traceback
    traceback.print_exc(file=sys.stderr)
    sys.exit(1)
