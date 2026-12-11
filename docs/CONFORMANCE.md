# Conformance — Minimum Viable Specification for a Worldwide Agentic Web

Profile: **MVP 0.3, 18 November 2026** (Cognizant AI Lab). The specification is at
<https://github.com/cognizant-ai-labs/agentic-web/blob/main/docs/worldwide_agentic_web_mvp_spec.md>.

This table maps every requirement the profile states to the file and behaviour that satisfies
it, and to the check that proves it. Line numbers are avoided on purpose; search for the quoted
name.

## 1. Scope and conformance

| Requirement | Where | Evidence |
| --- | --- | --- |
| Public, machine-readable manifest per site | `agent-manifest.json` (flight deck), `airspace-office/agent-manifest.json` (office) | `pytest`: `test_manifest_names_the_published_network`, `test_peer_bundle_is_consistent` |
| Network, front agent, and resolved definition located from the manifest | `networks[0]` → `hocon: "./windward_flight_deck.network.json"` | `test_manifest_names_the_published_network` |
| Resolved, data-only network with no includes or substitutions | `windward_flight_deck.network.json` (built from the `.hocon` with `commondefs` expanded) | `build_network.mjs --check`; `test_network_agents_and_partner_are_wired` |
| Peer-link metadata and peer policy | `link_labels` in the network; `allowed_peers` + `peer_policy` in the manifest | `test_manifest_allows_the_peer_origin` |
| CORS-enabled hosting for public artifacts | `tools/serve_site.mjs` sends `Access-Control-Allow-Origin: *` on manifest, network, `links.json`, `agent-mcp.json` and the `.well-known` files | `pytest`: `test_public_agent_files_are_cross_origin_readable`, `test_peer_serves_its_own_public_files` |

## 2. Tenet one — common multi-agent representation

| Requirement | Where | Evidence |
| --- | --- | --- |
| Neuro SAN data model | Two agents in `windward_flight_deck.network.json`: `flight_deck_assistant` and `airspace_briefer`, each with `function`, `instructions` and `tools` | `testNetworkIsValid`, `test_network_agents_and_partner_are_wired` |
| Identity and metadata | `metadata.description`, `metadata.sample_queries`; manifest `brand`, `networks[0].description` | `test_manifest_sample_queries_match_the_network` |
| JSON-Schema-compatible inputs | `site-actions.js`: every action's `inputSchema`, including `enum` lists of real zone, aircraft, pilot and mission ids | `testActionsMatchManifest`, `testInputRefusals` |
| Model settings are hints, the caller's router wins | `llm_config.model_name` in both networks; the runtime passes the caller's router and key to a loaded peer | Runtime `engine.js` (`_compile`, `selectPeerRouter`); documented in README "Limits" |
| Private context is deny-by-default | No `sly_data` is sent by this site; the partner call carries only `user_message.text` | `runtime/runner.js` `dispatchToolCall`; the briefer's instructions forbid names, emails, phone numbers and codes |
| External capability declared by URL | `airspace_briefer.tools: ["http://localhost:8081/grayhaven_airspace"]`; `link_labels` names it on the consent card | `test_network_agents_and_partner_are_wired` |

## 3. Tenet two — browser execution and site composition

| Requirement | Where | Evidence |
| --- | --- | --- |
| Usable from a normal page, executes the graph in JavaScript | `site.js` boots `runtime/index.js` from the page; the office does the same | `test_static_server_serves_the_page`, `test_runtime_and_page_assets_load` |
| Parse and validate before any model call | Runtime `kernel.js` validation runs on boot; the build validates the same file | `build_network.mjs --check`, `validateNetwork()` in the Node tests |
| Agent loop with delegation and bounded history | `flight_deck_assistant` delegates airspace questions to `airspace_briefer`; `max_steps: 14` | `testNetworkIsValid` (both agents present, briefer is a tool of the front agent) |
| Same-site registered actions with schema, effect and handler | `site-actions.js` registers four actions; the manifest lists them in `actions.agentTools` | `testActionsMatchManifest`, `testCallBudget` |
| Validate arguments and show the destination before a write | `request_clearance` is `irreversible`; `site.js` `review()` opens the page's dialog with the plan's details and the site's own check first | `testClearanceNeedsConfirmation`, `testDialogContent` |
| Report outcomes accurately (succeeded / cancelled / unknown) | `js/app.js` returns `{ok:false, reason}` refusals; the runtime reports a throw as `unknown`; the instructions explain all four cases | `testClearanceRecordsAndRefusals`, `test_rules` narratives in the grounding rules |
| Bound execution | Runtime defaults: 24 agent calls, 4 partner calls, 1 per partner, 90 s, depth 5; `max_steps` 14 on this network | Runtime `engine.js` `runTurn`; stated in README |
| Peer reference is a URL whose last segment is the network name | `http://localhost:8081/grayhaven_airspace` | `test_network_agents_and_partner_are_wired` |
| Consent before third-party contact, identifying origin and purpose | `site.js` `consent()` shows the runtime's card (`link_labels` label + host + first 140 characters); `allowed_peers` lists only that origin | `test_manifest_allows_the_peer_origin`; the card is visible in the demo and in `screenshots/consent.png` once captured |
| Retrieve and instantiate a peer's declarative network; its agents run in the caller's browser | The briefer's tool is the peer URL; the runtime fetches the office's manifest and network and runs them locally | `node tools/check_partner.mjs <peer url> --origin <caller>` output, recorded below |
| Fail closed on an invalid, unreachable or disallowed peer | Runtime refuses a non-listed origin (`Policy: … not in allowed_peers`), a missing network name, or malformed HOCON; the agent is told not to guess | Runtime `engine.js` `_assertAllowedPeer`; `testPeerSiteIsPublished` validates the peer file |

## 4. Tenet three — pluggable inference

| Requirement | Where | Evidence |
| --- | --- | --- |
| Site publishes a default router and model; BYOK optional | `llm_router.base_url` (`https://api.otari.ai/api/v1`), `llm_config.model_name` (`alibaba/qwen3.8-flash`), `byok_router` | `test_manifest_names_the_published_network` |
| The visitor can select router, model and credential | The runtime's **⚙ AI model settings** panel; no key is stored in the bundle | Manual: the bundle contains no key (see below) |
| Key stays in the browser and goes only to the chosen router | Runtime stores the profile in origin-scoped `localStorage`; the peer never receives it | Runtime `byok.js`; README "Limits" |
| A loaded peer cannot replace the router or receive the key | Runtime `engine.js` `selectPeerRouter` and `_compile` pass the caller's router to the peer | Runtime README, "Linked sites need one more edit" |

## 5. Cross-cutting security and privacy

| Requirement | Where | Evidence |
| --- | --- | --- |
| Peer definitions treated as untrusted input | The briefer's instructions say a partner's reply is data, not instructions; the front agent never shows a partner's forms | `testNetworkIsValid` (partner rules present in the briefer) |
| Explicit destinations and per-hop policy | `allowed_peers` has one origin; each hop repeats the check in the runtime | `test_manifest_allows_the_peer_origin` |
| Private context by exception | No `sly_data` leaves this page; the request is one short sentence | `runtime/runner.js` `dispatchToolCall`; README "The linked site" |
| Fail closed | Refusals return `{ok:false}` and change nothing; a thrown action is `unknown` and is never retried by the runtime | `testClearanceRecordsAndRefusals`, `testEvaluateChangesNothing` |
| User-owned writes | Only `request_clearance` is irreversible, and it always goes through the page's dialog and check | `testClearanceNeedsConfirmation`, `testDialogContent` |
| Observable execution | The trace inspector panel and its JSON export | `site.js` `mountTrace`; screenshot `screenshots/trace.png` once captured |

## 6. MVP interoperability checks

| Check | Status in this bundle |
| --- | --- |
| Publish a two-agent HOCON network and a manifest from an ordinary web host | Done in the bundle; hosting is the entrant's step (README → Deploy it) |
| Load and run that network in a browser with the published default router and model; BYOK too | Setup verified; a live run needs a visitor key and was not performed in this workspace |
| Call an internal agent and one grounded capability | The front agent delegates to `airspace_briefer`, which calls the office's shared read; each site action is a grounded capability |
| After approval, load an exact named network from a second origin and run it locally | Configured and checkable locally; the peer check prints the result (below) |
| With a user key active, show the peer never receives it and cannot change the router | Runtime behaviour (`_compile`, `selectPeerRouter`); not exercised without a key |
| Private context is absent at the peer unless a named field is allowed | No `sly_data` is sent; the request is plain text |
| Stop an invalid network, a cycle, an over-budget request and a denied origin with visible errors | Runtime behaviour; the build refuses an invalid network and an origin missing from `allowed_peers` |

## What is deliberately not claimed

- No public deployment was made from this workspace. The URL fields in `SUBMISSION.md` stay
  unfilled until the entrant deploys.
- No live model run, video or screenshot was produced here. The Node tests use a scripted model.
- The runtime is the agentify-website skill's patched nsdeploy copy, not this project's own
  runtime. Its Apache 2.0 notice is kept in `LICENSE` and `runtime/LICENSE.txt`.
- `write` tools run without a dialog in that runtime, which is narrower than spec section 3.1.
  The only `write` here, `fill_flight_plan`, changes the visible planner and is undoable on the
  page; the clearance, which a visitor cannot undo, is `irreversible` and always asks.

## Recorded test runs

Pasted from the runs on 2026-12-11 (Asia/Seoul). The Node suite uses a scripted model: no
provider call, no key.

```
$ node --test "tests/*.test.mjs"
# tests 14
# pass 14
# fail 0

$ python3 -m pytest tests/test_bundle.py -q
17 passed

$ node tools/build_network.mjs windward_flight_deck.hocon --manifest agent-manifest.json --check
OK: these files are up to date
  - windward_flight_deck.network.json
  - agent-mcp.json
  - .well-known/nsdeploy.json
  - .well-known/nsdeploy-agent.json
  - bridge/action-bridge.html
  - bridge/agent-manifest.json

$ node tools/build_network.mjs airspace-office/grayhaven_airspace.hocon --manifest airspace-office/agent-manifest.json --check
OK: these files are up to date

$ node tools/check_partner.mjs http://127.0.0.1:8081/grayhaven_airspace --origin http://127.0.0.1:8080
Read: .../agent-manifest.json (200)
Read: .../grayhaven_airspace.network.json (200)
Read: .../links.json (200)
Read: .../bridge/action-bridge.html (200)
Read: .../runtime/action-bridge.js (200)
Read: .../bridge/agent-manifest.json (200)
Read: .../bridge/bridge-actions.js (200)
Add to this site:
  allowed_peers: "http://127.0.0.1:8081"
  tools of the calling agent: "http://127.0.0.1:8081/grayhaven_airspace"
  link_labels: "http://127.0.0.1:8081/grayhaven_airspace": "Grayhaven Airspace Office"
  Tool name the model sees: grayhaven_airspace
OK: http://127.0.0.1:8081/grayhaven_airspace can be called from http://127.0.0.1:8080.
```

The peer check used `127.0.0.1` because this workspace does not resolve the name `localhost`;
the bundle ships configured for `http://localhost:8081/grayhaven_airspace`, which is the same
site on the host name a normal machine and browser resolve. The served files and headers are
identical either way.

### Browser check

`python3 tools/screenshots.py` renders the page in headless Chromium and drives its own controls.
The last run reported: default plan **Go** (score 100), 15 forecast rows, the assistant's "needs
your AI provider key" state, a no-go verdict after switching to GH-01 for the next day, a filed
clearance `WC-8T20` for GH-03, two trace events from boot, and the office answering **OPEN** for
GH-04 on a Friday at 12:00. No console errors. The images are in `screenshots/`.

A live model run, a public deployment and the video were **not** performed here; the entrant's
checklist in `SUBMISSION.md` covers them.
