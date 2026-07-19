"""
Windows DPAPI Vault — 敏感信息加密存储
用 Windows 原生 CryptProtectData / CryptUnprotectData 加密，
密钥绑定当前用户+本机。无需额外依赖，纯 ctypes 调用。
"""
import ctypes, json, os
from ctypes import wintypes

crypt32 = ctypes.windll.crypt32
kernel32 = ctypes.windll.kernel32
CRYPTPROTECT_UI_FORBIDDEN = 0x1

class DATA_BLOB(ctypes.Structure):
    _fields_ = [("cbData", wintypes.DWORD), ("pbData", ctypes.POINTER(ctypes.c_ubyte))]

def _protect(plaintext: bytes) -> bytes:
    data_in = DATA_BLOB(len(plaintext), ctypes.cast(ctypes.create_string_buffer(plaintext, len(plaintext)), ctypes.POINTER(ctypes.c_ubyte)))
    data_out = DATA_BLOB()
    if not crypt32.CryptProtectData(ctypes.byref(data_in), "wechat-daily-summary", None, None, None, CRYPTPROTECT_UI_FORBIDDEN, ctypes.byref(data_out)):
        raise OSError("CryptProtectData failed")
    result = ctypes.string_at(data_out.pbData, data_out.cbData)
    kernel32.LocalFree(data_out.pbData)
    return result

def _unprotect(encrypted: bytes) -> bytes:
    data_in = DATA_BLOB(len(encrypted), ctypes.cast(ctypes.create_string_buffer(encrypted, len(encrypted)), ctypes.POINTER(ctypes.c_ubyte)))
    data_out = DATA_BLOB()
    if not crypt32.CryptUnprotectData(ctypes.byref(data_in), None, None, None, None, CRYPTPROTECT_UI_FORBIDDEN, ctypes.byref(data_out)):
        raise OSError("CryptUnprotectData failed — 可能换了电脑或用户")
    result = ctypes.string_at(data_out.pbData, data_out.cbData)
    kernel32.LocalFree(data_out.pbData)
    return result

def seal(key: str, value: str, vault_path: str = "vault.json") -> None:
    vault = {}
    if os.path.exists(vault_path):
        with open(vault_path, "r", encoding="utf-8") as f: vault = json.load(f)
    encrypted = _protect(value.encode("utf-8"))
    vault[key] = encrypted.hex()
    with open(vault_path, "w", encoding="utf-8") as f: json.dump(vault, f, indent=2)
    print(f"[OK] '{key}' encrypted -> {vault_path}")

def reveal(key: str, vault_path: str = "vault.json") -> str:
    if not os.path.exists(vault_path): raise FileNotFoundError(f"Vault file not found: {vault_path}")
    with open(vault_path, "r", encoding="utf-8") as f: vault = json.load(f)
    if key not in vault: raise KeyError(f"Key '{key}' not found in vault")
    return _unprotect(bytes.fromhex(vault[key])).decode("utf-8")

def load_config_with_vault(config_path: str = "config.json", vault_path: str = "vault.json") -> dict:
    with open(config_path, "r", encoding="utf-8-sig") as f: config = json.load(f)
    for k, v in config.items():
        if isinstance(v, str) and v.startswith("!vault:"):
            try:
                config[k] = reveal(v[7:], vault_path)
            except (FileNotFoundError, KeyError, OSError, ValueError):
                config[k] = ""
    return config

if __name__ == "__main__":
    import sys
    if len(sys.argv) >= 3 and sys.argv[1] == "seal": seal(sys.argv[2], sys.argv[3])
    elif len(sys.argv) >= 2 and sys.argv[1] == "reveal": print(reveal(sys.argv[2]))
    else: print("Usage: python vault.py seal <key> <value>\n       python vault.py reveal <key>")
