# How the bundle fits together

```
browser tab
├── index.html                     page markup; no framework, no third-party script
│   ├── js/boot.js → js/app.js     one page object: state, form, evaluation, clearances
│   ├── js/rules.js                pure go/caution/no-go functions (no DOM, no fetch)
│   ├── js/data.js                 sample zones, fleet, crew, seeded forecast, daylight
│   └── site.js → runtime/         the assistant: boots the network, mounts the chat,
│                                   shows the confirmation dialog and the trace panel
├── agent-manifest.json            which network, which model router, which peers,
│                                   which actions become tools
├── windward_flight_deck.network.json   two agents and their tools (built from .hocon)
└── bridge/action-bridge.html      the page another agent site loads to use this one
    └── bridge-actions.js          one read shared with other agent sites

second origin
└── airspace-office/               its own manifest, network, runtime, page and bridge;
                                   shares get_airspace_status with any caller
```

## One rule engine, three callers

```
page button ─┐
             ├─→ js/rules.js evaluatePlan(plan, now) ─→ checks, verdict, score
agent tool ──┤
             └─→ the clearance dialog's read-only check
```

The model never decides whether a flight is allowed. It can only choose arguments and call the
site's function; the function returns `pass`, `warn` or `fail`. A `no_go` cannot be filed by any
path, and a `caution` cannot be filed until the visitor agrees to it.

## What crosses the origin boundary

1. The briefer agent decides to ask the airspace office. Its tool is the office's network URL.
2. The runtime shows a consent card: the office's label, its host, and the first 140 characters of
   the request. Nothing is fetched before the visitor answers.
3. On **Allow**, the runtime fetches the office's `agent-manifest.json`, its network file,
   `links.json`, and its bridge. The office's network runs in this tab, on this visitor's router and
   key, with only the read its bridge lists in `callerOrigins`.
4. The answer comes back as text. The briefer returns it to the front agent; the front agent shows
   it as facts and gives the office's page link. Its forms are never shown.

The caller's `allowed_peers` lists exactly one origin, so the runtime refuses every other one.

## State and versions

The page keeps one `version` counter. Every change to the planner or the clearance list increments
it. `request_clearance` takes `expectedVersion` and refuses a mismatch, so a visitor never confirms
one plan and files another. Tool results live for one turn, so the action's description tells the
agent to read the state again in the same turn it files.

## The inspector

`runtime/trace.js` is an event bus for every boundary: `compile`, `model`, `agent`, `tool`,
`remote_fetch`, `remote_call`, `consent`, `action_receipts`. `site.js` subscribes after boot, shows
the events already recorded during compile, and renders only names, status and duration. The full
event record, with payloads, is available through **Export JSON** for the visitor who asks for it.

## Why the build script is in `tools/`

`windward_flight_deck.network.json` is generated from the `.hocon` by the agentify-website skill's
builder (Apache 2.0, copied here so the bundle can be rebuilt without the skill). It parses with the
runtime's own HOCON parser, validates with its validator, checks the manifest and bridge, and refuses
leftover `<...>`, `TODO`, demo mode, unlisted tools and disallowed peer URLs.
