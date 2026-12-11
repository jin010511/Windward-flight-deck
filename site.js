// Mounts the flight desk assistant in the page, and wires the live trace inspector to
// the runtime's own trace bus. Load it with <script type="module" src="site.js"></script>.
// The page keeps working when the runtime fails: every panel above is plain HTML.
import { App } from "./js/app.js";

/**
 * Boots the browser runtime in the assistant section and shows its execution boundary
 * events in the trace panel.
 */
export class AssistantMount {
  /** The first chat message once the visitor has a key. */
  static GREETING =
    "I can check a flight window, compare aircraft, fill the planner and file a demo clearance. " +
    "Ask about a zone, the forecast or a caution, or tell me what you want to fly and I will check it.";

  /** The confirmation dialog's words for the one irreversible action. */
  static DIALOGS = {
    request_clearance: {
      title: "File this clearance?",
      sentence:
        "This files a demo clearance for the plan below. The site keeps it in this tab and cannot take it back.",
      confirm: "File the clearance",
      decline: "Don't file",
    },
  };

  /** Boot the runtime and report the result in the status line. */
  static async start() {
    const status = document.querySelector("#assistant-status");
    const siteBase = new URL("./", import.meta.url).href;
    try {
      const { boot } = await import("./runtime/index.js");
      const booted = await boot("#agent-app", {
        originUrl: siteBase,
        sandboxWorkerUrl: new URL("runtime/sandbox-worker.js", siteBase).href,
      });
      AssistantMount.engine = booted.engine;
      AssistantMount.trace = booted.trace;
      AssistantMount.defaultReview = booted.engine.onActionConfirm;
      booted.engine.onActionConfirm = AssistantMount.review;
      AssistantMount.defaultConsent = booted.engine.onConsent;
      booted.engine.onConsent = AssistantMount.consent;
      AssistantMount.mountTrace(booted.trace);
      const needsKey = AssistantMount.needsKey(booted.engine);
      status.textContent = needsKey
        ? "The assistant needs your AI provider key. Add it in AI model settings below."
        : "The assistant is connected to this page.";
      if (!needsKey) {
        AssistantMount.greet();
      }
      return booted.engine;
    } catch (error) {
      status.textContent = "The assistant could not load. You can still use the page directly.";
      console.error("Assistant startup failed", error);
      return null;
    }
  }

  /** Tell whether the chat needs the visitor's key before it can answer. */
  static needsKey(engine) {
    return !engine.mockLLM
      && !engine.publisherFundedLLM
      && (!engine.byokKey || engine.byokKey === "demo");
  }

  /** Replace the runtime's general first chat message with GREETING. */
  static greet() {
    const first = document.querySelector("#ns-msgs .ns-msg.bot");
    if (first) {
      first.textContent = AssistantMount.GREETING;
    }
  }

  /**
   * Ask the visitor to confirm actions before they run. This page's clearance gets the
   * page's own dialog, with the site's check run first. Anything else, such as a partner
   * site's action, gets the runtime's dialog.
   */
  static async review(items) {
    let confirmed = false;
    const pageOrigin = new URL(document.URL).origin;
    if (items.length > 1) {
      for (const item of items) {
        if (item.origin === pageOrigin && Object.hasOwn(AssistantMount.DIALOGS, item.action)) {
          throw new Error(
            `Nothing ran. "${AssistantMount.DIALOGS[item.action].confirm}" needs its own confirmation, so ask the assistant to do that on its own.`,
          );
        }
      }
    }
    const own = items.length === 1 && items[0].origin === pageOrigin;
    if (own && Object.hasOwn(AssistantMount.DIALOGS, items[0].action)) {
      const content = AssistantMount.dialogContent(items[0]);
      if (content.refusal) {
        throw new Error(content.refusal);
      }
      confirmed = await new Promise(AssistantMount.openDialog.bind(null, content));
    } else {
      confirmed = await AssistantMount.defaultReview(items);
    }
    AssistantMount.keepFocusInChat();
    return confirmed;
  }

  /** Ask the visitor, with the runtime's consent card, whether to contact a partner. */
  static async consent(info) {
    const answer = AssistantMount.defaultConsent(info);
    AssistantMount.focusConsentCard();
    const decision = await answer;
    AssistantMount.keepFocusInChat();
    return decision;
  }

  /** Name the newest consent card after its title, and focus it while it waits. */
  static focusConsentCard() {
    const cards = document.querySelectorAll("#ns-msgs .ns-consent");
    const card = cards[cards.length - 1];
    const title = card ? card.querySelector(".ns-consent-title") : null;
    if (!title) {
      return;
    }
    card.setAttribute("role", "group");
    card.setAttribute("aria-label", title.textContent);
    const active = document.activeElement;
    if (active && active !== document.body && !active.closest("#agent-app")) {
      return;
    }
    title.tabIndex = -1;
    title.focus();
  }

  /** Work out what the dialog says for one action: words, readable details, exact call. */
  static dialogContent(item) {
    let details = {};
    try {
      details = AssistantMount.reviewDetails(item.action, item.arguments) || {};
    } catch (error) {
      console.error("Could not add details to the confirmation dialog", error);
    }
    return {
      ...AssistantMount.DIALOGS[item.action],
      details: details,
      refusal: details.refusal,
      exact: `${item.action} on ${item.origin} (${item.effect})\n${JSON.stringify(item.arguments, null, 2)}`,
    };
  }

  /**
   * Give the readable details of the clearance, from the page's own read-only check, so
   * the dialog and the site never disagree. A refusal comes back as {refusal: reason}.
   */
  static reviewDetails(action, args) {
    if (action === "request_clearance") {
      const check = App.page.checkClearance(args);
      if (!check.ok) {
        return { refusal: check.reason };
      }
      const evaluation = check.evaluation;
      return {
        Zone: `${evaluation.zone.id} ${evaluation.zone.name}`,
        Window: `${evaluation.dateLabel} · ${evaluation.flight.start}–${evaluation.flight.end} (${evaluation.plan.durationMin} min)`,
        Aircraft: `${evaluation.drone.name} at ${evaluation.plan.altitudeM} m`,
        Pilot: `${evaluation.pilot.name} (${evaluation.pilot.rating})`,
        Result: `${evaluation.verdict === "caution" ? "Go with cautions" : "Go"} · score ${evaluation.score}`,
        Cautions: evaluation.cautions.length
          ? evaluation.cautions.map((item) => item.detail).join(" ")
          : "None",
      };
    }
    return {};
  }

  /** Open the confirmation dialog. */
  static openDialog(content, resolve) {
    const dialog = document.createElement("dialog");
    dialog.className = "assistant-review";
    dialog.setAttribute("aria-labelledby", "assistant-review-title");
    const heading = document.createElement("h2");
    heading.id = "assistant-review-title";
    heading.textContent = content.title;
    heading.tabIndex = -1;
    heading.autofocus = true;
    const sentence = document.createElement("p");
    sentence.textContent = content.sentence;
    dialog.append(heading, sentence);
    const exact = document.createElement("details");
    const exactLabel = document.createElement("summary");
    exactLabel.textContent = "Technical details";
    const exactText = document.createElement("pre");
    exactText.textContent = content.exact;
    exact.append(exactLabel, exactText);
    const entries = Object.entries(content.details);
    if (entries.length) {
      const list = document.createElement("dl");
      for (const [label, value] of entries) {
        const term = document.createElement("dt");
        term.textContent = label;
        const description = document.createElement("dd");
        description.textContent = String(value);
        list.append(term, description);
      }
      dialog.append(list);
    } else {
      exact.open = true;
    }
    const confirmButton = document.createElement("button");
    confirmButton.textContent = content.confirm;
    confirmButton.addEventListener("click", dialog.close.bind(dialog, "confirm"));
    const declineButton = document.createElement("button");
    declineButton.className = "assistant-decline";
    declineButton.textContent = content.decline;
    declineButton.addEventListener("click", dialog.close.bind(dialog, "decline"));
    dialog.addEventListener("close", AssistantMount.finishDialog.bind(null, dialog, resolve));
    dialog.append(exact, confirmButton, declineButton);
    document.body.append(dialog);
    dialog.showModal();
  }

  /** Remove the closed dialog and report the visitor's choice. */
  static finishDialog(dialog, resolve) {
    dialog.remove();
    resolve(dialog.returnValue === "confirm");
  }

  /** Put focus back in the chat input when a dialog or card left it on the page body. */
  static keepFocusInChat() {
    if (document.activeElement === document.body || document.activeElement === null) {
      document.querySelector("#ns-input")?.focus();
    }
  }

  /**
   * Show the runtime's trace events in the inspector panel.
   *
   * Only boundary facts are shown: the span kind, the agent, tool or peer host it names,
   * its status and how long it took. Payloads, prompts and keys stay out of the panel;
   * the export button writes the runtime's own event record to a file when clicked.
   */
  static mountTrace(trace) {
    const log = document.getElementById("trace-log");
    const count = document.getElementById("trace-count");
    const pause = document.getElementById("trace-pause");
    const clear = document.getElementById("trace-clear");
    const exportButton = document.getElementById("trace-export");
    if (!log || !count) {
      return;
    }
    const rows = new Map();
    let total = 0;
    let paused = false;
    const MAX_ROWS = 200;
    const describe = (event) => {
      const parts = [];
      if (event.network) parts.push(event.network);
      if (event.agent) parts.push(event.agent);
      if (event.tool) parts.push(event.tool);
      if (event.action) parts.push(event.action);
      if (event.peerOrigin) parts.push(`→ ${event.peerOrigin}`);
      else if (event.origin) parts.push(`on ${event.origin}`);
      return parts.join(" · ");
    };
    const stamp = (event) => {
      const when = new Date(event.wall || Date.now());
      return when.toLocaleTimeString("en-GB", { hour12: false });
    };
    const rowFor = (event) => {
      let row = rows.get(event.id || `e${event.seq}`);
      if (!row) {
        row = document.createElement("li");
        row.className = "trace-row";
        const time = document.createElement("span");
        time.className = "trace-time";
        time.textContent = stamp(event);
        const kind = document.createElement("span");
        kind.className = "trace-kind";
        kind.textContent = event.kind || "event";
        const target = document.createElement("span");
        target.className = "trace-target";
        target.textContent = describe(event);
        const detail = document.createElement("span");
        detail.className = "trace-detail";
        row.append(time, kind, target, detail);
        log.append(row);
        if (log.children.length > MAX_ROWS) {
          log.removeChild(log.children[0]);
        }
        rows.set(event.id || `e${event.seq}`, row);
      }
      const detail = row.children[3];
      if (event.phase === "start") {
        detail.textContent = "running…";
        row.setAttribute("data-status", "running");
      } else if (event.phase === "end") {
        const ms = Number.isFinite(event.durationMs) ? `${Math.round(event.durationMs)} ms` : "";
        detail.textContent = [event.status || "ok", ms].filter(Boolean).join(" · ");
        row.setAttribute("data-status", event.status || "ok");
      } else if (event.phase === "note") {
        detail.textContent = "note";
        row.setAttribute("data-status", "note");
      }
      return row;
    };
    // The runtime compiles the network during boot, before this panel is mounted, so
    // show the events it already recorded and then follow the live bus.
    for (const event of Array.isArray(trace.events) ? trace.events : []) {
      total += 1;
      if (event.phase !== "update") {
        rowFor(event);
      }
    }
    count.textContent = `${total} event${total === 1 ? "" : "s"}`;
    trace.addEventListener("event", (message) => {
      total += 1;
      count.textContent = `${total} event${total === 1 ? "" : "s"}`;
      if (paused) {
        return;
      }
      const event = message.detail || {};
      if (event.phase === "update") {
        return;
      }
      rowFor(event);
    });
    if (pause) {
      pause.addEventListener("click", () => {
        paused = !paused;
        pause.setAttribute("aria-pressed", String(paused));
        pause.textContent = paused ? "Resume" : "Pause";
      });
    }
    if (clear) {
      clear.addEventListener("click", () => {
        log.replaceChildren();
        rows.clear();
      });
    }
    if (exportButton) {
      exportButton.addEventListener("click", () => {
        try {
          const data = trace.export();
          const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
          const url = URL.createObjectURL(blob);
          const link = document.createElement("a");
          link.href = url;
          link.download = "windward-trace.json";
          link.click();
          URL.revokeObjectURL(url);
        } catch (error) {
          console.error("Could not export the trace", error);
        }
      });
    }
  }
}

// Boot only in a browser. Node tests import this file to check the dialog's words.
if (typeof window !== "undefined") {
  await AssistantMount.start();
}
