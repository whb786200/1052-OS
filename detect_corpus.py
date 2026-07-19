#!/usr/bin/env python
import json
from pathlib import Path
from graphify.detect import detect

try:
    result = detect(Path('F:/Civil Engineering Knowledge-base'))
    with open('detect_result.json', 'w', encoding='utf-8') as f:
        json.dump(result, f, indent=2)
    print("Detection complete")
except Exception as e:
    print(f"Error: {e}")
    import traceback
    traceback.print_exc()
