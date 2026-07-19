import base64, json, urllib.request, ssl

ctx = ssl.create_default_context()
ctx.check_hostname = False
ctx.verify_mode = ssl.CERT_NONE

img_path = r" D:\\1052-OS\\data\\agent-workspace\\峡谷萌宠系列\\04_images\\ep01\\shot01_stargate_glow.png\
with open(img_path, \rb\) as f:
 b64 = base64.b64encode(f.read()).decode()

payload = json.dumps({\data\: b64, \name\: \shot01_stargate_glow.png\}).encode()
req = urllib.request.Request(
 \http://119.29.168.239:8897/upload\,
 data=payload,
 headers={\Content-Type\: \application/json\}
)
resp = urllib.request.urlopen(req, context=ctx)
print(resp.read().decode())
