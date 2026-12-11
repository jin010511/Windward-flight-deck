// Standing airspace notices for the Grayhaven coast, as published by the (fictional)
// Grayhaven Airspace Office. The pattern is deterministic, so the same date always gives
// the same notices and the demo works on any day. None of this is real airspace data.
//
// This site is independent of the flight deck, down to its data modules: it imports no
// file from outside this folder, so it can be hosted as its own origin.

/** FNV-1a over a short key, to make the sample roster repeatable. */
function seedOf(text) {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash >>> 0;
}

export const OFFICE = {
  name: "Grayhaven Airspace Office",
  datasetNote:
    "Sample notice roster: standing weekly windows and a repeating temporary notice, generated deterministically. Not real NOTAM data.",
  contact: "notices@grayhaven-airspace.example",
};

export const ZONES = [
  { id: "GH-01", name: "Harbor Approach" },
  { id: "GH-02", name: "North Cliff Reserve" },
  { id: "GH-03", name: "Old Quarry" },
  { id: "GH-04", name: "Pier District" },
  { id: "GH-05", name: "Turbine Ridge" },
];

// weekday: 0 is Sunday. "biweekly" means the first and third such weekday of the month.
export const NOTICE_RULES = [
  {
    id: "GHN-01-CAL",
    zoneId: "GH-01",
    weekday: 2,
    from: "09:00",
    to: "12:00",
    status: "restricted",
    reason: "Aerodrome calibration flights; tower releases the ring case by case.",
  },
  {
    id: "GHN-01-NIGHT",
    zoneId: "GH-01",
    from: "21:00",
    to: "06:00",
    overnight: true,
    status: "closed",
    reason: "Night closure of the approach ring.",
  },
  {
    id: "GHN-04-MARKET",
    zoneId: "GH-04",
    weekday: 6,
    from: "11:00",
    to: "19:00",
    status: "closed",
    reason: "Promenade market; no take-off or landing in the district.",
  },
  {
    id: "GHN-05-LIFT",
    zoneId: "GH-05",
    weekday: 4,
    from: "08:00",
    to: "16:00",
    status: "closed",
    reason: "Turbine blade lift on the ridge road.",
    biweekly: true,
  },
  {
    id: "GHN-02-NEST",
    zoneId: "GH-02",
    months: [4, 5, 6],
    status: "closed",
    reason: "Seabird nesting season closure.",
  },
];

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** Parse "YYYY-MM-DD" into its parts, or null. */
export function parseDate(iso) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ""));
  if (!match) return null;
  const probe = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  if (
    probe.getUTCFullYear() !== Number(match[1]) ||
    probe.getUTCMonth() !== Number(match[2]) - 1 ||
    probe.getUTCDate() !== Number(match[3])
  ) {
    return null;
  }
  return { year: Number(match[1]), month: Number(match[2]), day: Number(match[3]) };
}

/** Minutes since midnight for "HH:MM", or null. */
export function clockToMinutes(value) {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(String(value || ""));
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

export function minutesToClock(minutes) {
  const total = ((Math.round(minutes) % 1440) + 1440) % 1440;
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

export function prettyDate(iso) {
  const parts = parseDate(iso);
  if (!parts) return "";
  const weekday = WEEKDAYS[new Date(Date.UTC(parts.year, parts.month - 1, parts.day)).getUTCDay()];
  return `${weekday}, ${MONTHS[parts.month - 1]} ${parts.day}, ${parts.year}`;
}

export function todayISO(now = new Date()) {
  const shifted = new Date(now.getTime() + 9 * 3600000);
  const y = shifted.getUTCFullYear();
  const m = String(shifted.getUTCMonth() + 1).padStart(2, "0");
  const d = String(shifted.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function weekdayOf(parts) {
  return new Date(Date.UTC(parts.year, parts.month - 1, parts.day)).getUTCDay();
}

/** True when a rule's weekday window falls on this date. */
function ruleAppliesOnDate(rule, parts) {
  if (rule.months && !rule.months.includes(parts.month)) {
    return false;
  }
  if (rule.weekday === undefined) {
    return true;
  }
  if (weekdayOf(parts) !== rule.weekday) {
    return false;
  }
  if (rule.biweekly) {
    return parts.day <= 7 || (parts.day >= 15 && parts.day <= 21);
  }
  return true;
}

/** The rule's intervals on a date, in minutes; an overnight window is split at midnight. */
function intervalsFor(rule) {
  const from = clockToMinutes(rule.from);
  const to = clockToMinutes(rule.to);
  if (from === null || to === null) return [];
  if (rule.overnight && to <= from) {
    return [[from, 1440], [0, to]];
  }
  return [[from, to]];
}

/** The temporary notice for a date, or null. */
export function temporaryNotice(dateISO) {
  const parts = parseDate(dateISO);
  if (!parts) return null;
  if (seedOf(`notice:${dateISO}`) % 9 !== 0) {
    return null;
  }
  return {
    id: "GHN-03-BLAST",
    zoneId: "GH-03",
    from: "13:00",
    to: "15:00",
    status: "closed",
    reason: "Quarry blast; the training area is closed for the afternoon.",
    temporary: true,
  };
}

/**
 * The office's answer for one zone and window.
 *
 * @param {{zoneId: string, date: string, start: string, durationMin: number}} request
 * @returns {object} The status, the notices that apply, and the window that was checked.
 */
export function statusFor(request) {
  const source = request && typeof request === "object" ? request : {};
  const zone = ZONES.find((item) => item.id === source.zoneId);
  if (!zone) {
    return { ok: false, reason: "Choose a zone id from the list: GH-01 to GH-05.", field: "zoneId" };
  }
  const parts = parseDate(source.date);
  if (!parts) {
    return { ok: false, reason: "Give the date as YYYY-MM-DD.", field: "date" };
  }
  const start = clockToMinutes(source.start);
  if (start === null) {
    return { ok: false, reason: "Give the start time as HH:MM in 24 hours.", field: "start" };
  }
  const duration = Number(source.durationMin);
  if (!Number.isInteger(duration) || duration < 5 || duration > 240) {
    return { ok: false, reason: "Give the window in whole minutes, 5 to 240.", field: "durationMin" };
  }
  const end = start + duration;
  const hits = [];
  for (const rule of NOTICE_RULES) {
    if (rule.zoneId !== zone.id || !ruleAppliesOnDate(rule, parts)) {
      continue;
    }
    for (const [from, to] of intervalsFor(rule)) {
      if (start < to && end > from) {
        hits.push({
          id: rule.id,
          reason: rule.reason,
          status: rule.status,
          hours: `${minutesToClock(from)}–${minutesToClock(to)}`,
        });
        break;
      }
    }
  }
  const temporary = temporaryNotice(source.date);
  if (temporary && temporary.zoneId === zone.id) {
    const from = clockToMinutes(temporary.from);
    const to = clockToMinutes(temporary.to);
    if (start < to && end > from) {
      hits.push({
        id: temporary.id,
        reason: temporary.reason,
        status: temporary.status,
        hours: `${temporary.from}–${temporary.to}`,
      });
    }
  }
  const status = hits.some((hit) => hit.status === "closed")
    ? "closed"
    : hits.some((hit) => hit.status === "restricted")
      ? "restricted"
      : "open";
  return {
    ok: true,
    zoneId: zone.id,
    zoneName: zone.name,
    date: source.date,
    dateLabel: prettyDate(source.date),
    window: { start: minutesToClock(start), end: minutesToClock(end), durationMin: duration },
    status,
    notices: hits,
    summary: status === "open"
      ? `No notice for ${zone.id} in that window.`
      : `${zone.id} is ${status} in that window: ${hits.map((hit) => `${hit.reason} (${hit.id}, ${hit.hours})`).join(" ")}`,
    source: "synthetic-sample",
  };
}
