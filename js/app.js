// The page's one page object. Every button and the assistant call these methods, so the
// manual UI and the agent follow the same rules. Nothing here talks to a server.
import {
  DRONES,
  LIMITS,
  MISSIONS,
  PILOTS,
  SITE,
  ZONES,
  addDays,
  daylightFor,
  forecastFor,
  prettyDate,
  seedOf,
  todayISO,
} from "./data.js";
import { evaluatePlan, minutesToClock } from "./rules.js";

const PEER_PAGE = "airspace-office/index.html";

/** Fill a select with options and choose one value. */
function fillSelect(select, items, value, labelOf = (item) => item.name) {
  select.replaceChildren();
  for (const item of items) {
    const option = document.createElement("option");
    option.value = item.id;
    option.textContent = labelOf(item);
    select.append(option);
  }
  select.value = value;
}

/** A short "Sat, Dec 12, 2026 · 10:00–10:30" label for a clearance. */
function windowLabel(record) {
  return `${record.dateLabel} · ${record.start}–${record.end}`;
}

export class App {
  /** The page object, created once when the page loads. */
  static page = null;

  /** The clock, so a test can pin the date the page works from. */
  static now = () => new Date();

  /** Start the page: fill the controls, then run one check on the default plan. */
  static start() {
    App.page = new App();
    App.page.bind();
    App.page.fillOptions();
    App.page.loadDefaults();
    App.page.renderNotes();
    App.page.check();
    return App.page;
  }

  constructor() {
    this.version = 0;
    this.clearances = [];
    this.evaluation = null;
    this.plan = null;
    this.elements = {};
  }

  /** Keep the elements the page writes to. */
  bind() {
    const ids = [
      "plan-form",
      "plan-zoneId",
      "plan-date",
      "plan-start",
      "plan-durationMin",
      "plan-altitudeM",
      "plan-droneId",
      "plan-pilotId",
      "plan-mission",
      "evaluate-button",
      "clear-button",
      "plan-message",
      "verdict-label",
      "verdict-detail",
      "verdict-score",
      "verdict-summary",
      "check-source",
      "check-list",
      "weather-source",
      "weather-rows",
      "weather-note",
      "clearance-empty",
      "clearance-latest",
      "clearance-history",
    ];
    for (const id of ids) {
      this.elements[id] = document.getElementById(id);
    }
    this.elements["plan-form"].addEventListener("submit", (event) => {
      event.preventDefault();
      this.requestFromForm();
    });
    this.elements["evaluate-button"].addEventListener("click", () => {
      this.evaluateFromForm();
    });
    for (const zone of ZONES) {
      const group = document.getElementById(`map-${zone.id}`);
      if (group) {
        const pick = () => {
          this.elements["plan-zoneId"].value = zone.id;
          this.evaluateFromForm();
        };
        group.addEventListener("click", pick);
        group.addEventListener("keydown", (event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            pick();
          }
        });
      }
    }
  }

  /** Fill the selects from the site's data. */
  fillOptions() {
    fillSelect(this.elements["plan-zoneId"], ZONES.map((zone) => ({
      id: zone.id,
      name: `${zone.id} ${zone.name}`,
    })), ZONES[2].id);
    fillSelect(this.elements["plan-droneId"], DRONES, DRONES[1].id);
    fillSelect(this.elements["plan-pilotId"], PILOTS, PILOTS[0].id);
    fillSelect(this.elements["plan-mission"], MISSIONS, MISSIONS[0].id);
  }

  /** Put a workable sample plan in the form. */
  loadDefaults() {
    const today = todayISO(App.now());
    const date = addDays(today, 1);
    this.elements["plan-date"].value = date;
    this.elements["plan-date"].min = today;
    this.elements["plan-date"].max = addDays(today, LIMITS.maxLeadDays);
    this.elements["plan-start"].value = "10:00";
    this.elements["plan-durationMin"].value = "30";
    this.elements["plan-altitudeM"].value = "80";
    this.plan = this.readForm();
  }

  /** Write the dataset note and the forecast source under the panels. */
  renderNotes() {
    this.elements["weather-note"].textContent =
      "Synthetic sample forecast (not real weather). " + SITE.datasetNote;
  }

  /** Read the plan from the form controls. */
  readForm() {
    return {
      zoneId: this.elements["plan-zoneId"].value,
      droneId: this.elements["plan-droneId"].value,
      pilotId: this.elements["plan-pilotId"].value,
      mission: this.elements["plan-mission"].value,
      date: this.elements["plan-date"].value,
      start: this.elements["plan-start"].value,
      durationMin: Number(this.elements["plan-durationMin"].value),
      altitudeM: Number(this.elements["plan-altitudeM"].value),
    };
  }

  /** Put a plan into the form controls. */
  writeForm(plan) {
    this.elements["plan-zoneId"].value = plan.zoneId;
    this.elements["plan-droneId"].value = plan.droneId;
    this.elements["plan-pilotId"].value = plan.pilotId;
    this.elements["plan-mission"].value = plan.mission;
    this.elements["plan-date"].value = plan.date;
    this.elements["plan-start"].value = plan.start;
    this.elements["plan-durationMin"].value = String(plan.durationMin);
    this.elements["plan-altitudeM"].value = String(plan.altitudeM);
    this.plan = { ...plan };
  }

  /** The evaluation for a set of arguments, without touching the page. */
  evaluatePlan(args) {
    return evaluatePlan(args, { now: App.now() });
  }

  /** The current evaluation for a plan, or a fresh one. */
  evaluatePlanNow(plan) {
    return this.evaluatePlan(plan);
  }

  /** A read: answer what a plan would come to, changing nothing on the page. */
  evaluate(args) {
    return this.evaluatePlan(args);
  }

  /** Run the check on whatever the form holds and show it. */
  check() {
    const evaluation = this.evaluatePlan(this.readForm());
    this.plan = this.readForm();
    this.show(evaluation, "form");
    return evaluation;
  }

  /** Write the planner's message line; say whether it reports a refusal or a filed clearance. */
  setMessage(text, kind = "info") {
    const line = this.elements["plan-message"];
    line.textContent = text;
    line.classList.toggle("is-error", kind === "error");
    line.classList.toggle("is-ok", kind === "ok");
  }

  /** Evaluate a plan from the form, showing refusals in the page's own message. */
  evaluateFromForm() {
    this.setMessage("");
    this.check();
  }

  /** Ask for clearance from the form: one evaluation, then the site's check. */
  requestFromForm() {
    this.setMessage("");
    const plan = this.readForm();
    const check = this.checkClearance({ ...plan, expectedVersion: this.version, acknowledgeCautions: true });
    if (!check.ok) {
      this.setMessage(check.reason, "error");
      return null;
    }
    return this.requestClearance({ ...plan, expectedVersion: this.version, acknowledgeCautions: true });
  }

  /** A write: put a plan in the planner and show its check, undoing nothing. */
  fillPlan(args) {
    this.setMessage("");
    const evaluation = this.evaluatePlan(args);
    if (!evaluation.ok) {
      this.setMessage(evaluation.reason, "error");
      return { ok: false, reason: evaluation.reason, field: evaluation.field };
    }
    this.writeForm(evaluation.plan);
    this.show(evaluation, "form");
    this.version += 1;
    return {
      ok: true,
      message: "The planner now holds this plan.",
      plan: evaluation.plan,
      verdict: evaluation.verdict,
      version: this.version,
    };
  }

  /**
   * The read-only check an irreversible clearance request runs first.
   *
   * It changes nothing: the page's own submit button, the confirmation dialog and the
   * assistant all read the same answer before anything is filed.
   */
  checkClearance(args) {
    const evaluation = this.evaluatePlan(args);
    if (!evaluation.ok) {
      return { ok: false, reason: evaluation.reason, field: evaluation.field };
    }
    if (args.expectedVersion !== this.version) {
      return {
        ok: false,
        reason: `The page changed since that reading (now version ${this.version}). Run the check again.`,
        field: "expectedVersion",
      };
    }
    if (evaluation.verdict === "no_go") {
      return {
        ok: false,
        reason: `No-go: ${evaluation.blockers.map((item) => item.detail).join(" ")}`,
        field: "plan",
        evaluation,
      };
    }
    if (evaluation.cautions.length && args.acknowledgeCautions !== true) {
      return {
        ok: false,
        reason: `The visitor has to agree to the caution items first: ${evaluation.cautions
          .map((item) => item.detail)
          .join(" ")}`,
        field: "acknowledgeCautions",
        requiresCautionAgreement: true,
        evaluation,
      };
    }
    return { ok: true, evaluation };
  }

  /**
   * An irreversible request: file a clearance for a plan the site has just checked.
   *
   * A refusal returns ok false and files nothing. Only a checked, acknowledged plan is
   * written, and it gets a code the visitor can quote.
   */
  requestClearance(args) {
    this.setMessage("");
    const check = this.checkClearance(args);
    if (!check.ok) {
      this.setMessage(check.reason, "error");
      return { ok: false, reason: check.reason, field: check.field };
    }
    const evaluation = check.evaluation;
    const sequence = this.clearances.length + 1;
    const suffix = seedOf(`${evaluation.plan.date}:${evaluation.plan.zoneId}:${evaluation.plan.start}:${sequence}`)
      .toString(36)
      .toUpperCase()
      .padStart(4, "0")
      .slice(-4);
    const record = {
      code: `WC-${suffix}`,
      filedAt: new Date().toISOString(),
      date: evaluation.plan.date,
      dateLabel: evaluation.dateLabel,
      start: evaluation.flight.start,
      end: evaluation.flight.end,
      durationMin: evaluation.plan.durationMin,
      zoneId: evaluation.plan.zoneId,
      zoneName: evaluation.zone.name,
      droneId: evaluation.plan.droneId,
      droneName: evaluation.drone.name,
      pilotId: evaluation.plan.pilotId,
      pilotName: evaluation.pilot.name,
      mission: evaluation.plan.mission,
      missionName: evaluation.mission.name,
      altitudeM: evaluation.plan.altitudeM,
      verdict: evaluation.verdict,
      score: evaluation.score,
      cautions: evaluation.cautions.map((item) => item.detail),
      note: typeof args.note === "string" ? args.note.trim().slice(0, 140) : "",
      noticeRequired: evaluation.zone.noticeHours > 0,
    };
    this.clearances.push(record);
    this.writeForm(evaluation.plan);
    this.show(evaluation, "filed");
    this.showClearances();
    this.version += 1;
    this.setMessage(`Clearance ${record.code} filed for ${windowLabel(record)}. The site keeps it in this tab.`, "ok");
    return {
      ok: true,
      clearance: record,
      version: this.version,
      message: `Clearance ${record.code} filed for ${windowLabel(record)}.`,
    };
  }

  /** Draw one evaluation: the verdict, every check and the forecast table. */
  show(evaluation, source) {
    if (!evaluation.ok) {
      this.elements["verdict-label"].textContent = "Check the form";
      this.elements["verdict-label"].setAttribute("data-verdict", "refused");
      this.elements["verdict-detail"].textContent = evaluation.reason;
      this.elements["verdict-score"].replaceChildren();
      this.elements["verdict-summary"].textContent = "";
      this.elements["check-list"].replaceChildren();
      this.elements["check-source"].textContent = "The plan needs a fix before it can be checked.";
      return;
    }
    this.evaluation = evaluation;
    const labels = {
      go: "Go",
      caution: "Go with cautions",
      no_go: "No-go",
    };
    this.elements["verdict-label"].textContent = labels[evaluation.verdict];
    this.elements["verdict-label"].setAttribute("data-verdict", evaluation.verdict);
    this.elements["verdict-detail"].textContent =
      `${evaluation.zone.name} · ${evaluation.dateLabel} · ${evaluation.flight.start}–${evaluation.flight.end} · ` +
      `${evaluation.drone.name}`;
    const score = this.elements["verdict-score"];
    score.replaceChildren();
    const scoreValue = document.createElement("span");
    scoreValue.textContent = String(evaluation.score);
    const scoreLabel = document.createElement("small");
    scoreLabel.textContent = "score";
    score.append(scoreValue, scoreLabel);
    this.elements["verdict-summary"].textContent = this.summaryLine(evaluation);
    this.elements["check-source"].textContent =
      source === "filed"
        ? `Filed plan · ${evaluation.checks.length} checks`
        : `Plan · ${evaluation.checks.length} checks · sample forecast`;
    const list = this.elements["check-list"];
    list.replaceChildren();
    for (const item of evaluation.checks) {
      const row = document.createElement("li");
      row.className = `check check-${item.status}`;
      row.setAttribute("data-check", item.id);
      const name = document.createElement("span");
      name.className = "check-label";
      name.textContent = item.label;
      const status = document.createElement("span");
      status.className = "check-status";
      status.textContent = item.status === "pass" ? "Pass" : item.status === "warn" ? "Caution" : "Stop";
      const detail = document.createElement("p");
      detail.className = "check-detail";
      detail.textContent = item.detail;
      row.append(name, status, detail);
      list.append(row);
    }
    this.showWeather(evaluation);
    for (const zone of ZONES) {
      const group = document.getElementById(`map-${zone.id}`);
      if (group) {
        group.setAttribute("aria-pressed", String(zone.id === evaluation.plan.zoneId));
      }
    }
  }

  /** One sentence a coach or pilot can read at a glance. */
  summaryLine(evaluation) {
    if (evaluation.verdict === "no_go") {
      return `Not today: ${evaluation.blockers.length} rule${evaluation.blockers.length === 1 ? "" : "s"} stop this plan.`;
    }
    const parts = [
      `Wind ${evaluation.weather.windMs} m/s, gusts ${evaluation.weather.gustMs} m/s, visibility ${evaluation.weather.visibilityKm} km.`,
      `Ceiling ${evaluation.limits.ceilingM} m, about ${evaluation.limits.batteryPercent}% of the battery.`,
    ];
    if (evaluation.cautions.length) {
      parts.push(`${evaluation.cautions.length} caution item to acknowledge.`);
    }
    return parts.join(" ");
  }

  /** Show the hours the flight covers from the sample forecast. */
  showWeather(evaluation) {
    const forecast = forecastFor(evaluation.plan.zoneId, evaluation.plan.date);
    this.elements["weather-source"].textContent =
      `${evaluation.zone.name} · ${evaluation.dateLabel} · synthetic sample`;
    const body = this.elements["weather-rows"];
    body.replaceChildren();
    for (const hour of forecast.hours) {
      const row = document.createElement("tr");
      const cells = [
        `${String(hour.hour).padStart(2, "0")}:00`,
        `${hour.windMs} m/s`,
        `${hour.gustMs} m/s`,
        `${hour.visibilityKm} km`,
        `${hour.precipMm} mm/h`,
        `${hour.tempC} °C`,
      ];
      for (const text of cells) {
        const cell = document.createElement("td");
        cell.textContent = text;
        row.append(cell);
      }
      body.append(row);
    }
    const daylight = daylightFor(evaluation.plan.date);
    this.elements["weather-note"].textContent =
      `Daylight ${daylight.sunrise}–${daylight.sunset} (approx.). Synthetic sample forecast — not real weather.`;
  }

  /** Draw the clearance card and history. */
  showClearances() {
    const latest = this.clearances[this.clearances.length - 1];
    this.elements["clearance-empty"].hidden = Boolean(latest);
    const card = this.elements["clearance-latest"];
    card.replaceChildren();
    if (latest) {
      const heading = document.createElement("p");
      heading.className = "clearance-code";
      heading.textContent = latest.code;
      const line = document.createElement("p");
      line.textContent = `${latest.zoneId} ${latest.zoneName} · ${windowLabel(latest)}`;
      const detail = document.createElement("p");
      detail.className = "hint";
      detail.textContent =
        `${latest.droneName} · ${latest.pilotName} · ${latest.missionName} · ${latest.altitudeM} m · ` +
        `${latest.verdict === "caution" ? "cautions acknowledged" : "no cautions"}`;
      const note = document.createElement("p");
      note.className = "hint";
      note.textContent = latest.noticeRequired
        ? "A tower notice is filed with this clearance in the demo."
        : "No tower notice needed for this zone.";
      card.append(heading, line, detail, note);
    }
    const history = this.elements["clearance-history"];
    history.replaceChildren();
    for (const record of this.clearances.slice(0, -1).reverse()) {
      const item = document.createElement("li");
      item.textContent = `${record.code} · ${record.zoneId} · ${windowLabel(record)}`;
      history.append(item);
    }
  }

  /** What the page shows and holds, as plain JSON for the assistant. */
  getState() {
    const today = todayISO(App.now());
    const latest = this.clearances.length ? this.clearances[this.clearances.length - 1] : null;
    return {
      site: {
        name: SITE.name,
        operator: SITE.operator,
        region: SITE.region,
        datasetNote: SITE.datasetNote,
        contact: SITE.contact,
      },
      today,
      forecastWindow: { from: today, to: addDays(today, LIMITS.maxLeadDays) },
      limits: { ...LIMITS },
      zones: ZONES.map((zone) => ({ ...zone, map: undefined })),
      drones: DRONES.map((drone) => ({ ...drone })),
      pilots: PILOTS.map((pilot) => ({ ...pilot })),
      missions: MISSIONS.map((mission) => ({ ...mission })),
      plan: this.plan ? { ...this.plan } : null,
      evaluation: this.evaluation && this.evaluation.ok
        ? {
            verdict: this.evaluation.verdict,
            score: this.evaluation.score,
            cautions: this.evaluation.cautions,
            blockers: this.evaluation.blockers,
            flight: this.evaluation.flight,
            dateLabel: this.evaluation.dateLabel,
            weather: this.evaluation.weather,
            limits: this.evaluation.limits,
          }
        : null,
      version: this.version,
      clearances: this.clearances.map((record) => ({ ...record })),
      latestClearance: latest ? { ...latest } : null,
      peer: {
        name: "Grayhaven Airspace Office",
        page: this.pageUrl(PEER_PAGE),
        network: "grayhaven_airspace",
        description:
          "A separate agent site that publishes sample airspace notices. Ask it whether a zone is open for a window.",
      },
    };
  }

  /** An absolute address for a file in this bundle, for links the assistant gives. */
  pageUrl(path) {
    const base = typeof document !== "undefined" && document.baseURI ? document.baseURI : "http://localhost:8080/";
    try {
      return new URL(path, base).href;
    } catch {
      return path;
    }
  }

  /** The ids the assistant may pass, so the schema can list the real ones. */
  catalog() {
    return {
      zones: ZONES.map((zone) => zone.id),
      drones: DRONES.map((drone) => drone.id),
      pilots: PILOTS.map((pilot) => pilot.id),
      missions: MISSIONS.map((mission) => mission.id),
    };
  }
}
