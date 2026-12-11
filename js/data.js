// Sample operating data for Windward Flight Deck, a fictional drone survey operator
// on the fictional Grayhaven coast.
//
// Everything in this file is synthetic and deterministic: the same zone, drone and date
// always produce the same forecast and daylight values, so the demo works on any day
// and every test can be repeated. It is NOT real weather, airspace or NOTAM data, and
// the page says so in three places. Nothing here is fetched from a network.

export const SITE = {
  name: "Windward Flight Deck",
  operator: "Windward Aerial Survey",
  region: "Grayhaven Coast",
  datasetNote:
    "Sample dataset: zones, aircraft, crew, forecasts and notices are synthetic and deterministic. Not for real flight planning.",
  contact: "ops@windward.example",
  specUrl: "https://github.com/cognizant-ai-labs/agentic-web/blob/main/docs/worldwide_agentic_web_mvp_spec.md",
};

// Operating limits the site enforces in js/rules.js. They are also shown to the agent
// through the state read, so the agent never has to guess a number.
export const LIMITS = {
  reserveFraction: 0.2, // battery kept in reserve, so usable flight time is 80%
  minVisibilityKm: 5,
  maxPrecipMmPerHour: 0.2,
  minTempC: -5,
  maxTempC: 40,
  maxLeadDays: 6, // the sample forecast covers today and the next six days
  maxDurationMin: 120,
  minDurationMin: 5,
  minAltitudeM: 5,
  maxAltitudeM: 120,
  cautionWindFraction: 0.9, // a wind within 10% of the aircraft limit is a caution
  cautionVisibilityKm: 7,
  cautionBatteryPercent: 75,
};

export const ZONES = [
  {
    id: "GH-01",
    name: "Harbor Approach",
    airspace: "Controlled aerodrome ring",
    ceilingM: 60,
    rating: "BVLOS",
    noticeHours: 24,
    map: { x: 250, y: 200, r: 76 },
    summary:
      "Class D ring around Grayhaven Regional. Flights need a tower notice filed at least a day ahead.",
  },
  {
    id: "GH-02",
    name: "North Cliff Reserve",
    airspace: "Seasonal wildlife restriction",
    ceilingM: 120,
    rating: "VLOS",
    noticeHours: 0,
    closedMonths: [4, 5, 6],
    map: { x: 135, y: 95, r: 58 },
    summary:
      "Seabird colony. Closed to all take-offs and landings from 1 April to 30 June each year.",
  },
  {
    id: "GH-03",
    name: "Old Quarry",
    airspace: "Training area",
    ceilingM: 120,
    rating: "VLOS",
    noticeHours: 0,
    map: { x: 400, y: 110, r: 54 },
    summary:
      "Disused quarry used for training and sensor tests. Open all year, no notice required.",
  },
  {
    id: "GH-04",
    name: "Pier District",
    airspace: "Populated area",
    ceilingM: 30,
    rating: "BVLOS",
    noticeHours: 0,
    crowd: { weekdays: [0, 6], from: "11:00", to: "19:00" },
    map: { x: 300, y: 335, r: 60 },
    summary:
      "Promenade and pier. 30 m ceiling, and no take-off at weekends between 11:00 and 19:00 while the market runs.",
  },
  {
    id: "GH-05",
    name: "Turbine Ridge",
    airspace: "Industrial buffer",
    ceilingM: 90,
    rating: "BVLOS",
    noticeHours: 0,
    map: { x: 470, y: 290, r: 54 },
    summary:
      "Wind farm service road. Flights stay clear of the turbine line and above the ridge road.",
  },
];

export const DRONES = [
  {
    id: "skylark",
    name: "Skylark M4",
    class: "C2",
    enduranceMin: 38,
    maxWindMs: 10,
    maxGustMs: 12,
    maxAltitudeM: 120,
    massG: 249,
    summary: "Compact survey quadcopter with a 38 minute endurance.",
  },
  {
    id: "petrel",
    name: "Petrel X2",
    class: "C2",
    enduranceMin: 46,
    maxWindMs: 12,
    maxGustMs: 15,
    maxAltitudeM: 120,
    massG: 890,
    summary: "Longer endurance airframe for mapping and inspection work.",
  },
  {
    id: "kite",
    name: "Kite Mini",
    class: "C1",
    enduranceMin: 24,
    maxWindMs: 8,
    maxGustMs: 10,
    maxAltitudeM: 120,
    massG: 199,
    summary: "Light indoor and calm-weather trainer.",
  },
];

export const PILOTS = [
  {
    id: "park",
    name: "Minyu Park",
    rating: "BVLOS",
    certificate: "GH-ops-014",
    summary: "Operations lead, rated for controlled airspace work.",
  },
  {
    id: "vidal",
    name: "Ana Vidal",
    rating: "VLOS",
    certificate: "GH-ops-031",
    summary: "Survey pilot, visual line of sight only.",
  },
  {
    id: "okafor",
    name: "Chidi Okafor",
    rating: "VLOS",
    certificate: "GH-ops-047",
    summary: "Training pilot, visual line of sight only.",
  },
];

export const MISSIONS = [
  { id: "survey", name: "Orthomosaic survey", summary: "Grid mapping pass over a fixed area." },
  { id: "inspection", name: "Structure inspection", summary: "Close inspection of one structure." },
  { id: "training", name: "Crew training", summary: "Practice flight for a rated pilot." },
  { id: "media", name: "Media capture", summary: "Photography or video for a client." },
];

// Local calendar helpers. The site runs in the visitor's browser, and the fictional
// operator works on Grayhaven local time, which this demo treats as Asia/Seoul (UTC+9).
const KST_OFFSET_MIN = 9 * 60;

export function parseDate(iso) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ""));
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const probe = new Date(Date.UTC(year, month - 1, day));
  if (
    probe.getUTCFullYear() !== year ||
    probe.getUTCMonth() !== month - 1 ||
    probe.getUTCDate() !== day
  ) {
    return null;
  }
  return { year, month, day };
}

export function todayISO(now = new Date()) {
  const shifted = new Date(now.getTime() + KST_OFFSET_MIN * 60 * 1000);
  const y = shifted.getUTCFullYear();
  const m = String(shifted.getUTCMonth() + 1).padStart(2, "0");
  const d = String(shifted.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function addDays(iso, days) {
  const parts = parseDate(iso);
  if (!parts) return "";
  const base = new Date(Date.UTC(parts.year, parts.month - 1, parts.day));
  base.setUTCDate(base.getUTCDate() + days);
  const y = base.getUTCFullYear();
  const m = String(base.getUTCMonth() + 1).padStart(2, "0");
  const d = String(base.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function weekdayIndex(iso) {
  const parts = parseDate(iso);
  if (!parts) return -1;
  return new Date(Date.UTC(parts.year, parts.month - 1, parts.day)).getUTCDay();
}

export function prettyDate(iso) {
  const parts = parseDate(iso);
  if (!parts) return "";
  const weekday = WEEKDAYS[weekdayIndex(iso)];
  return `${weekday}, ${MONTHS[parts.month - 1]} ${parts.day}, ${parts.year}`;
}

// FNV-1a over a short key. Used only to make the sample data stable and repeatable.
export function seedOf(text) {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash >>> 0;
}

// A deterministic pseudo-random number in [0, 1) for one key.
function unit(key) {
  let value = seedOf(key);
  value ^= value << 13;
  value >>>= 0;
  value ^= value >>> 17;
  value ^= value << 5;
  value >>>= 0;
  return value / 0x100000000;
}

const ZONE_PROFILE = {
  "GH-01": { wind: 1.7, gust: 1.25, vis: 9.5, temp: 0 },
  "GH-02": { wind: 2.4, gust: 1.3, vis: 8.2, temp: -0.6 },
  "GH-03": { wind: 1.1, gust: 1.2, vis: 12, temp: 0.6 },
  "GH-04": { wind: 1.9, gust: 1.25, vis: 7.4, temp: 0.2 },
  "GH-05": { wind: 3.1, gust: 1.35, vis: 11, temp: -0.4 },
};

/**
 * A synthetic hour-by-hour forecast for one zone and date.
 *
 * The values come from a seeded generator, not a weather service: the same zone and
 * date always give the same numbers, which keeps the demo and the tests repeatable.
 *
 * @param {string} zoneId One of the zone ids.
 * @param {string} dateISO The local date, YYYY-MM-DD.
 * @returns {{source: string, date: string, zoneId: string, hours: Array<object>}}
 */
export function forecastFor(zoneId, dateISO) {
  const profile = ZONE_PROFILE[zoneId] || ZONE_PROFILE["GH-01"];
  const month = parseDate(dateISO)?.month || 1;
  // Seasonal temperature curve for a temperate coast, coldest in January.
  const seasonal = 12 - 11 * Math.cos((2 * Math.PI * (month - 1)) / 12);
  const hours = [];
  for (let hour = 6; hour <= 20; hour += 1) {
    const key = `${zoneId}:${dateISO}:${hour}`;
    const windNoise = unit(`${key}:wind`);
    const gustNoise = unit(`${key}:gust`);
    const visNoise = unit(`${key}:vis`);
    const rainNoise = unit(`${key}:rain`);
    // Wind picks up through the afternoon and drops after 18:00.
    const diurnal = 0.65 + 0.5 * Math.sin(((hour - 9) / 12) * Math.PI);
    const wind = Math.round((profile.wind + windNoise * 4.2) * diurnal * 10) / 10;
    const gust = Math.round(wind * (profile.gust + gustNoise * 0.12) * 10) / 10;
    const visibility =
      Math.round(Math.max(1.2, profile.vis - visNoise * 3.6 - (rainNoise > 0.86 ? 3 : 0)) * 10) / 10;
    const precip = Math.round((rainNoise > 0.86 ? 0.2 + rainNoise * 1.4 : 0.0) * 100) / 100;
    const temp = Math.round((seasonal + profile.temp + 4 * Math.sin(((hour - 9) / 12) * Math.PI) +
      (unit(`${key}:temp`) - 0.5) * 2) * 10) / 10;
    hours.push({
      hour,
      windMs: wind,
      gustMs: gust,
      visibilityKm: visibility,
      precipMm: precip,
      tempC: temp,
      cloudPercent: Math.round(30 + unit(`${key}:cloud`) * 60),
    });
  }
  return { source: "synthetic-sample", date: dateISO, zoneId, hours };
}

/**
 * Approximate sunrise and sunset for the Grayhaven coast (38.2 N, 128.5 E, UTC+9).
 *
 * The solar declination and hour angle are the usual approximation, so the times are
 * within a few minutes of an almanac and good enough for a planning window. The page
 * labels them "approx." wherever they appear.
 *
 * @param {string} dateISO The local date.
 * @returns {{sunrise: string, sunset: string, daylightMin: number}}
 */
export function daylightFor(dateISO) {
  const parts = parseDate(dateISO);
  if (!parts) return { sunrise: "", sunset: "", daylightMin: 0 };
  const start = Date.UTC(parts.year, 0, 0);
  const dayOfYear = Math.floor(
    (Date.UTC(parts.year, parts.month - 1, parts.day) - start) / 86400000,
  );
  const lat = (38.2 * Math.PI) / 180;
  const declination = 23.44 * Math.sin((2 * Math.PI * (284 + dayOfYear)) / 365) * (Math.PI / 180);
  const cosHour = Math.max(-1, Math.min(1, -Math.tan(lat) * Math.tan(declination)));
  const hourAngle = Math.acos(cosHour);
  // Solar noon at 128.5 E on a 135 E standard meridian is a little after 12:00 local.
  const solarNoon = 12 + (135 - 128.5) / 15;
  const half = (hourAngle * 180) / Math.PI / 15;
  const toClock = (value) => {
    const total = Math.round(value * 60);
    const hh = String(Math.floor(total / 60)).padStart(2, "0");
    const mm = String(total % 60).padStart(2, "0");
    return `${hh}:${mm}`;
  };
  const daylightMin = Math.round((2 * half) * 60);
  return { sunrise: toClock(solarNoon - half), sunset: toClock(solarNoon + half), daylightMin };
}

export function zoneById(id) {
  return ZONES.find((zone) => zone.id === id) || null;
}

export function droneById(id) {
  return DRONES.find((drone) => drone.id === id) || null;
}

export function pilotById(id) {
  return PILOTS.find((pilot) => pilot.id === id) || null;
}

export function missionById(id) {
  return MISSIONS.find((mission) => mission.id === id) || null;
}
