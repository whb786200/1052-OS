"""Generate batch file lists for uncached files."""
import os
from pathlib import Path

uncached_file = Path(r'D:\1052-OS\.graphify_uncached_dgby.txt')
lines = [l.strip() for l in uncached_file.read_text(encoding='utf-8').splitlines() if l.strip()]

batch_size = 25
batches = []
for i in range(0, len(lines), batch_size):
    batch = lines[i:i+batch_size]
    batches.append(batch)

out_dir = Path(r'D:\1052-OS\graphify-out')
for idx, batch in enumerate(batches):
    batch_file = out_dir / f'dgby_batch_{idx+1:03d}.txt'
    batch_file.write_text('\n'.join(batch), encoding='utf-8')

print(f'Total files: {len(lines)}')
print(f'Batches: {len(batches)} (size ~{batch_size})')
print(f'Batch files written to graphify-out/')
