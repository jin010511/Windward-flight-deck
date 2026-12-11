// The airspace office page object. Its one read is shared with other agent sites through
// the action bridge, so the page and a calling site answer from the same function.
import {
  NOTICE_RULES,
  OFFICE,
  ZONES,
  prettyDate,
  statusFor,
  todayISO,
} from "./notices.js";

function fillSelect(select, items, value) {
  select.replaceChildren();
  for (const item of items) {
    const option = document.createElement("option");
    option.value = item.id;
    option.textContent = `${item.id} ${item.name}`;
    select.append(option);
  }
  select.value = value;
}

export class App {
  static page = null;

  static start() {
    App.page = new App();
    App.page.bind();
    App.page.fillOptions();
    App.page.renderRoster();
    App.page.check();
    return App.page;
  }

  constructor() {
    this.version = 0;
    this.lastCheck = null;
    this.elements = {};
  }

  bind() {
    for (const id of [
      "office-form",
      "office-zoneId",
      "office-date",
      "office-start",
      "office-durationMin",
      "office-check",
      "office-result",
      "office-message",
      "office-roster",
      "office-today",
    ]) {
      this.elements[id] = document.getElementById(id);
    }
    this.elements["office-form"].addEventListener("submit", (event) => {
      event.preventDefault();
      this.check();
    });
    this.elements["office-check"].addEventListener("click", () => this.check());
  }

  fillOptions() {
    fillSelect(this.elements["office-zoneId"], ZONES, ZONES[3].id);
    const today = todayISO(new Date());
    this.elements["office-date"].value = today;
    this.elements["office-start"].value = "12:00";
    this.elements["office-durationMin"].value = "30";
    this.elements["office-today"].textContent = prettyDate(today);
  }

  readForm() {
    return {
      zoneId: this.elements["office-zoneId"].value,
      date: this.elements["office-date"].value,
      start: this.elements["office-start"].value,
      durationMin: Number(this.elements["office-durationMin"].value),
    };
  }

  /** A read: the office's answer for one window, changing nothing. */
  status(args) {
    return statusFor(args);
  }

  /** The page's own button: show the answer for the form's window. */
  check() {
    this.elements["office-message"].textContent = "";
    const answer = statusFor(this.readForm());
    this.lastCheck = answer.ok ? answer : null;
    this.show(answer);
    return answer;
  }

  /** Draw the answer. */
  show(answer) {
    const panel = this.elements["office-result"];
    panel.replaceChildren();
    if (!answer.ok) {
      this.elements["office-message"].textContent = answer.reason;
      return;
    }
    const heading = document.createElement("p");
    heading.className = "status-line";
    heading.textContent = `${answer.status.toUpperCase()} · ${answer.zoneId} ${answer.zoneName} · ${answer.dateLabel} ${answer.window.start}–${answer.window.end}`;
    heading.setAttribute("data-status", answer.status);
    const summary = document.createElement("p");
    summary.textContent = answer.summary;
    panel.append(heading, summary);
    for (const notice of answer.notices) {
      const line = document.createElement("p");
      line.className = "notice-line";
      line.textContent = `${notice.id} · ${notice.status} · ${notice.hours} · ${notice.reason}`;
      panel.append(line);
    }
  }

  /** Draw the standing notice roster, which is the same on every date. */
  renderRoster() {
    const list = this.elements["office-roster"];
    list.replaceChildren();
    for (const rule of NOTICE_RULES) {
      const item = document.createElement("li");
      const when = rule.months
        ? `1 Apr–30 Jun`
        : rule.biweekly
          ? `1st and 3rd ${["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][rule.weekday]} ${rule.from}–${rule.to}`
          : rule.weekday === undefined
            ? `Daily ${rule.from}–${rule.to}`
            : `${["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][rule.weekday]} ${rule.from}–${rule.to}`;
      item.textContent = `${rule.id} · ${rule.zoneId} · ${when} · ${rule.status} · ${rule.reason}`;
      list.append(item);
    }
    const temporary = document.createElement("li");
    temporary.textContent = "GHN-03-BLAST · GH-03 · one day in nine, 13:00–15:00 · closed · Quarry blast (temporary)";
    list.append(temporary);
  }

  /** What the page holds, as plain JSON for the assistant and for a calling site. */
  getState() {
    const today = todayISO(new Date());
    return {
      site: {
        name: OFFICE.name,
        datasetNote: OFFICE.datasetNote,
        contact: OFFICE.contact,
      },
      today,
      zones: ZONES.map((zone) => ({ ...zone })),
      rules: NOTICE_RULES.map((rule) => ({
        id: rule.id,
        zoneId: rule.zoneId,
        status: rule.status,
        reason: rule.reason,
        hours: rule.months ? "1 Apr–30 Jun" : rule.weekday === undefined ? `Daily ${rule.from}–${rule.to}` : `${rule.from}–${rule.to}`,
        weekday: rule.weekday === undefined ? null : rule.weekday,
        biweekly: Boolean(rule.biweekly),
        overnight: Boolean(rule.overnight),
      })),
      temporaryNotice: "GHN-03-BLAST on one day in nine, 13:00–15:00, GH-03",
      lastCheck: this.lastCheck ? { ...this.lastCheck } : null,
      version: this.version,
    };
  }
}
