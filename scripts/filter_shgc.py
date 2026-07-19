import json
lines = open('.graphify_uncached.txt', encoding='utf-8').read().strip().split('\n')
shgc = [l for l in lines if '社会观察' in l]
print(f'SocialWatch files: {len(shgc)}')
print(f'Other dirs: {len(lines) - len(shgc)}')
# Save only 社会观察 to a separate file for processing
with open('.graphify_uncached_shgc.txt', 'w', encoding='utf-8') as f:
    f.write('\n'.join(shgc))
print(f'Saved {len(shgc)} files to .graphify_uncached_shgc.txt')
