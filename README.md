# Windward Flight Deck

An open agentic website for drone flight planning on the fictional Grayhaven coast. The page
holds the operator's own data and rules; its assistant runs in the visitor's browser on the
visitor's model key, calls the page's own functions as tools, and asks a second agent site
(the Grayhaven Airspace Office) before it files a clearance.

Built for the **Open Agentic Web Challenge** (Cognizant, with MIT NANDA, Mozilla, AWS) to the
[Minimum Viable Specification for a Worldwide Agentic Web](https://github.com/cognizant-ai-labs/agentic-web/blob/main/docs/worldwide_agentic_web_mvp_spec.md), MVP Profile 0.3.

**Live:** <https://jin010511.github.io/Windward-flight-deck/> — the airspace office is published at
[`/airspace-office/`](https://jin010511.github.io/Windward-flight-deck/airspace-office/).

**Sample data only.** Zones, aircraft, crew, forecasts, notices and clearances are synthetic and
deterministic. Nothing here is real weather, real airspace or a real clearance.

## What the challenge asks for, and where it is

| Requirement | In this bundle |
| --- | --- |
| A public JSON file describing an agent network and its capabilities | [`agent-manifest.json`](#files), `.well-known/nsdeploy.json`, `agent-mcp.json` |
| A runtime that runs the network in the browser | [`runtime/`](runtime/) (nsdeploy runtime, Apache 2.0) |
| An interface for users to interact with the network | The flight console and the assistant panel in [`index.html`](index.html) |
| An interface to configure the LLM and key | The runtime's **⚙ AI model settings**, with Otari, OpenRouter and other OpenAI-compatible routers |
| The network interacts with the website | Four registered site actions: read state, evaluate a plan, fill the planner, file a clearance |
| Optionally interact with other agentic websites | It asks the [Grayhaven Airspace Office](airspace-office/) for a notice check, after the visitor agrees |
| Standard open web technology, static hosting | HTML, CSS, ES modules, JSON; no build step and no server at run time |
| A two-minute video in a browser, with the entrant explaining | Script in [`docs/DEMO-SCRIPT.md`](docs/DEMO-SCRIPT.md) |

A requirement-by-requirement mapping with the evidence for each row is in
[`docs/CONFORMANCE.md`](docs/CONFORMANCE.md).

## Run it locally

Two origins, so the cross-site consent card is visible. Node 22 or newer.

```shell
# terminal 1: the flight deck
node tools/serve_site.mjs . --port 8080 --open-as 127.0.0.1

# terminal 2: the airspace office, on a different host name
node tools/serve_site.mjs airspace-office --port 8081 --open-as localhost
```

Open <http://127.0.0.1:8080/>. The site ships configured to call
`http://localhost:8081/grayhaven_airspace`, so the two host names must differ: the runtime's key
cookie would otherwise be readable by both sites.

To try the assistant, expand **⚙ AI model settings** in the assistant panel and paste a key for a
supported router (hosted Otari and OpenRouter are offered; any OpenAI-compatible endpoint works).
The key stays in this browser and is sent only to that router. Then try the sample queries, or ask
"Check a 30 minute survey with the Petrel X2 at Old Quarry tomorrow at 10:00, 80 m up."

## What it does

- **Zones.** Five sample zones with a ceiling, a required pilot rating, a notice period, a seasonal
  closure or a weekend crowd window.
- **Rules.** `js/rules.js` decides go, caution or no-go from: forecast window, tower notice, pilot
  rating, daylight (approximate sunrise/sunset), wind and gusts, visibility, rain, temperature,
  endurance with a 20% battery reserve, ceiling, and the weekend market window. Every check returns
  pass, warn or fail with a sentence a pilot can read.
- **Planner.** The page's own form runs the same function the agent calls. The confirmation dialog
  for a clearance runs the site's read-only check first, so the dialog and the site can never
  disagree.
- **Clearances.** Filing one is irreversible. It refuses a no-go plan, a stale `expectedVersion`,
  and any caution the visitor has not agreed to. A filed clearance gets a code (`WC-XXXX`) and lives
  in the tab; the site has no server.
- **Trace inspector.** The panel at the bottom of the page subscribes to the runtime's own trace bus
  and shows compile, model, agent, tool, action-receipt and remote-call boundaries with their status
  and duration. **Export JSON** writes the full event record. The panel never shows prompts, payloads
  or keys.

## The network

Two agents, published as data in [`windward_flight_deck.network.json`](windward_flight_deck.network.json):

| Agent | Job | Tools |
| --- | --- | --- |
| `flight_deck_assistant` (front) | Answers about zones, the sample forecast, cautions and clearances; fills the planner; files a clearance | the site's `website_*` actions, plus the briefer |
| `airspace_briefer` | Asks the airspace office whether a zone is open for a window and returns the notice | `http://localhost:8081/grayhaven_airspace` |

The front agent sends airspace questions to the briefer with a short request (zone id, date,
window). It never puts a name, email, phone number or clearance code in that request, and the
runtime does not filter it, so the visitor checks it on the consent card.

### Site actions

| Action | Effect | What it does |
| --- | --- | --- |
| `get_flight_deck_state` | read | Today's date, forecast window, zones, fleet, crew, missions, limits, current plan and check, clearances, peer link |
| `evaluate_flight` | read | Runs the rules on one plan and returns the verdict, score, every check and the weather over the window |
| `fill_flight_plan` | write | Puts a plan in the visible planner and shows its check |
| `request_clearance` | irreversible | Files a clearance after the page's check and the visitor's confirmation |

A fifth name, `get_public_brief`, is shared only through the action bridge: other agent sites can
read this site's zones, fleet and limits, and nothing about a visitor's plan or clearance.

## The linked site

The [airspace office](airspace-office/) publishes its own `agent-manifest.json` and
`grayhaven_airspace.network.json`, runs its own browser agent, and shares one read,
`get_airspace_status`, with `callerOrigins: ["*"]` because its public page shows the same roster.

The consent card shows the partner's label, its host and the first 140 characters of the request,
before anything is fetched. **Always allow** skips the card for that host until the page is
reloaded. The partner's network runs in this browser, on this visitor's key, with only the read its
bridge shares. A call costs more than the card's token estimate.

## Files

```
index.html, styles.css          the flight console
js/data.js                      sample zones, fleet, crew, deterministic forecast and daylight
js/rules.js                     the go / caution / no-go rules (pure functions)
js/app.js                       the page object every button and every action uses
site-actions.js                 the four runtime actions, wrapping the page object
site.js                         assistant mount, confirmation dialog, trace inspector
windward_flight_deck.hocon      the network source; the build writes the .network.json
agent-manifest.json             the published manifest
bridge/                         the page other agent sites load; bridge-actions.js shares one read
runtime/                        nsdeploy browser runtime, Apache 2.0, copied unmodified
airspace-office/                the second agentic site (own manifest, network, runtime, bridge)
tests/                          Node conformance tests and pytest bundle/HTTP checks
tools/                          build, serve, partner-check and deployment helpers
docs/                           conformance mapping, demo script, architecture
templates/                      the build's validation templates (unmodified skill copies)
```

## Deploy it

The bundle is static. Pick one of these:

**One repository, both sites (no CORS needed).** Push the folder, enable GitHub Pages, then point
the peer at the deployed subfolder and rebuild:

```shell
python3 tools/set_deployment.py --same-origin --site-url https://USER.github.io/REPO
git add -A && git commit -m "Point the peer at the deployed airspace office"
```

**Two origins (the consent card stays in the flow).** Host `airspace-office/` as its own site, then:

```shell
python3 tools/set_deployment.py --peer-url https://PEER-HOST/grayhaven_airspace
```

Either way, `.nojekyll` keeps GitHub Pages from hiding `runtime/` and `.well-known/`. GitHub Pages
does not let you set response headers; the bundle needs no CORS header for a same-origin peer, and
the bundled `tools/serve_site.mjs` shows the headers a host with `_headers` support (Cloudflare
Pages, Netlify) should send. After deploying, check the peer the way any caller would:

```shell
node tools/check_partner.mjs https://USER.github.io/REPO/airspace-office/grayhaven_airspace \
  --origin https://USER.github.io
```

To go back to the local demo: `python3 tools/set_deployment.py --local-demo`.

## Tests

```shell
node --test "tests/*.test.mjs"          # 14 tests: network, manifest, rules, actions, dialogs, peer
python3 -m pytest tests/test_bundle.py -q   # bundle, discovery files, CORS and HTTP smoke tests
node tools/build_network.mjs windward_flight_deck.hocon --manifest agent-manifest.json --check
node tools/build_network.mjs airspace-office/grayhaven_airspace.hocon --manifest airspace-office/agent-manifest.json --check
```

The Node tests use the real runtime and the real page code with a scripted model; they make no
provider call and need no key. Results are recorded in [`docs/CONFORMANCE.md`](docs/CONFORMANCE.md).

## Limits, stated plainly

- **Sample data.** Every number comes from a seeded generator in `js/data.js`. No real weather or
  airspace service is used, and the page says so.
- **Tab-scoped.** The runtime and the clearances live in the page. Closing the tab loses the
  clearances; there is no server, account or email.
- **Writes run without a dialog.** The runtime's patched actions run `write` tools immediately and
  ask only for `irreversible` ones, which is narrower than spec section 3.1. `fill_flight_plan` is a
  `write`, so it changes the planner without asking; the clearance, the only irreversible action,
  always asks.
- **One key per call.** The visitor pays for every model call, including the partner's network,
  which runs on the caller's router and key.
- **The runtime is the reference copy** from the agentify-website skill (nsdeploy commit `53a787c`
  with the skill's edits). Its licence is `runtime/LICENSE.txt`.
- **The site offers no real clearance.** The airspace office and the operator are fictional.

## Licence

MIT for this project (see `LICENSE`). `runtime/`, `templates/` and `tools/build_network.mjs`,
`tools/serve_site.mjs`, `tools/check_partner.mjs` come from the agentify-website skill in
`cognizant-ai-labs/agentic-web` and are Apache 2.0; that notice is kept in `LICENSE` and
`runtime/LICENSE.txt`.
