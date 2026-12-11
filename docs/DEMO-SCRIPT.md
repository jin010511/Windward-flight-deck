# Demo script — under two minutes, one take, your own voice

The challenge requires footage of the project running in a browser and **you** explaining it.
Judges are not required to watch past two minutes. No third-party trademarks, no copyrighted
music, no AI narration.

## Before you record

1. `node tools/serve_site.mjs . --port 8080 --open-as 127.0.0.1`
2. `node tools/serve_site.mjs airspace-office --port 8081 --open-as localhost`
3. Open <http://127.0.0.1:8080/> in Chrome, window about 1440×900.
4. Add your own router key in **⚙ AI model settings** (hosted Otari, or OpenRouter). Use a key
   with a spending limit.
5. Run each query below once, so the model is warm and you know the answers.
6. Start a screen recording with the browser's own tab audio muted; record your microphone.
7. Keep the whole thing under 1:55.

## Shot list

| Time | On screen | Say |
| --- | --- | --- |
| 0:00–0:12 | The page top, then the console | "This is Windward Flight Deck, a flight planning site for a drone survey operator. It's plain HTML, CSS and ES modules — and it publishes its own agent." |
| 0:12–0:30 | Point at the planner, press **Run the check** on GH-03 | "The operator's rules live in one module. Out of daylight, above the ceiling, past the battery reserve, into the weekend market window — each one comes back pass, caution or stop, with a reason a pilot can act on." |
| 0:30–0:45 | Switch the zone to GH-01, run the check again | "Harbor Approach needs a tower notice a day ahead. Same day is a no-go, and the page says exactly which rule stopped it." |
| 0:45–1:05 | Ask the assistant: "Check a 25 minute survey with the Skylark at Old Quarry tomorrow at 11:00, 70 metres up." | "The assistant calls the same function, through a registered action. It can only use the four actions this site exposes — read the state, check a plan, fill the planner, file a clearance." |
| 1:05–1:25 | Say "File that clearance." The consent card for the Airspace Office appears — **Allow**. Then the clearance dialog — **File the clearance** | "Before it asks the airspace office, the runtime shows me the host and the request, and nothing leaves until I allow it. The office is a separate agentic website with its own manifest, network and runtime; it runs in my browser, on my key, with only the read it shares." |
| 1:25–1:40 | The filed clearance card with its code, then the trace panel | "Filing is the one thing I can't undo, so it asks first and checks the plan again. And every boundary is visible: compile, agent, tool, action receipt, remote call — with status and duration. Export writes the runtime's own trace JSON." |
| 1:40–1:52 | The office site at <http://localhost:8081/>, check GH-04 on a Saturday | "The office answers from its own published notices: the market closes the pier on Saturday afternoons. No shared database, no central registry — two sites, two agents, one browser." |
| 1:52–1:58 | Back to the flight deck, hero | "Everything is sample data, and the page says so. No key is stored on the publisher's side, and the whole thing is a static bundle." |

## If something goes wrong on camera

- **No key / provider error:** the chat says what to do. Cut, reload, and use the page's own
  buttons for the rule part — that path needs no model at all — then re-add the key.
- **The consent card does not appear:** the peer origin must differ from the page's. Use
  `127.0.0.1:8080` for the deck and `localhost:8081` for the office, as above.
- **The model refuses to call the partner:** say "Ask the airspace office whether GH-04 is open
  Saturday at noon" explicitly. If it still will not, cut and show the office site directly; the
  submission text already explains the hop.

## After recording

Upload to YouTube as **Public** (not Unlisted if the rules require public visibility), title
"Windward Flight Deck — Open Agentic Web Challenge", description with the site URL, and paste the
link into Devpost. Save the four screenshots from `screenshots/` if you changed anything on screen.
