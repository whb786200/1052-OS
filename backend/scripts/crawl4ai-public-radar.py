"""Collect public web pages with Crawl4AI for the market-demand radar.

This runner is intentionally limited to public HTTP(S) pages. It does not
accept cookies, proxy settings, browser profiles, injected JavaScript, or
platform login state. The TypeScript wrapper imports only page/link metadata
into the candidate pool; it does not create comment evidence.
"""

from __future__ import annotations

import argparse
import asyncio
import ipaddress
import json
import os
import socket
import subprocess
import sys
import tempfile
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any
from urllib.request import urlopen
from urllib.parse import urlsplit, urlunsplit

from crawl4ai import AsyncWebCrawler, BrowserConfig, CacheMode, CrawlerRunConfig


MAX_URLS = 100
MAX_PAGE_TIMEOUT_MS = 60_000
DEFAULT_PAGE_TIMEOUT_MS = 30_000
DEFAULT_MAX_MARKDOWN_CHARS = 12_000
DEFAULT_MAX_LINKS = 30


def ignore_closed_pipe_unraisable(unraisable: sys.UnraisableHookArgs) -> None:
    error = unraisable.exc_value
    if isinstance(error, ValueError) and "I/O operation on closed pipe" in str(error):
        return
    sys.__unraisablehook__(unraisable)


sys.unraisablehook = ignore_closed_pipe_unraisable


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Crawl public pages with Crawl4AI.")
    parser.add_argument("--url", action="append", default=[], help="Public HTTP(S) URL; repeatable.")
    parser.add_argument("--urls-file", help="UTF-8 file with one public URL per line.")
    parser.add_argument("--output", required=True, help="JSON output path.")
    parser.add_argument("--max-urls", type=int, default=20)
    parser.add_argument("--max-links", type=int, default=DEFAULT_MAX_LINKS)
    parser.add_argument("--max-markdown-chars", type=int, default=DEFAULT_MAX_MARKDOWN_CHARS)
    parser.add_argument("--page-timeout-ms", type=int, default=DEFAULT_PAGE_TIMEOUT_MS)
    parser.add_argument("--browser-channel", default="msedge", choices=["msedge", "chromium"])
    parser.add_argument("--verbose", action="store_true")
    parser.add_argument("--dry-run", action="store_true", help="Validate and write the plan without opening a browser.")
    return parser.parse_args()


def utc_now() -> str:
    return datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")


def normalize_url(value: str) -> str:
    parsed = urlsplit(value.strip())
    return urlunsplit((parsed.scheme.lower(), parsed.netloc, parsed.path or "/", parsed.query, ""))


def public_url_reason(value: str) -> str | None:
    try:
        parsed = urlsplit(value.strip())
    except ValueError:
        return "invalid URL"

    if parsed.scheme.lower() not in {"http", "https"}:
        return "only http and https are allowed"
    if not parsed.hostname:
        return "missing hostname"
    if parsed.username or parsed.password:
        return "URL credentials are not allowed"
    if parsed.port not in {None, 80, 443}:
        return "non-standard ports are not allowed"

    hostname = parsed.hostname.rstrip(".").lower()
    if hostname in {"localhost", "localhost.localdomain"} or hostname.endswith((".localhost", ".local", ".internal")):
        return "local and internal hostnames are not allowed"

    try:
        addresses = {item[4][0] for item in socket.getaddrinfo(hostname, parsed.port or 443, type=socket.SOCK_STREAM)}
    except OSError as error:
        return f"DNS resolution failed: {error}"
    if not addresses:
        return "hostname did not resolve"

    for address in addresses:
        try:
            parsed_address = ipaddress.ip_address(address)
        except ValueError:
            return "resolved address is invalid"
        if not parsed_address.is_global:
            return f"resolved address is not public: {address}"
    return None


def read_urls(args: argparse.Namespace) -> tuple[list[str], list[dict[str, str]]]:
    values = list(args.url)
    if args.urls_file:
        values.extend(
            line.strip()
            for line in Path(args.urls_file).read_text(encoding="utf-8-sig").splitlines()
            if line.strip() and not line.lstrip().startswith("#")
        )

    accepted: list[str] = []
    rejected: list[dict[str, str]] = []
    seen: set[str] = set()
    for raw in values:
        url = normalize_url(raw)
        if not url or url in seen:
            continue
        seen.add(url)
        reason = public_url_reason(url)
        if reason:
            rejected.append({"url": raw, "reason": reason})
            continue
        accepted.append(url)

    limit = max(1, min(MAX_URLS, int(args.max_urls)))
    return accepted[:limit], rejected


def text_from_markdown(value: Any, limit: int) -> str:
    if value is None:
        return ""
    if isinstance(value, str):
        return value[:limit]
    for name in ("fit_markdown", "raw_markdown"):
        candidate = getattr(value, name, None)
        if isinstance(candidate, str):
            return candidate[:limit]
    return str(value)[:limit]


def result_metadata(result: Any) -> dict[str, Any]:
    value = getattr(result, "metadata", None)
    return value if isinstance(value, dict) else {}


def result_links(result: Any, limit: int) -> list[dict[str, str]]:
    value = getattr(result, "links", None)
    if not isinstance(value, dict):
        return []

    links: list[dict[str, str]] = []
    for kind in ("internal", "external"):
        entries = value.get(kind, [])
        if not isinstance(entries, list):
            continue
        for entry in entries:
            if not isinstance(entry, dict):
                continue
            href = entry.get("href")
            if not isinstance(href, str) or not href.startswith(("http://", "https://")):
                continue
            links.append({"kind": kind, "url": normalize_url(href), "text": str(entry.get("text") or "")[:240]})
            if len(links) >= limit:
                return links
    return links


def edge_executable() -> Path:
    roots = [
        os.environ.get("PROGRAMFILES(X86)"),
        os.environ.get("PROGRAMFILES"),
        os.environ.get("LOCALAPPDATA"),
    ]
    candidates = [
        Path(root) / "Microsoft" / "Edge" / "Application" / "msedge.exe"
        for root in roots
        if root
    ]
    for candidate in candidates:
        if candidate.is_file():
            return candidate
    raise FileNotFoundError("Microsoft Edge executable was not found")


def free_loopback_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as listener:
        listener.bind(("127.0.0.1", 0))
        return int(listener.getsockname()[1])


def launch_edge_cdp() -> tuple[subprocess.Popen[bytes], tempfile.TemporaryDirectory[str], str]:
    executable = edge_executable()
    port = free_loopback_port()
    profile = tempfile.TemporaryDirectory(prefix="crawl4ai-edge-")
    command = [
        str(executable),
        "--headless=new",
        "--no-first-run",
        "--no-default-browser-check",
        "--disable-component-update",
        "--disable-background-networking",
        f"--remote-debugging-port={port}",
        "--remote-debugging-address=127.0.0.1",
        f"--user-data-dir={profile.name}",
        "about:blank",
    ]
    creation_flags = getattr(subprocess, "CREATE_NO_WINDOW", 0)
    process = subprocess.Popen(command, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, creationflags=creation_flags)
    endpoint = f"http://127.0.0.1:{port}"
    deadline = time.monotonic() + 20
    while time.monotonic() < deadline:
        if process.poll() is not None:
            profile.cleanup()
            raise RuntimeError(f"Edge exited before CDP was ready: {process.returncode}")
        try:
            with urlopen(f"{endpoint}/json/version", timeout=1) as response:
                if response.status == 200:
                    return process, profile, endpoint
        except OSError:
            time.sleep(0.25)
    process.terminate()
    profile.cleanup()
    raise TimeoutError("Edge CDP did not become ready within 20 seconds")


def stop_edge_cdp(process: subprocess.Popen[bytes] | None, profile: tempfile.TemporaryDirectory[str] | None) -> None:
    if process is not None and process.poll() is None:
        process.terminate()
        try:
            process.wait(timeout=5)
        except subprocess.TimeoutExpired:
            process.kill()
            process.wait(timeout=5)
    if profile is not None:
        profile.cleanup()


def page_record(result: Any, url: str, max_markdown_chars: int, max_links: int) -> dict[str, Any]:
    metadata = result_metadata(result)
    markdown = text_from_markdown(getattr(result, "markdown", None), max_markdown_chars)
    title = str(metadata.get("title") or getattr(result, "title", None) or url).strip()
    description = str(metadata.get("description") or metadata.get("og:description") or "").strip()
    error_message = str(getattr(result, "error_message", "") or "").strip()
    return {
        "url": url,
        "finalUrl": str(getattr(result, "url", None) or url),
        "success": bool(getattr(result, "success", False)),
        "statusCode": getattr(result, "status_code", None),
        "title": title[:240],
        "description": description[:500],
        "markdown": markdown,
        "links": result_links(result, max_links),
        "error": error_message[:500],
        "metadata": metadata,
    }


async def crawl(args: argparse.Namespace, urls: list[str], rejected: list[dict[str, str]]) -> dict[str, Any]:
    payload: dict[str, Any] = {
        "generatedAt": utc_now(),
        "collector": "crawl4ai-local",
        "crawl4aiVersion": "0.9.1",
        "mode": "public-web-radar",
        "browserChannel": args.browser_channel,
        "dryRun": args.dry_run,
        "acceptedUrls": urls,
        "rejectedUrls": rejected,
        "results": [],
    }
    if args.dry_run:
        return payload

    edge_process: subprocess.Popen[bytes] | None = None
    edge_profile: tempfile.TemporaryDirectory[str] | None = None
    if args.browser_channel == "msedge":
        print(json.dumps({"stage": "edge-cdp-start"}), file=sys.stderr, flush=True)
        edge_process, edge_profile, cdp_url = launch_edge_cdp()
        browser_config = BrowserConfig(
            cdp_url=cdp_url,
            create_isolated_context=True,
            cdp_cleanup_on_close=False,
            ignore_https_errors=False,
            java_script_enabled=True,
            accept_downloads=False,
            enable_stealth=False,
            verbose=args.verbose,
        )
    else:
        browser_config = BrowserConfig(
            headless=True,
            chrome_channel="chromium",
            channel="chromium",
            ignore_https_errors=False,
            java_script_enabled=True,
            accept_downloads=False,
            use_persistent_context=False,
            enable_stealth=False,
            verbose=args.verbose,
        )
    run_config = CrawlerRunConfig(
        cache_mode=CacheMode.BYPASS,
        check_robots_txt=True,
        page_timeout=max(5_000, min(MAX_PAGE_TIMEOUT_MS, int(args.page_timeout_ms))),
        wait_until="domcontentloaded",
        remove_forms=True,
        exclude_all_images=True,
        process_iframes=False,
        capture_network_requests=False,
        capture_console_messages=False,
        verbose=args.verbose,
    )

    crawler = AsyncWebCrawler(config=browser_config)
    started = False
    try:
        print(json.dumps({"stage": "browser-start", "channel": args.browser_channel}), file=sys.stderr, flush=True)
        await asyncio.wait_for(crawler.start(), timeout=30)
        started = True
        for index, url in enumerate(urls):
            print(json.dumps({"stage": "crawl", "url": url}), file=sys.stderr, flush=True)
            try:
                result = await asyncio.wait_for(
                    crawler.arun(url=url, config=run_config),
                    timeout=(run_config.page_timeout / 1000) + 20,
                )
                payload["results"].append(page_record(result, url, args.max_markdown_chars, args.max_links))
            except Exception as error:  # Keep one bad public page from losing the batch.
                payload["results"].append({"url": url, "success": False, "error": str(error)[:500], "links": []})
            if index + 1 < len(urls):
                await asyncio.sleep(0.75)
    finally:
        if started:
            try:
                await asyncio.wait_for(crawler.close(), timeout=15)
            except Exception as error:
                print(json.dumps({"stage": "browser-close", "warning": str(error)[:300]}), file=sys.stderr, flush=True)
        stop_edge_cdp(edge_process, edge_profile)

    payload["summary"] = {
        "requested": len(urls) + len(rejected),
        "accepted": len(urls),
        "rejected": len(rejected),
        "succeeded": sum(1 for item in payload["results"] if item.get("success")),
        "failed": sum(1 for item in payload["results"] if not item.get("success")),
    }
    return payload


async def main() -> int:
    args = parse_args()
    urls, rejected = read_urls(args)
    output = Path(args.output).resolve()
    output.parent.mkdir(parents=True, exist_ok=True)
    if not urls and not args.dry_run:
        raise ValueError("no safe public URLs remain after validation")
    payload = await crawl(args, urls, rejected)
    output.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps({"output": str(output), **payload.get("summary", {"accepted": len(urls), "rejected": len(rejected)})}, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(asyncio.run(main()))
    except Exception as error:
        print(json.dumps({"error": str(error)}, ensure_ascii=False), file=sys.stderr)
        raise SystemExit(2)
