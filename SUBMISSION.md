# Devpost submission draft — Open Agentic Web Challenge

Copy each block into the matching Devpost field. Replace the three placeholders in angle
brackets after the site is deployed and the video is uploaded. Nothing here claims a
deployment, a video or a screenshot that does not exist yet.

---

## Project name

Windward Flight Deck — drone flight clearance on the open agentic web

## Elevator pitch (one line)

An agentic website where a drone operator's assistant checks a flight against the operator's
rules, asks a separate airspace office over the open agentic web, and files a clearance only
after the visitor agrees.

## Try it

- **Live site:** https://jin010511.github.io/Windward-flight-deck/
- **Airspace office (second agent site):** https://jin010511.github.io/Windward-flight-deck/airspace-office/
- **Video (under two minutes, entrant narrating):** `<YOUTUBE URL>` — the recorded cut is
  `demo/windward-demo-1080p.mp4` (1:26, 1080p, silent with captions); the entrant's own voice is laid
  over it following `docs/DEMO-SCRIPT-VOICE.md`, then it goes to YouTube as Public.
- **Source:** https://github.com/jin010511/Windward-flight-deck (MIT; runtime is Apache 2.0)

## Inspiration

A drone survey operator spends the first hour of every job answering the same questions by
hand: is the zone open, is the forecast inside the aircraft's limits, is the pilot rated for
this airspace, is the flight inside daylight, does the tower need a day's notice, and has anyone
filed a notice for the quarry blast this afternoon? The answers live in five places, and the
person asking is standing in a field with a phone.

An agent can do that work, but only if the site's rules are the ones the agent runs, and only if
the airspace notice comes from the authority that owns it rather than from the operator's copy.
That is exactly the problem the open agentic web is for: a page that publishes its agent, and a
second page that publishes its notices, meeting in the visitor's browser with the visitor's key.

## What it does

Windward Flight Deck is a static website for a fictional survey operator on the Grayhaven coast.
It holds five sample zones, three aircraft, three pilots, four mission types, a deterministic
sample forecast, and the operator's go / caution / no-go rules.

- **The console** checks a plan against eleven rules — forecast window, tower notice, pilot
  rating, daylight, wind, gusts, visibility, rain, temperature, endurance with a 20% reserve, and
  ceiling — plus a weekend market window. Each check returns pass, warn or fail with a sentence a
  pilot can act on.
- **The assistant** does the same by conversation. It reads the page's state with a registered
  action, calls the same evaluation function the buttons call, puts a plan into the visible
  planner, and files a clearance. It cannot invent a zone, a ceiling or a clearance code: every
  fact comes from a tool result.
- **The airspace office** is a second agentic website with its own manifest, network, runtime and
  page. The flight deck's briefer agent asks it, after the visitor approves a consent card that
  names the host and the request, whether a zone is open for the window. The office runs in the
  caller's browser on the caller's key with only the read its bridge shares.
- **Clearances** are irreversible. The browser asks the visitor first, the dialog shows the
  zone, window, aircraft, pilot, altitude, cautions and verdict, and the site's own check refuses
  a no-go plan, a stale version or an unacknowledged caution before the dialog even opens.
- **The trace inspector** shows every boundary the tab crossed: compile, model call, agent call,
  tool call, action receipt and remote call, with status and duration, and exports the runtime's
  own trace JSON.

## How it is built

- **Data-only network.** The agents, instructions and tools are a HOCON source built into
  `windward_flight_deck.network.json`, a resolved Neuro SAN JSON document. No agent server runs.
- **Browser runtime.** The site embeds the nsdeploy browser runtime from the agentify-website
  skill; the runtime validates the network before any model call, offers the site's registered
  actions as tools, enforces step and time limits, and gates third-party origins through
  `allowed_peers` and a consent card.
- **Site actions, not prompt tricks.** Four actions wrap the same page object the buttons use:
  `get_flight_deck_state` (read), `evaluate_flight` (read), `fill_flight_plan` (write),
  `request_clearance` (irreversible). Arguments are JSON-Schema validated; a refusal comes back
  as `{ok: false, reason, field}` and changes nothing.
- **Pluggable inference.** No publisher key. The visitor picks a router (hosted Otari or
  OpenRouter are offered) and pastes a key that stays in the browser and goes only to that
  router. A loaded peer network inherits the caller's router, never its own.
- **Static hosting.** HTML, CSS and ES modules only. `.nojekyll` for GitHub Pages; the bundled
  `tools/serve_site.mjs` documents the headers a host with `_header` support should send for a
  cross-origin peer.

## How we verified it

- `node --test "tests/*.test.mjs"` — 14 tests over the real runtime and the real page code with a
  scripted model: network validity, manifest/action agreement, prompt budget, state read, a read
  that leaves the page untouched, 15 rule cases, input refusals, the write, the irreversible
  action's confirmation, stale versions, cautions, the dialog's details, the bridge read and the
  peer bundle.
- `python3 -m pytest tests/test_bundle.py` — 17 checks: file layout, manifest/discovery/peer
  consistency, no secret in published files, and an HTTP smoke test with the bundled server that
  confirms the public agent files are served with `Access-Control-Allow-Origin: *` and the bridge
  can be framed.
- `node tools/build_network.mjs … --check` — the build's own validation, with no errors or
  warnings.
- The bundled checker `node tools/check_partner.mjs` loads the peer's public files the way a
  calling site does and reports what its bridge shares.

Not verified here: a live deployment, a YouTube upload, and the screenshots. Those are recorded
after deployment, and the site has not been pushed anywhere public from this workspace.

## Challenges

- **Rules must have one owner.** The tempting version copies the flight rules into the agent's
  instructions. Then the page and the assistant drift, and the assistant confidently files a
  no-go. The rule engine is therefore a pure module that both call, and the confirmation dialog
  calls the same read-only check the action calls.
- **A write is not the model's decision.** The runtime runs `write` tools immediately and asks
  only for `irreversible` ones. Filing a clearance is the one action that spends something the
  visitor cannot undo, so it is `irreversible`, and the dialog's confirm button spells out what it
  does.
- **The peer has to answer from its own data.** The airspace office shares one read, and only
  because its public page shows the same roster. The bridge frame has no page, so the read runs on
  the office's data module with a fresh store, not on the caller's page.
- **Sample data has to be repeatable.** A demo that changes with the weather cannot be tested. The
  forecast is a seeded generator from zone and date; the tests pin the clock and the date.

## Accomplishments

- Two linked agentic websites, each with its own manifest, network, runtime and page, where the
  caller's visitor sees exactly what leaves their browser and can decline it.
- A go/no-go engine a real pilot would recognise, with the evidence behind each verdict (sample
  size is the forecast window and the checks, not a score alone).
- A live trace inspector that makes the invisible parts of an agent run visible: which agent ran,
  which tool was called, which origin was contacted, and how long each took.
- A static bundle that runs from `python -m http.server`-class hosting with no server, no key on
  the publisher's side, and no third-party script.

## What we learned

The hard part of an open agentic web is not the model call. It is deciding which site owns which
fact, and making the hand-off visible enough that a person can say no. The consent card, the
`allowed_peers` list and the read-only check before the dialog are the product, not the plumbing.

## What's next

- A real operator's data: import a flight log, keep a clearance history server-side, and sign the
  clearance receipt.
- More peer sites: weather, landowner permission, and a maintenance system, each publishing its
  own network.
- A small trust registry so a caller can see who publishes a peer network and what it may read.

## Built with

HTML, CSS, JavaScript (ES modules), JSON, Neuro SAN agent-network format, nsdeploy browser
runtime, Model Context Protocol concepts, Otari / OpenRouter (BYOK), Node 22 test runner, Python
pytest, GitHub Pages (deployment target).

## Required submission fields

| Devpost field | Fill with |
| --- | --- |
| Website URL | `<PUBLIC SITE URL>` |
| Video demo URL | `<YOUTUBE URL>` (under 2 minutes, browser footage, entrant speaking) |
| Code repository | `<PUBLIC REPO URL>` |
| Screenshots | `screenshots/console.png`, `screenshots/checks.png`, `screenshots/clearance.png`, `screenshots/trace.png`, `screenshots/office.png`, `screenshots/assistant.png`, `screenshots/phone.png` (regenerated from the live site with `python3 tools/screenshots.py`) |
| Text description | The "What it does" and "How it is built" sections above |
| Otari account email (optional) | Only if an Otari key was used: `jin010511@naver.com` |

## Before submitting — entrant checklist

1. Deploy the bundle (see README → Deploy it) and open the public URL.
2. Put a key in **⚙ AI model settings** and run one clear plan, one caution plan, one no-go plan,
   and one airspace-office question. Save the four screenshots.
3. Record the video with your own voice, under two minutes, following `docs/DEMO-SCRIPT.md`.
4. Paste the public URL into `tools/set_deployment.py` (`--same-origin --site-url …` or
   `--peer-url …`), rebuild, and commit.
5. Register on Devpost, then submit with the fields above. The competition rules do not allow
   third-party trademarks, copyrighted music or AI-generated narration in the video.
