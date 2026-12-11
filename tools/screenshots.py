"""Render the site in Chromium, exercise its own controls, and save screenshots.

Run from the project root with Playwright installed:

    python3 tools/screenshots.py

It starts both static servers, drives the page the way a visitor would (no model key is
used, so the assistant only boots), records console errors, and writes the PNGs the
Devpost submission asks for into screenshots/.
"""
from __future__ import annotations

import json
import os
import shutil
import signal
import socket
import subprocess
import sys
import time
import urllib.request
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "screenshots"
NODE = "/workspace/.local-node/bin/node" if Path("/workspace/.local-node/bin/node").exists() else "node"


def free_port() -> int:
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return int(sock.getsockname()[1])


def wait_for(url: str, process: subprocess.Popen, seconds: float = 20) -> None:
    deadline = time.time() + seconds
    while time.time() < deadline:
        try:
            with urllib.request.urlopen(url, timeout=1) as response:
                if response.status == 200:
                    return
        except Exception:
            if process.poll() is not None:
                raise SystemExit(f"server exited: {url}")
            time.sleep(0.1)
    raise SystemExit(f"server did not answer: {url}")


def main() -> int:
    if not shutil.which(NODE):
        raise SystemExit("node is not available")
    deck_port, office_port = free_port(), free_port()
    os.makedirs("/tmp", exist_ok=True)
    deck = subprocess.Popen(
        [NODE, "tools/serve_site.mjs", ".", "--port", str(deck_port)],
        cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.STDOUT,
    )
    office = subprocess.Popen(
        [NODE, "tools/serve_site.mjs", "airspace-office", "--port", str(office_port)],
        cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.STDOUT,
    )
    OUT.mkdir(exist_ok=True)
    errors: list[str] = []
    try:
        wait_for(f"http://127.0.0.1:{deck_port}/", deck)
        wait_for(f"http://127.0.0.1:{office_port}/agent-manifest.json", office)
        with sync_playwright() as p:
            browser = p.chromium.launch()
            page = browser.new_page(viewport={"width": 1360, "height": 1000}, device_scale_factor=1)
            page.on("console", lambda message: message.type == "error" and errors.append(message.text))
            page.on("pageerror", lambda error: errors.append(str(error)))

            page.goto(f"http://127.0.0.1:{deck_port}/", wait_until="networkidle")
            page.wait_for_timeout(600)

            # The page as it opens: a default plan already checked.
            page.screenshot(path=OUT / "console.png", full_page=False)
            # Section shots with the sticky header in flow, so it does not cover the
            # top of the section being captured.
            page.add_style_tag(content=".site-header{position:static !important}")
            page.locator(".results").screenshot(path=OUT / "checks.png")

            verdict = page.locator("#verdict-label").inner_text()
            rows = page.locator("#weather-rows tr").count()
            status = page.locator("#assistant-status").inner_text()
            print(json.dumps({"verdict": verdict, "weather_rows": rows, "assistant": status}, ensure_ascii=False))

            # A no-go plan through the page's own form.
            page.select_option("#plan-zoneId", "GH-01")
            tomorrow = page.evaluate("""() => {
              const d = new Date(); d.setDate(d.getDate() + 1);
              return d.toISOString().slice(0, 10);
            }""")
            page.fill("#plan-date", tomorrow)
            page.fill("#plan-start", "10:00")
            page.fill("#plan-durationMin", "30")
            page.fill("#plan-altitudeM", "50")
            page.click("#evaluate-button")
            page.wait_for_timeout(200)
            print("after evaluate:", page.locator("#verdict-label").inner_text(), page.locator("#plan-message").inner_text())

            # File a clearance on a plan that passes.
            page.select_option("#plan-zoneId", "GH-03")
            page.select_option("#plan-droneId", "petrel")
            page.fill("#plan-start", "10:00")
            page.fill("#plan-durationMin", "30")
            page.fill("#plan-altitudeM", "80")
            page.click("#clear-button")
            page.wait_for_timeout(300)
            print("clearance:", page.locator("#clearance-latest").inner_text().replace("\n", " | "))
            page.locator("#clearance-panel").screenshot(path=OUT / "clearance.png")

            # Inspector: what the runtime recorded while booting the network.
            page.locator("#inspector").scroll_into_view_if_needed()
            page.wait_for_timeout(300)
            trace_rows = page.locator("#trace-log .trace-row").count()
            print("trace rows:", trace_rows)
            page.locator("#inspector").screenshot(path=OUT / "trace.png")

            # Assistant panel, with the model settings closed.
            page.locator("#assistant").scroll_into_view_if_needed()
            page.screenshot(path=OUT / "assistant.png", full_page=False)

            # Phone layout.
            phone = browser.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=2)
            phone.goto(f"http://127.0.0.1:{deck_port}/", wait_until="networkidle")
            phone.wait_for_timeout(400)
            phone.screenshot(path=OUT / "phone.png", full_page=False)
            phone.close()

            # The airspace office, as its own site.
            office_page = browser.new_page(viewport={"width": 1360, "height": 1000})
            office_page.goto(f"http://127.0.0.1:{office_port}/", wait_until="networkidle")
            office_page.select_option("#office-zoneId", "GH-04")
            office_page.fill("#office-durationMin", "30")
            office_page.click("#office-check")
            office_page.wait_for_timeout(300)
            print("office:", office_page.locator("#office-result").inner_text().replace("\n", " | ")[:160])
            office_page.screenshot(path=OUT / "office.png", full_page=False)
            office_page.close()

            # Full page for the README.
            page.goto(f"http://127.0.0.1:{deck_port}/", wait_until="networkidle")
            page.wait_for_timeout(500)
            page.screenshot(path=OUT / "full-page.png", full_page=True)
            browser.close()
    finally:
        for process in (deck, office):
            process.send_signal(signal.SIGTERM)
            try:
                process.wait(timeout=5)
            except subprocess.TimeoutExpired:
                process.kill()
    if errors:
        print("CONSOLE ERRORS:")
        for error in errors:
            print(" -", error)
        return 1
    print("no console errors")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
