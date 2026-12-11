"""Bundle, manifest and HTTP checks for the Windward Flight Deck agentic site.

Run from the project root:

    python3 -m pytest tests/test_bundle.py -q

These checks cover what the browser runtime and the Node suite do not: the published
files exist and agree with each other, the JSON is what the spec asks for, and a static
server hands the bundle to a browser (or to another agent site) with the headers the
spec's CORS rules need.
"""
from __future__ import annotations

import json
import os
import re
import shutil
import socket
import subprocess
import time
import urllib.error
import urllib.request
from pathlib import Path
from urllib.parse import urlparse

import pytest

ROOT = Path(__file__).resolve().parents[1]
PEER = ROOT / "airspace-office"
NETWORK = "windward_flight_deck"
PEER_NETWORK = "grayhaven_airspace"


def read_json(path: Path) -> dict:
    return json.loads(path.read_text(encoding="utf-8"))


def node_binary() -> str:
    for candidate in ("/workspace/.local-node/bin/node", shutil.which("node") or ""):
        if candidate and Path(candidate).exists():
            return candidate
    pytest.skip("node is not installed, so the HTTP smoke test cannot run")


def free_port() -> int:
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return int(sock.getsockname()[1])


@pytest.fixture(scope="module")
def peer_server():
    """Serve the airspace office as its own site, the way a second origin would."""
    port = free_port()
    process = subprocess.Popen(
        [node_binary(), "tools/serve_site.mjs", "airspace-office", "--port", str(port)],
        cwd=ROOT,
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
        text=True,
    )
    base = f"http://127.0.0.1:{port}"
    deadline = time.time() + 20
    while time.time() < deadline:
        try:
            with urllib.request.urlopen(f"{base}/agent-manifest.json", timeout=1) as response:
                if response.status == 200:
                    break
        except (urllib.error.URLError, ConnectionError, TimeoutError):
            time.sleep(0.15)
    else:
        process.terminate()
        pytest.fail("the peer server did not start")
    yield base
    process.terminate()
    try:
        process.wait(timeout=5)
    except subprocess.TimeoutExpired:
        process.kill()


@pytest.fixture(scope="module")
def server():
    """Serve the project the way the README says, and stop it afterwards."""
    port = free_port()
    process = subprocess.Popen(
        [node_binary(), "tools/serve_site.mjs", ".", "--port", str(port)],
        cwd=ROOT,
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
        text=True,
    )
    base = f"http://127.0.0.1:{port}"
    deadline = time.time() + 20
    while time.time() < deadline:
        try:
            with urllib.request.urlopen(f"{base}/agent-manifest.json", timeout=1) as response:
                if response.status == 200:
                    break
        except (urllib.error.URLError, ConnectionError, TimeoutError):
            time.sleep(0.15)
    else:
        process.terminate()
        output = process.stdout.read() if process.stdout else ""
        pytest.fail(f"the static server did not start:\n{output}")
    yield base
    process.terminate()
    try:
        process.wait(timeout=5)
    except subprocess.TimeoutExpired:
        process.kill()


def fetch(url: str):
    try:
        with urllib.request.urlopen(url, timeout=5) as response:
            return response.status, dict(response.headers), response.read()
    except urllib.error.HTTPError as error:
        return error.code, dict(error.headers), error.read()


# --------------------------------------------------------------------------- structure


def test_required_files_exist():
    for relative in [
        "index.html",
        "styles.css",
        "site.js",
        "site-actions.js",
        "agent-manifest.json",
        "agent-mcp.json",
        f"{NETWORK}.network.json",
        f"{NETWORK}.hocon",
        "links.json",
        "LICENSE",
        "README.md",
        "SUBMISSION.md",
        "docs/DEMO-SCRIPT.md",
        "docs/CONFORMANCE.md",
        ".nojekyll",
        "runtime/index.js",
        "runtime/runner.js",
        "bridge/action-bridge.html",
        "bridge/bridge-actions.js",
        "airspace-office/index.html",
        "airspace-office/agent-manifest.json",
        "airspace-office/grayhaven_airspace.network.json",
        "airspace-office/bridge/bridge-actions.js",
        "tests/agentified.test.mjs",
        "tools/serve_site.mjs",
    ]:
        assert (ROOT / relative).exists(), f"{relative} is missing"


def test_license_is_mit_and_runtime_notice_is_kept():
    text = (ROOT / "LICENSE").read_text(encoding="utf-8")
    assert "MIT License" in text
    assert "Apache License" in text, "The runtime's Apache notice must stay with the bundle."
    assert (ROOT / "runtime" / "LICENSE.txt").exists()


def test_index_loads_the_page_and_the_assistant():
    html = (ROOT / "index.html").read_text(encoding="utf-8")
    assert 'type="module" src="js/boot.js"' in html
    assert 'type="module" src="site.js"' in html
    assert 'id="agent-app"' in html
    assert 'data-ns-slot="chat"' in html
    assert "Sample data only" in html
    assert "TODO" not in html


def test_airspace_office_page_is_an_agentic_website_too():
    html = (PEER / "index.html").read_text(encoding="utf-8")
    assert 'type="module" src="site.js"' in html
    assert 'id="agent-app"' in html
    assert 'data-ns-slot="chat"' in html
    assert (PEER / "runtime" / "index.js").exists()


# ---------------------------------------------------------------------------- manifest


def test_manifest_names_the_published_network():
    manifest = read_json(ROOT / "agent-manifest.json")
    entry = manifest["networks"][0]
    assert entry["name"] == NETWORK
    assert entry["hocon"] == f"./{NETWORK}.network.json"
    assert (ROOT / entry["hocon"].lstrip("./")).exists()
    assert entry["front_man"] == "flight_deck_assistant"
    assert manifest["actions"]["module"] == "./site-actions.js"
    assert manifest["actions"]["bridge"] == "./bridge/action-bridge.html"
    assert manifest["deployment"]["mode"] == "static"
    assert manifest["deployment"]["self_contained_runtime"] is True
    assert manifest["llm_router"]["mock"] is False


def test_manifest_sample_queries_match_the_network():
    manifest = read_json(ROOT / "agent-manifest.json")
    network = read_json(ROOT / f"{NETWORK}.network.json")
    assert manifest["networks"][0]["sample_queries"] == network["metadata"]["sample_queries"]
    assert 4 <= len(network["metadata"]["sample_queries"]) <= 6


def test_network_agents_and_partner_are_wired():
    network = read_json(ROOT / f"{NETWORK}.network.json")
    agents = {agent["name"]: agent for agent in network["tools"]}
    assert set(agents) == {"flight_deck_assistant", "airspace_briefer"}
    assert "airspace_briefer" in [str(ref) for ref in agents["flight_deck_assistant"]["tools"]]
    partner = agents["airspace_briefer"]["tools"][0]
    assert str(partner).endswith(f"/{PEER_NETWORK}")
    assert network["link_labels"][partner] == "Grayhaven Airspace Office"
    assert network["llm_config"]["model_name"]
    assert "demo_mode" not in json.dumps(network)


def test_manifest_allows_the_peer_origin():
    manifest = read_json(ROOT / "agent-manifest.json")
    network = read_json(ROOT / f"{NETWORK}.network.json")
    partner = network["tools"][1]["tools"][0]
    parsed = urlparse(str(partner))
    origin = f"{parsed.scheme}://{parsed.netloc}"
    assert origin in manifest["allowed_peers"]
    assert manifest["peer_policy"]["mode"] == "closed", (
        "Keep the peer policy closed: the runtime then contacts only the listed origins."
    )


def test_discovery_files_copy_the_manifest():
    manifest = read_json(ROOT / "agent-manifest.json")
    mcp = read_json(ROOT / "agent-mcp.json")
    well_known = read_json(ROOT / ".well-known" / "nsdeploy.json")
    assert manifest["linking"]["protocol"] == "nsdeploy-link/v1"
    assert mcp["protocol"] == "nsdeploy-agent-mcp/v1"
    assert well_known, "the discovery file must not be empty"
    bridge_manifest = read_json(ROOT / "bridge" / "agent-manifest.json")
    assert bridge_manifest["actions"]["module"] == "./bridge-actions.js"


def test_peer_bundle_is_consistent():
    manifest = read_json(PEER / "agent-manifest.json")
    network = read_json(PEER / f"{PEER_NETWORK}.network.json")
    entry = manifest["networks"][0]
    assert entry["name"] == PEER_NETWORK
    assert entry["front_man"] == network["tools"][0]["name"] == "airspace_officer"
    assert entry["sample_queries"] == network["metadata"]["sample_queries"]
    assert manifest["allowed_peers"] == []
    assert "get_airspace_status" in manifest["actions"]["agentTools"]
    bridge = read_json(PEER / "bridge" / "agent-manifest.json")
    assert bridge["actions"]["module"] == "./bridge-actions.js"
    assert (PEER / ".well-known" / "nsdeploy.json").exists()


def test_no_secret_or_absolute_machine_path_is_published():
    pattern = re.compile(r"(/workspace/|/home/|api[_-]?key\s*[:=]|sk-[A-Za-z0-9]{10,}|otk_)")
    for path in list(ROOT.glob("*.json")) + list(ROOT.glob("*.js")) + list(PEER.glob("*.json")):
        text = path.read_text(encoding="utf-8")
        assert not pattern.search(text), f"{path} looks like it holds a secret or a local path"


# --------------------------------------------------------------------------- HTTP smoke


def test_static_server_serves_the_page(server):
    status, headers, body = fetch(f"{server}/")
    assert status == 200
    assert "text/html" in headers.get("Content-Type", "")
    assert b"Windward Flight Deck" in body


def test_public_agent_files_are_cross_origin_readable(server):
    for path in [
        "/agent-manifest.json",
        f"/{NETWORK}.network.json",
        "/links.json",
        "/agent-mcp.json",
        "/.well-known/nsdeploy.json",
    ]:
        status, headers, body = fetch(f"{server}{path}")
        assert status == 200, path
        assert headers.get("Access-Control-Allow-Origin") == "*", path
        assert body, path


def test_peer_serves_its_own_public_files(peer_server):
    for path in ["/agent-manifest.json", f"/{PEER_NETWORK}.network.json", "/links.json"]:
        status, headers, body = fetch(f"{peer_server}{path}")
        assert status == 200, path
        assert headers.get("Access-Control-Allow-Origin") == "*", path
        assert body, path


def test_bridge_can_be_framed(server):
    status, headers, body = fetch(f"{server}/bridge/action-bridge.html")
    assert status == 200
    assert "x-frame-options" not in {key.lower() for key in headers}
    assert b"action-bridge" in body


def test_runtime_and_page_assets_load(server):
    for path in ["/runtime/index.js", "/runtime/runner.js", "/js/app.js", "/site-actions.js", "/styles.css"]:
        status, headers, _ = fetch(f"{server}{path}")
        assert status == 200, path


def test_offline_bundle_has_no_remote_code():
    """The page must not pull scripts, styles or fonts from another origin at load time."""
    for page in [ROOT / "index.html", PEER / "index.html"]:
        html = page.read_text(encoding="utf-8")
        assert not re.search(r'<script[^>]+src="https?://', html), page
        assert not re.search(r'<link[^>]+rel="stylesheet"[^>]+href="https?://', html), page
        assert not re.search(r'@import\s+url\(["\']?https?://', (page.parent / "styles.css").read_text(encoding="utf-8") if (page.parent / "styles.css").exists() else "")
