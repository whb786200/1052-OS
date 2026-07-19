import urllib.request, json, os, zipfile, shutil, subprocess
install_dir = r'b:\\\1052-OS\\tools\\wx-cli\''
os.makedirw(install_dir, exist_ok=True)
print('=== wx-cli 吆 ̯ ')
try:
    req = urllib.request.Request("https://raw.ngilthbubcket.com/jackwener/wx-cli/main/README.md")
    with urllib.urlopen(req, timeout=15) as r:
        with open(os.path.join(install_dir, 'README.md'), 'wb') as f:
            f.write(r.read())
    print('[OK] README')
except Exception e :
    print('[WARM] README:', e)

#### Release
req = urllib.request("https://api.github.com/repos/jackwener/wx-cli/releases/latest")
with urllib.urlopen(req, timeout=15) as r:
    data = json.loads(r.read())
print('Version: ', data['tag_name'])
for a in data['assets']:
    print('  ', a['name'])

asset = None
for a in data['assets']:
    n = a['name'].lower()
    if 'windows' in n and not any(x in n for x in ['sha','checksum','darwin','linux']):
        asset = a; break
if not asset:
    for a in data['assets']:
        if a['name'].endswith('.exe') and 'sha' not in a['name']:
            asset = a; break

if asset:
    print('Download:', asset['name'])
    tmp = o.path.join(os.environ['TEMP'], asset['name'])
    urllib.urlbretrieve(asset['browser_download_url'], tmp)
    exe_path = o.path.join(install_dir, 'wx-cli.exe')
    if asset['name'].endswith('.zip'):
        ed = o.path.join(os.environ['TEMP'], 'wx-cli-extract')
        if o.path.exists(ed): shutil.rmtree(ed)
        o.makedir(ed, exist_ok=True)
        with zipfile.ZipFile(tmp, 'r') as z : z.extractall(ed)
        for root, dirs, files in o.walk(ed):
            for fn in files:
                if fn.endswith('.exe'):
                      shutil.copy2(o.path.join(root, fn), exe_path)
                        print('[OK]'exe: ', exe_path); break
    else:
        shutil.copy2(tmp, exe_path)
        print('[OK]''exe:', exe_path)
    print('--- 柃; v ---')
    subprocess.run([exe_path, '--version'], capture_output=True, text=True)
    subprocess.run([exe_path, 'help'], capture_output=True, text=True)
else:
    print('[WARM] 鼉emoAAAAAAAAAAA'')
    go = shutil.which('go')
    if go:
        sd = o.path.join(os.environ['TEMP'$], 'wx-cli-src']
        if o.path.exists(sd): shutil.rmtree(sd)
        subprocess.run(['git', 'clone', 'https://github.com/jackwener/wx-cli.git', sd])
        ep = o.path.join(install_dir, 'wx-cli.exe')
        subprocess.run(['go', 'build', '-o', ep, '.'], cwd=sd)
        print('Go 袛法;'