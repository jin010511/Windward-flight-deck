# Grayhaven Airspace Office

A second, independent open agentic website. It publishes sample airspace notices for the
fictional Grayhaven coast, lets a visitor check whether a zone is open for a time window, and
shares that same read with other agent sites.

This is the peer that [Windward Flight Deck](../index.html) asks before it files a clearance.

**Sample data only.** The roster and every answer are synthetic and deterministic. This is not a
NOTAM service.

## Run it

```shell
# from the project root
node tools/serve_site.mjs airspace-office --port 8081 --open-as localhost
```

Open <http://localhost:8081/>. The office is its own site: it imports nothing from the parent
folder, and it can be hosted on its own origin (another Pages repository, Cloudflare Pages, any
static host).

## What it publishes

| File | What it is |
| --- | --- |
| `agent-manifest.json` | The network name, `airspace_officer`, the network file, router, and the two actions |
| `grayhaven_airspace.network.json` | One agent, its instructions and its two tools |
| `bridge/action-bridge.html` | The page a calling site loads in a hidden frame |
| `bridge/bridge-actions.js` | `get_airspace_status`, shared with every caller (`callerOrigins: ["*"]`) |
| `.well-known/nsdeploy.json` | Discovery metadata copied from the manifest |

## The shared read

`get_airspace_status({zoneId, date, start, durationMin})` returns:

```json
{
  "ok": true,
  "zoneId": "GH-04",
  "zoneName": "Pier District",
  "date": "2026-12-12",
  "window": {"start": "12:00", "end": "12:30", "durationMin": 30},
  "status": "closed",
  "notices": [{"id": "GHN-04-MARKET", "reason": "Promenade market; no take-off or landing in the district.", "status": "closed", "hours": "11:00–19:00"}],
  "summary": "GH-04 is closed in that window: Promenade market (GHN-04-MARKET, 11:00–19:00)."
}
```

It is shared with `"*"` because the public page shows the same roster. It returns no visitor data:
the bridge frame has no page, so it runs on `js/notices.js` with a fresh store.

## The standing notices

| Id | Zone | When | Status |
| --- | --- | --- | --- |
| `GHN-01-CAL` | GH-01 | Tuesdays 09:00–12:00 | restricted |
| `GHN-01-NIGHT` | GH-01 | daily 21:00–06:00 | closed |
| `GHN-04-MARKET` | GH-04 | Saturdays 11:00–19:00 | closed |
| `GHN-05-LIFT` | GH-05 | first and third Thursday 08:00–16:00 | closed |
| `GHN-02-NEST` | GH-02 | 1 April–30 June | closed |
| `GHN-03-BLAST` | GH-03 | one day in nine, 13:00–15:00 | closed (temporary) |

## Tests

The office is covered by the parent project's suites:

```shell
node --test "tests/*.test.mjs"          # validates the peer network, manifest and bridge
python3 -m pytest tests/test_bundle.py -q   # serves this folder as its own site and checks CORS
node tools/check_partner.mjs http://localhost:8081/grayhaven_airspace --origin http://127.0.0.1:8080
```
