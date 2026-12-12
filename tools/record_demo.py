#!/usr/bin/env python3
"""Record the demo video of the flight deck and the airspace office at 1920×1080.

The recording is a screen capture of the real site with no model key: it drives the page's
own buttons and the office's own form, and it shows the public agent files. The assistant
panel is not put on camera with a fake model; the video says where the key goes instead.

    python3 tools/record_demo.py            # writes demo/windward-demo-1080p.webm
    python3 tools/record_demo.py --keep     # keep the title/end card HTML too

Two overlays are injected so a viewer can follow the pointer and the narration:
a pointer marker with a click ripple, and a caption bar whose text this script sets.

Requires Playwright with Chromium and node (the site's own server). No audio is recorded:
the challenge wants the entrant's own voice, which is added in editing.
"""
from __future__ import annotations

import argparse
import shutil
import socket
import subprocess
import time
import urllib.request
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
OUT_DIR = ROOT / "demo"
NODE = "/workspace/.local-node/bin/node" if Path("/workspace/.local-node/bin/node").exists() else "node"

OVERLAY = r"""
(() => {
  const CSS = `
  #__halo{position:fixed;left:-50px;top:-50px;width:32px;height:32px;margin:-9px 0 0 -9px;border-radius:50%;
    background:rgba(15,27,45,.18);z-index:2147483646;pointer-events:none}
  #__cur{position:fixed;left:-40px;top:-40px;width:28px;height:28px;z-index:2147483647;pointer-events:none}
  #__rip{position:fixed;left:0;top:0;width:44px;height:44px;margin:-22px 0 0 -22px;border-radius:50%;
    border:3px solid #06aed4;opacity:0;z-index:2147483646;pointer-events:none}
  #__rip.on{animation:__rp .5s ease-out}
  @keyframes __rp{0%{opacity:.85;transform:scale(.3)}100%{opacity:0;transform:scale(1.15)}}
  #__cap{position:fixed;left:0;right:0;bottom:0;z-index:2147483645;display:flex;gap:22px;align-items:center;
    padding:20px 40px 22px;color:#fff;opacity:0;transition:opacity .2s;
    background:#0b1826;border-top:3px solid #06aed4;
    font:600 28px/1.34 "Liberation Sans",Arial,sans-serif;letter-spacing:.1px}
  #__cap.on{opacity:1}
  #__cap .t{flex:1;max-width:1480px}
  #__cap .n{font:700 14px/1 "Liberation Sans",Arial,sans-serif;letter-spacing:.18em;text-transform:uppercase;
    color:#8fe3f4;padding:9px 13px;border:1px solid rgba(143,227,244,.5);border-radius:999px;white-space:nowrap}
  `;
  const boot = () => {
    if (document.getElementById('__cap')) return;
    const style = document.createElement('style');
    style.textContent = CSS;
    document.head.appendChild(style);
    const halo = document.createElement('div');
    halo.id = '__halo';
    const cursor = document.createElement('div');
    cursor.id = '__cur';
    cursor.innerHTML = '<svg viewBox="0 0 24 24" width="28" height="28"><path d="M4 2l15 9-6.6 1.6L9.4 20z" fill="#ffffff" stroke="#0f1b2d" stroke-width="2.4" stroke-linejoin="round"/></svg>';
    const ripple = document.createElement('div');
    ripple.id = '__rip';
    const cap = document.createElement('div');
    cap.id = '__cap';
    cap.innerHTML = '<div class="t"></div><div class="n"></div>';
    document.body.append(halo, cursor, ripple, cap);
    window.__demo = {
      caption(text, chapter) {
        cap.querySelector('.t').textContent = text || '';
        cap.querySelector('.n').textContent = chapter || '';
        cap.classList.toggle('on', Boolean(text));
      },
      hide() { cap.classList.remove('on'); },
      move(x, y) { cursor.style.left = (x - 4) + 'px'; cursor.style.top = (y - 3) + 'px'; halo.style.left = x + 'px'; halo.style.top = y + 'px'; },
    };
    document.addEventListener('mousemove', (e) => window.__demo.move(e.clientX, e.clientY), true);
    document.addEventListener('mousedown', (e) => {
      ripple.style.left = e.clientX + 'px';
      ripple.style.top = e.clientY + 'px';
      ripple.classList.remove('on');
      void ripple.offsetWidth;
      ripple.classList.add('on');
    }, true);
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
"""

TITLE_CARD = """<!doctype html><html><head><meta charset="utf-8"><style>
  html,body{margin:0;height:100%;background:#f5f7fa;color:#0f1b2d;
    font-family:"Liberation Sans",Arial,system-ui,sans-serif}
  .wrap{height:100%;display:grid;place-items:center;text-align:center}
  .mark{width:76px;height:76px;color:#0284a6;margin:0 auto 26px}
  h1{font-size:64px;letter-spacing:-1.6px;margin:0 0 10px;font-weight:700}
  p{font-size:26px;color:#33415c;margin:0 0 26px}
  .row{display:flex;gap:14px;justify-content:center;margin-top:34px}
  .pill{font-size:19px;font-weight:700;letter-spacing:.14em;text-transform:uppercase;color:#0284a6;
    border:2px solid #b7e7f2;background:#e8f7fb;border-radius:999px;padding:12px 20px}
  .fine{font-size:17px;color:#64748b;margin-top:40px;letter-spacing:.05em}
</style></head><body><div class="wrap"><div>
  <svg class="mark" viewBox="0 0 40 40" aria-hidden="true"><path d="M4 26c8-2 12-8 16-18 4 10 8 16 16 18-9 1-13 4-16 8-3-4-7-7-16-8Z"
    fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/><circle cx="20" cy="20" r="2.4" fill="currentColor"/></svg>
  <h1>Windward Flight Deck</h1>
  <p>An open agentic website for drone flight clearance</p>
  <div class="row"><span class="pill">Open Agentic Web Challenge</span></div>
  <p class="fine">Static HTML · CSS · ES modules · two linked agent sites · sample data</p>
</div></div></body></html>"""

END_CARD = """<!doctype html><html><head><meta charset="utf-8"><style>
  html,body{margin:0;height:100%;background:#0f1b2d;color:#fff;
    font-family:"Liberation Sans",Arial,system-ui,sans-serif}
  .wrap{height:100%;display:grid;place-items:center;text-align:center;padding:0 60px}
  h1{font-size:52px;margin:0 0 14px;letter-spacing:-1.2px}
  p{font-size:24px;color:#cbd5e1;margin:0 0 8px}
  .urls{display:grid;gap:10px;margin-top:34px;font:600 22px/1.4 "Liberation Mono",monospace;color:#8fe3f4}
  .fine{font-size:17px;color:#94a3b8;margin-top:34px}
</style></head><body><div class="wrap"><div>
  <h1>Windward Flight Deck</h1>
  <p>Two agentic websites, one browser, the visitor's own key.</p>
  <div class="urls"><span>__SITE__</span><span>__PEER__</span><span>github.com/jin010511/Windward-flight-Deck</span></div>
  <p class="fine">Sample data only. No real airspace, weather or clearance. MIT licence; runtime Apache 2.0.</p>
</div></div></body></html>"""


def free_port() -> int:
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return int(sock.getsockname()[1])


def wait_for(url: str, process: subprocess.Popen | None, seconds: float = 40) -> None:
    deadline = time.time() + seconds
    while time.time() < deadline:
        try:
            with urllib.request.urlopen(url, timeout=1) as response:
                if response.status == 200:
                    return
        except Exception:
            if process is not None and process.poll() is not None:
                raise SystemExit(f"server exited: {url}")
            time.sleep(0.1)
    raise SystemExit(f"server did not answer: {url}")


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--site-url", default="", help="public site URL for the end card")
    parser.add_argument("--record-url", default="", help="record the deployed site instead of the local demo")
    parser.add_argument("--out", default="demo/windward-demo-1080p.webm")
    args = parser.parse_args()

    if not shutil.which(NODE):
        raise SystemExit("node is not available")
    OUT_DIR.mkdir(exist_ok=True)
    deck = office = None
    if args.record_url:
        deck_url = args.record_url.rstrip("/") + "/"
        office_url = deck_url + "airspace-office/"
    else:
        deck_port, office_port = free_port(), free_port()
        deck = subprocess.Popen(
            [NODE, "tools/serve_site.mjs", ".", "--port", str(deck_port), "--open-as", "127.0.0.1"],
            cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.STDOUT,
        )
        office = subprocess.Popen(
            [NODE, "tools/serve_site.mjs", "airspace-office", "--port", str(office_port), "--open-as", "localhost"],
            cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.STDOUT,
        )
        deck_url = f"http://127.0.0.1:{deck_port}/"
        office_url = f"http://localhost:{office_port}/"
    site_label = args.site_url or deck_url
    peer_label = (args.site_url.rstrip("/") + "/airspace-office/") if args.site_url else office_url
    video_dir = OUT_DIR / "raw"
    shutil.rmtree(video_dir, ignore_errors=True)
    video_dir.mkdir()

    errors: list[str] = []
    try:
        if deck is not None:
            wait_for(deck_url, deck)
            wait_for(f"http://127.0.0.1:{office_port}/agent-manifest.json", office)
        else:
            wait_for(deck_url, None)
            wait_for(f"{office_url}agent-manifest.json", None)
        with sync_playwright() as p:
            browser = p.chromium.launch()
            context = browser.new_context(
                viewport={"width": 1920, "height": 1080},
                device_scale_factor=1,
                record_video_dir=str(video_dir),
                record_video_size={"width": 1920, "height": 1080},
            )
            context.add_init_script(OVERLAY)
            page = context.new_page()
            page.on("console", lambda m: m.type == "error" and errors.append(m.text))
            page.on("pageerror", lambda e: errors.append(str(e)))

            def beat(seconds: float) -> None:
                page.wait_for_timeout(int(seconds * 1000))

            def say(text: str, chapter: str) -> None:
                page.evaluate("([t, c]) => window.__demo && window.__demo.caption(t, c)", [text, chapter])

            def to(selector: str, pause: float = 0.35, block: str = "center") -> None:
                page.evaluate(
                    "([s, b]) => { const el = document.querySelector(s); if (el) el.scrollIntoView({behavior:'smooth', block:b}); }",
                    [selector, block],
                )
                beat(pause)

            def point_at(selector: str, pause: float = 0.55) -> tuple[float, float]:
                box = page.locator(selector).first.bounding_box()
                if not box:
                    raise SystemExit(f"no box for {selector}")
                x, y = box["x"] + box["width"] / 2, box["y"] + box["height"] / 2
                page.mouse.move(x, y, steps=18)
                beat(pause)
                return x, y

            def click(selector: str, pause: float = 0.5) -> None:
                point_at(selector, 0.45)
                page.locator(selector).first.click()
                beat(pause)

            # --- opening card (0:00–0:05) -------------------------------------------------
            page.set_content(TITLE_CARD)
            beat(4.6)

            # --- the site and its console (0:05–0:16) -------------------------------------
            page.goto(deck_url, wait_until="networkidle")
            beat(0.6)
            say("A drone survey operator's website — plain HTML, CSS and ES modules, and it publishes its own agent.", "open agentic web")
            beat(3.4)
            to("#console", 1.0, "start")
            say("Five zones, three aircraft, the operator's own rules. Pick a zone and the page checks the plan itself.", "console")
            page.mouse.move(700, 640, steps=14)
            beat(1.6)

            # --- a clear plan: go (0:16–0:30) ---------------------------------------------
            click("#map-GH-03", 0.9)
            say("Old Quarry tomorrow at 10:00: every rule passes — daylight, wind, gusts, visibility, rain, temperature, battery, ceiling.", "go / no-go")
            to("#verdict-panel", 1.2)
            point_at("#verdict-score", 1.6)
            to("#check-list", 1.0)
            page.mouse.move(420, 700, steps=16)
            beat(2.4)
            to(".weather-table", 1.0)
            page.mouse.move(560, 820, steps=16)
            beat(1.8)

            # --- the clearance (0:30–0:42) -------------------------------------------------
            to("#plan-form", 1.0)
            say("Filing a clearance is the one thing this site cannot take back, so it re-runs the check before it files.", "clearance")
            click("#clear-button", 1.4)
            to("#clearance-panel", 1.2)
            point_at(".clearance-code", 1.8)
            say("A clearance code, held in this tab. No account, no server, nothing to sign up for.", "clearance")
            beat(2.6)

            # --- a no-go (0:42–0:56) --------------------------------------------------------
            to("#plan-form", 0.9)
            say("Now the same day in Harbor Approach, the controlled ring.", "no-go")
            page.select_option("#plan-zoneId", "GH-01")
            beat(0.5)
            today = page.evaluate("document.getElementById('plan-date').min")
            page.fill("#plan-date", today)
            beat(0.3)
            page.fill("#plan-start", "16:00")
            beat(0.3)
            page.fill("#plan-altitudeM", "50")
            beat(0.4)
            click("#evaluate-button", 0.9)
            to("#verdict-panel", 1.1)
            say("No-go, and the page names the rule: a tower notice is needed a day before departure.", "no-go")
            to(".check-fail", 1.0)
            point_at(".check-fail", 2.2)

            # --- the public agent files (0:56–1:10) -----------------------------------------
            to("#how-it-works", 1.0)
            say("What makes it agentic is published as data: a manifest, a network of two agents, and four site actions.", "open files")
            beat(2.4)
            page.goto(f"{deck_url}agent-manifest.json", wait_until="domcontentloaded")
            beat(1.0)
            page.mouse.move(960, 420, steps=12)
            say("The public manifest names the network, the model router and the peer policy.", "manifest")
            beat(2.6)
            page.goto(f"{deck_url}windward_flight_deck.network.json", wait_until="domcontentloaded")
            beat(1.0)
            page.mouse.move(960, 520, steps=12)
            say("The network is JSON: a front agent with the site's actions, and a briefer that asks the airspace office.", "network")
            beat(2.6)

            # --- the second agent site (1:10–1:26) ------------------------------------------
            page.goto(office_url, wait_until="networkidle")
            beat(0.8)
            say("The Grayhaven Airspace Office is a separate agentic website, with its own manifest, network and agent.", "second site")
            beat(3.0)
            to("#office-form", 0.9)
            page.select_option("#office-zoneId", "GH-04")
            beat(0.4)
            page.fill("#office-date", "2026-12-12")
            beat(0.3)
            page.fill("#office-start", "12:00")
            beat(0.3)
            click("#office-check", 0.9)
            say("The pier on a Saturday midday: closed for the promenade market, answered from the office's own notices.", "notices")
            to("#office-result", 1.0)
            point_at(".status-line", 2.0)

            # --- the trace, and the end (1:26–1:38) ----------------------------------------
            page.goto(deck_url, wait_until="networkidle")
            beat(0.6)
            to("#inspector", 1.0)
            say("Every boundary this tab crosses is on the page: compile, model call, agent, tool, action receipt, peer call.", "trace")
            point_at("#trace-log", 1.6)
            beat(1.6)
            to("body", 1.0, "end")
            say("Sample data throughout — and the visitor's own model key, never the publisher's.", "windward flight deck")
            beat(2.4)

            # --- end card (1:38–1:44) -------------------------------------------------------
            page.set_content(END_CARD.replace("__SITE__", site_label).replace("__PEER__", peer_label))
            beat(4.2)

            video = page.video
            context.close()
            browser.close()
            raw = Path(video.path()) if video else None
    finally:
        for process in (deck, office):
            if process is not None:
                process.terminate()

    if not raw or not raw.exists():
        raise SystemExit("no video was written")
    target = ROOT / args.out
    target.parent.mkdir(exist_ok=True)
    shutil.copy(raw, target)
    print(f"video: {target}")
    print(f"console errors: {len(errors)}")
    for message in errors[:5]:
        print(" -", message)
    print(f"size: {target.stat().st_size / 1e6:.1f} MB")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
