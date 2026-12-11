#!/usr/bin/env python3
"""Point the flight deck at the airspace office's real address, then rebuild.

The bundle ships configured for the two-origin local demo:

    caller  http://127.0.0.1:8080   (this folder)
    peer    http://localhost:8081   (airspace-office/)

A public deployment needs absolute https URLs in three places: the briefer's partner
tool, the consent card's label, and the manifest's allowed_peers. This script rewrites
all three, runs the network build, and prints what it changed.

Usage:

    # one repository, peer served from its subfolder (same origin, no CORS card)
    python3 tools/set_deployment.py --same-origin --site-url https://USER.github.io/REPO

    # two origins (a second Pages site, or another static host for the peer)
    python3 tools/set_deployment.py --peer-url https://airspace.example/grayhaven_airspace

    # back to the local demo
    python3 tools/set_deployment.py --local-demo

The peer network name must stay the last path segment: the runtime reads the folder
before it as the peer's site base and loads that folder's agent-manifest.json.
"""
from __future__ import annotations

import argparse
import json
import re
import shutil
import subprocess
import sys
from pathlib import Path
from urllib.parse import urlparse

ROOT = Path(__file__).resolve().parents[1]
HOCON = ROOT / "windward_flight_deck.hocon"
MANIFEST = ROOT / "agent-manifest.json"
PEER_NETWORK = "grayhaven_airspace"
LOCAL_PEER = f"http://localhost:8081/{PEER_NETWORK}"


def node_binary() -> str:
    for candidate in ("/workspace/.local-node/bin/node", shutil.which("node") or ""):
        if candidate and Path(candidate).exists():
            return candidate
    raise SystemExit("node is required to rebuild the network (tool tried /workspace/.local-node/bin/node and PATH)")


def current_peer_url() -> str:
    """The peer URL the network currently names, read from the HOCON itself.

    The manifest's allowed_peers is an origin, which is not enough to rebuild a URL that
    sits under a subpath, so the HOCON's link_labels key is the source of truth.
    """
    match = re.search(r'"(https?://[^"]+/' + re.escape(PEER_NETWORK) + r')"', HOCON.read_text(encoding="utf-8"))
    if not match:
        raise SystemExit(f"{HOCON.name} names no partner URL ending in /{PEER_NETWORK}")
    return match.group(1)


def validate(url: str) -> str:
    parsed = urlparse(url)
    if parsed.scheme not in {"http", "https"}:
        raise SystemExit(f"{url}: give an http or https URL")
    if not parsed.path.rstrip("/").endswith(PEER_NETWORK):
        raise SystemExit(
            f"{url}: the URL must end in /{PEER_NETWORK}, the peer network's published name"
        )
    if parsed.scheme == "http" and parsed.hostname not in {"localhost", "127.0.0.1", "::1", "[::1]"}:
        raise SystemExit(f"{url}: use https for every host except a loopback address")
    if parsed.query or parsed.fragment:
        raise SystemExit(f"{url}: no query string or fragment")
    return url.rstrip("/")


def tool_name(url: str) -> str:
    """The name the runtime gives a partner tool: the URL's path, made safe."""
    path = urlparse(url).path.strip("/")
    return re.sub(r"[^A-Za-z0-9_]", "_", path)


def rewrite(peer_url: str) -> list[str]:
    old = current_peer_url()
    changes = []

    text = HOCON.read_text(encoding="utf-8")
    if old not in text:
        raise SystemExit(f"{HOCON} does not mention {old}; edit the file by hand")
    text = text.replace(old, peer_url)
    old_name = tool_name(old)
    new_name = tool_name(peer_url)
    if old_name != new_name:
        # The runtime names a partner tool after its whole path, so a subpath deployment
        # changes the name the briefer's instructions must use. Replace the bare name only:
        # a URL that now contains it must stay untouched.
        text = re.sub(rf"(?<![/\w]){re.escape(old_name)}(?![\w])", new_name, text)
        changes.append(f"{HOCON.name}: partner tool name -> {new_name}")
    HOCON.write_text(text, encoding="utf-8")
    changes.append(f"{HOCON.name}: partner URL -> {peer_url}")

    manifest = json.loads(MANIFEST.read_text(encoding="utf-8"))
    origin = "{0.scheme}://{0.netloc}".format(urlparse(peer_url))
    manifest["allowed_peers"] = [origin]
    manifest["peer_policy"]["note"] = (
        f"Calls only the Grayhaven Airspace Office at {origin}, after the visitor agrees on the consent card."
    )
    MANIFEST.write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    changes.append(f"{MANIFEST.name}: allowed_peers -> {origin}")
    return changes


def rebuild() -> None:
    result = subprocess.run(
        [node_binary(), "tools/build_network.mjs", HOCON.name, "--manifest", MANIFEST.name],
        cwd=ROOT,
        text=True,
        capture_output=True,
    )
    sys.stdout.write(result.stdout)
    if result.returncode != 0:
        sys.stderr.write(result.stderr)
        raise SystemExit("the build failed; the manifest and HOCON now point at the new peer, so fix and rebuild")


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--peer-url", help="the peer's full network URL, ending in /" + PEER_NETWORK)
    parser.add_argument("--site-url", help="this site's public URL, used with --same-origin")
    parser.add_argument(
        "--same-origin",
        action="store_true",
        help="serve the peer from <site-url>/airspace-office/ (one static host, no CORS)",
    )
    parser.add_argument("--local-demo", action="store_true", help="restore the localhost:8081 demo peer")
    parser.add_argument("--no-build", action="store_true", help="only rewrite the files")
    args = parser.parse_args(argv)

    if args.local_demo:
        peer = LOCAL_PEER
    elif args.same_origin:
        if not args.site_url:
            parser.error("--same-origin needs --site-url")
        site = args.site_url.rstrip("/")
        peer = f"{site}/airspace-office/{PEER_NETWORK}"
    elif args.peer_url:
        peer = args.peer_url
    else:
        parser.print_help()
        return 2

    peer = validate(peer)
    for line in rewrite(peer):
        print(line)
    if not args.no_build:
        rebuild()
    print(f"\nPeer network URL: {peer}")
    print("Check it with: node tools/check_partner.mjs", peer, "--origin", args.site_url or "http://127.0.0.1:8080")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
