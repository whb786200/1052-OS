"""
Refresh Quark Drive cookie through a visible browser login.

This script never prints the cookie value. It saves the cookie to
config/settings.json only after the Quark Drive API validates it.
"""

from __future__ import annotations

import asyncio
import argparse
import json
from pathlib import Path
from urllib.parse import urlparse
from typing import Any

import requests
from playwright.async_api import async_playwright


ROOT = Path(__file__).resolve().parent
CONFIG_FILE = ROOT / "config" / "settings.json"
STORAGE_STATE_FILE = ROOT / "config" / "quark_storage_state.json"
DIAG_FILE = ROOT / "runs" / "refresh_cookie_diag.json"
PROFILE_DIR = ROOT / "chrome_profile"
PAN_URL = "https://pan.quark.cn/"
PAN_LIST_URL = "https://pan.quark.cn/list#/list/all"
VALIDATE_URL = "https://drive-pc.quark.cn/1/clouddrive/config"
FILE_SORT_URL = "https://drive-pc.quark.cn/1/clouddrive/file/sort"
EDGE_EXE = Path("C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe")
DEFAULT_LOGIN_TIMEOUT = 180
DEFAULT_POLL_INTERVAL = 3


def load_config() -> dict[str, Any]:
    if CONFIG_FILE.exists():
        return json.loads(CONFIG_FILE.read_text(encoding="utf-8-sig"))
    return {}


def save_config(config: dict[str, Any]) -> None:
    CONFIG_FILE.parent.mkdir(parents=True, exist_ok=True)
    CONFIG_FILE.write_text(json.dumps(config, ensure_ascii=False, indent=2), encoding="utf-8")


def save_diagnostics(data: dict[str, Any]) -> None:
    DIAG_FILE.parent.mkdir(parents=True, exist_ok=True)
    DIAG_FILE.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")


def cookie_domain_matches(cookie_domain: str, host: str) -> bool:
    domain = cookie_domain.lstrip(".").lower()
    host = host.lower()
    return host == domain or host.endswith("." + domain)


def cookie_string(cookies: list[dict[str, Any]], target_url: str | None = None) -> str:
    target_host = urlparse(target_url).hostname if target_url else None
    seen: dict[str, str] = {}
    for cookie in cookies:
        if target_host and not cookie_domain_matches(str(cookie.get("domain", "")), target_host):
            continue
        name = cookie.get("name")
        value = cookie.get("value")
        if name and value is not None:
            seen[name] = value
    return "; ".join(f"{name}={value}" for name, value in seen.items())


def quark_cookie_string(cookies: list[dict[str, Any]]) -> str:
    seen: dict[str, str] = {}
    for cookie in cookies:
        domain = str(cookie.get("domain", "")).lower()
        if "quark.cn" not in domain:
            continue
        name = cookie.get("name")
        value = cookie.get("value")
        if name and value is not None:
            seen[name] = value
    return "; ".join(f"{name}={value}" for name, value in seen.items())


async def collect_cookie(context) -> tuple[str, list[dict[str, Any]]]:
    cookies = await context.cookies()
    cookie = cookie_string(cookies, VALIDATE_URL)
    if "ctoken=" not in cookie or "b-user-id=" not in cookie:
        cookie = quark_cookie_string(cookies)
    return cookie, cookies


async def capture_drive_cookie(request, captured: dict[str, str]) -> None:
    if "drive-pc.quark.cn" not in request.url:
        return
    try:
        headers = await request.all_headers()
    except Exception:
        headers = getattr(request, "headers", {}) or {}
    cookie = headers.get("cookie") or headers.get("Cookie") or ""
    if cookie:
        captured["last"] = cookie
        if "ctoken=" in cookie and "b-user-id=" in cookie:
            captured["best"] = cookie


async def capture_quark_response(response, network_log: list[dict[str, Any]]) -> None:
    parsed = urlparse(response.url)
    host = parsed.hostname or ""
    if "quark.cn" not in host:
        return
    entry: dict[str, Any] = {
        "host": host,
        "path": parsed.path,
        "status": response.status,
    }
    content_type = response.headers.get("content-type", "")
    if "json" in content_type:
        try:
            data = await response.json()
            if isinstance(data, dict):
                entry["code"] = data.get("code")
                entry["message"] = data.get("message") or data.get("msg") or ""
        except Exception:
            entry["json_error"] = True
    network_log.append(entry)
    del network_log[:-80]


async def warm_drive_pc_session(context, page) -> None:
    params = {
        "_input_charset": "utf-8",
        "_output_charset": "utf-8",
    }
    try:
        if "pan.quark.cn/list" not in page.url:
            await page.goto(PAN_LIST_URL, wait_until="domcontentloaded", timeout=60000)
            await page.wait_for_timeout(2000)
        else:
            await page.reload(wait_until="domcontentloaded", timeout=60000)
            await page.wait_for_timeout(2000)
    except Exception:
        pass

    try:
        await context.request.get(
            VALIDATE_URL,
            params=params,
            headers={
                "Referer": PAN_URL,
                "Accept": "application/json, text/plain, */*",
            },
            timeout=5000,
        )
    except Exception:
        pass

    try:
        await page.evaluate(
            """async (url) => {
                try {
                    await fetch(url + "?_input_charset=utf-8&_output_charset=utf-8", {
                        credentials: "include",
                        mode: "no-cors"
                    });
                } catch (error) {
                    return null;
                }
            }""",
            VALIDATE_URL,
        )
    except Exception:
        pass


def request_json(url: str, cookie: str, params: dict[str, str]) -> tuple[dict[str, Any] | None, str]:
    headers = {
        "Cookie": cookie,
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
        "Referer": PAN_URL,
        "Accept": "application/json, text/plain, */*",
    }
    try:
        response = requests.get(url, headers=headers, params=params, timeout=15)
        if not response.text.strip():
            return None, f"empty response status={response.status_code}"
        try:
            return response.json(), "json"
        except Exception:
            content_type = response.headers.get("content-type", "")
            return None, f"non-json response status={response.status_code} content-type={content_type}"
    except Exception as exc:
        return None, f"validation request failed: {exc}"


def validate_cookie(cookie: str) -> tuple[bool, str]:
    base_params = {
        "_input_charset": "utf-8",
        "_output_charset": "utf-8",
    }
    data, reason = request_json(VALIDATE_URL, cookie, base_params)
    if data is not None:
        if data.get("code") == 0:
            return True, "valid"
        message = data.get("message") or data.get("msg") or "unknown"
        reason = f"config code={data.get('code')} message={message}"

    list_params = {
        **base_params,
        "pr": "ucpro",
        "fr": "pc",
        "uc_param_str": "",
        "pdir_fid": "0",
        "_page": "1",
        "_size": "1",
        "_fetch_total": "1",
        "_fetch_sub_dirs": "0",
        "_sort": "file_type:asc,file_name:asc",
    }
    data, list_reason = request_json(FILE_SORT_URL, cookie, list_params)
    if data is not None:
        if data.get("code") == 0:
            return True, "valid via file list"
        message = data.get("message") or data.get("msg") or "unknown"
        return False, f"file-list code={data.get('code')} message={message}"

    return False, f"{reason}; file-list {list_reason}"


async def validate_in_browser(page) -> tuple[bool, str]:
    api_url = (
        FILE_SORT_URL
        + "?_input_charset=utf-8&_output_charset=utf-8"
        + "&pr=ucpro&fr=pc&uc_param_str=&pdir_fid=0"
        + "&_page=1&_size=1&_fetch_total=1&_fetch_sub_dirs=0"
        + "&_sort=file_type%3Aasc%2Cfile_name%3Aasc"
    )
    try:
        result = await page.evaluate(
            """async (url) => {
                try {
                    const response = await fetch(url, {
                        credentials: "include",
                        mode: "cors",
                        headers: { "Accept": "application/json, text/plain, */*" }
                    });
                    const text = await response.text();
                    return {
                        ok: response.ok,
                        status: response.status,
                        contentType: response.headers.get("content-type") || "",
                        text: text.slice(0, 1000)
                    };
                } catch (error) {
                    return { error: String(error) };
                }
            }""",
            api_url,
        )
    except Exception as exc:
        return False, f"browser validation exception: {exc}"

    if result.get("error"):
        return False, f"browser fetch error: {result['error']}"

    text = result.get("text", "")
    try:
        data = json.loads(text)
    except Exception:
        return False, f"browser non-json status={result.get('status')} content-type={result.get('contentType')}"

    if data.get("code") == 0:
        return True, "valid in browser"
    message = data.get("message") or data.get("msg") or "unknown"
    return False, f"browser code={data.get('code')} message={message}"


async def main() -> int:
    parser = argparse.ArgumentParser(description="Refresh Quark Drive cookie.")
    parser.add_argument("--login-timeout", type=int, default=DEFAULT_LOGIN_TIMEOUT, help="Max seconds to wait for login")
    parser.add_argument("--poll-interval", type=int, default=DEFAULT_POLL_INTERVAL, help="Seconds between validation attempts")
    args = parser.parse_args()

    print("[1/4] Opening Quark Drive browser...")
    async with async_playwright() as playwright:
        launch_kwargs: dict[str, Any] = {
            "user_data_dir": str(PROFILE_DIR),
            "headless": False,
            "args": ["--disable-blink-features=AutomationControlled"],
        }
        if EDGE_EXE.exists():
            launch_kwargs["executable_path"] = str(EDGE_EXE)
            print(f"      Using system Edge: {EDGE_EXE}")

        context = await playwright.chromium.launch_persistent_context(**launch_kwargs)
        page = context.pages[0] if context.pages else await context.new_page()
        captured_drive_cookie: dict[str, str] = {"last": "", "best": ""}
        network_log: list[dict[str, Any]] = []
        page.on(
            "request",
            lambda request: asyncio.create_task(capture_drive_cookie(request, captured_drive_cookie)),
        )
        page.on(
            "response",
            lambda response: asyncio.create_task(capture_quark_response(response, network_log)),
        )
        await page.goto(PAN_URL, wait_until="domcontentloaded", timeout=60000)

        print("[2/4] Please log in to Quark Drive in the opened browser.")
        print(f"      Waiting up to {args.login_timeout} seconds for a valid login; no terminal input is required.")
        cookie = ""
        cookies = []
        browser_ok = False
        browser_reason = "not checked"
        max_attempts = max(1, args.login_timeout // max(args.poll_interval, 1))
        warmed = False
        for attempt in range(max_attempts):
            cookie, cookies = await collect_cookie(context)
            if captured_drive_cookie.get("best"):
                cookie = captured_drive_cookie["best"]
            if "ctoken=" in cookie and "b-user-id=" in cookie and not warmed:
                print("      Login fields detected; warming drive-pc session...")
                await warm_drive_pc_session(context, page)
                warmed = True
                cookie, cookies = await collect_cookie(context)
                if captured_drive_cookie.get("best"):
                    cookie = captured_drive_cookie["best"]
            elif warmed and attempt > 0 and attempt % 10 == 0:
                print("      Refreshing Quark file-list page to trigger drive session...")
                await warm_drive_pc_session(context, page)
                cookie, cookies = await collect_cookie(context)
                if captured_drive_cookie.get("best"):
                    cookie = captured_drive_cookie["best"]
            ok, _ = validate_cookie(cookie)
            if not ok:
                browser_ok, browser_reason = await validate_in_browser(page)
            if ok or browser_ok:
                break
            if attempt == 0 or (attempt + 1) % 10 == 0:
                remaining = max(0, args.login_timeout - ((attempt + 1) * args.poll_interval))
                print(f"      Still waiting... {remaining}s left")
            await page.wait_for_timeout(max(args.poll_interval, 1) * 1000)
        print(f"[3/4] Cookie fields collected: {len(cookies)}")
        print(f"      Cookie length: {len(cookie)}")
        print(f"      Captured drive-pc Cookie: {'yes' if captured_drive_cookie.get('last') else 'no'}")
        print(f"      Has ctoken: {'yes' if 'ctoken=' in cookie else 'no'}")
        print(f"      Has b-user-id: {'yes' if 'b-user-id=' in cookie else 'no'}")
        print(f"      Has _UP_F7E_8D_: {'yes' if '_UP_F7E_8D_=' in cookie else 'no'}")

        if captured_drive_cookie.get("best"):
            cookie = captured_drive_cookie["best"]
        ok, reason = validate_cookie(cookie)
        if not ok:
            browser_ok, browser_reason = await validate_in_browser(page)
        if not ok and browser_ok:
            config = load_config()
            config["quark_cookie"] = cookie
            save_config(config)
            await context.storage_state(path=str(STORAGE_STATE_FILE))
            print(f"[4/4] Browser validation passed; config and storage state were updated.")
            print(f"      Storage state: {STORAGE_STATE_FILE}")
            print("      Note: raw Cookie validation still failed, so use browser-backed flows for Quark if needed.")
            await context.close()
            return 0

        if not ok:
            save_diagnostics(
                {
                    "current_url": page.url,
                    "cookie_field_count": len(cookies),
                    "cookie_length": len(cookie),
                    "captured_drive_cookie": bool(captured_drive_cookie.get("last")),
                    "captured_best_cookie": bool(captured_drive_cookie.get("best")),
                    "has_ctoken": "ctoken=" in cookie,
                    "has_b_user_id": "b-user-id=" in cookie,
                    "has_up_f7e": "_UP_F7E_8D_=" in cookie,
                    "validation_error": reason,
                    "browser_validation": browser_reason,
                    "network_log": network_log[-40:],
                }
            )
            print(f"[error] Cookie validation failed: {reason}")
            print(f"        Browser validation: {browser_reason}")
            print("        Timeout reached. Make sure the file list is visible, then run this script again.")
            print(f"        Diagnostic saved: {DIAG_FILE}")
            await context.close()
            return 1

        config = load_config()
        config["quark_cookie"] = cookie
        save_config(config)
        await context.storage_state(path=str(STORAGE_STATE_FILE))
        print(f"[4/4] Cookie validation passed and config was updated: {CONFIG_FILE}")
        print(f"      Storage state: {STORAGE_STATE_FILE}")
        await context.close()
        return 0


if __name__ == "__main__":
    raise SystemExit(asyncio.run(main()))
