// The site's flight rules. These are the only place a go / caution / no-go decision is
// made: the page's own buttons, the assistant's read action and the clearance request
// all call evaluatePlan(), so the site and the agent can never disagree.
import {
  LIMITS,
  daylightFor,
  droneById,
  forecastFor,
  missionById,
  parseDate,
  pilotById,
  prettyDate,
  todayISO,
  weekdayIndex,
  zoneById,
  addDays,
} from "./data.js";

/** Minutes since midnight for "HH:MM", or null when the text is not a time. */
export function clockToMinutes(value) {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(String(value || ""));
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

export function minutesToClock(minutes) {
  const total = ((Math.round(minutes) % 1440) + 1440) % 1440;
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

function check(id, label, status, detail) {
  return { id, label, status, detail };
}

/**
 * Evaluate one flight plan against the site's rules and the sample forecast.
 *
 * The function is pure: it reads no page state and changes nothing. Refusals of input
 * come back as {ok: false, reason, field}, so the page's form and the agent's tools can
 * show the same message.
 *
 * @param {object} plan The plan: zoneId, droneId, pilotId, date, start, durationMin,
 *     mission, altitudeM.
 * @param {{now?: Date}} options The clock, for tests; defaults to the real clock.
 * @returns {object} The evaluation, or a refusal.
 */
export function evaluatePlan(plan, options = {}) {
  const now = options.now instanceof Date ? options.now : new Date();
  const source = plan && typeof plan === "object" ? plan : {};
  const zone = zoneById(source.zoneId);
  if (!zone) {
    return { ok: false, reason: "Choose a zone from the list.", field: "zoneId" };
  }
  const drone = droneById(source.droneId);
  if (!drone) {
    return { ok: false, reason: "Choose an aircraft from the fleet.", field: "droneId" };
  }
  const pilot = pilotById(source.pilotId);
  if (!pilot) {
    return { ok: false, reason: "Choose a pilot on the crew list.", field: "pilotId" };
  }
  const mission = missionById(source.mission);
  if (!mission) {
    return { ok: false, reason: "Choose a mission type.", field: "mission" };
  }
  if (!parseDate(source.date)) {
    return { ok: false, reason: "Give the date as YYYY-MM-DD.", field: "date" };
  }
  const startMinutes = clockToMinutes(source.start);
  if (startMinutes === null) {
    return { ok: false, reason: "Give the start time as HH:MM, in 24 hours.", field: "start" };
  }
  const duration = Number(source.durationMin);
  if (!Number.isInteger(duration) || duration < LIMITS.minDurationMin || duration > LIMITS.maxDurationMin) {
    return {
      ok: false,
      reason: `Flight time must be a whole number of minutes from ${LIMITS.minDurationMin} to ${LIMITS.maxDurationMin}.`,
      field: "durationMin",
    };
  }
  const altitude = Number(source.altitudeM);
  if (!Number.isInteger(altitude) || altitude < LIMITS.minAltitudeM || altitude > LIMITS.maxAltitudeM) {
    return {
      ok: false,
      reason: `Planned altitude must be a whole number of metres from ${LIMITS.minAltitudeM} to ${LIMITS.maxAltitudeM}.`,
      field: "altitudeM",
    };
  }

  const today = todayISO(now);
  const lastForecastDay = addDays(today, LIMITS.maxLeadDays);
  const checks = [];
  const cautions = [];
  const blockers = [];

  const add = (id, label, status, detail) => {
    checks.push(check(id, label, status, detail));
    if (status === "fail") blockers.push({ id, label, detail });
    if (status === "warn") cautions.push({ id, label, detail });
  };

  // Forecast window: the sample forecast covers today and the next six days.
  if (source.date < today) {
    add("window", "Forecast window", "fail", `The date is in the past. Today is ${prettyDate(today)}.`);
  } else if (source.date > lastForecastDay) {
    add(
      "window",
      "Forecast window",
      "fail",
      `No forecast that far ahead. The sample covers to ${prettyDate(lastForecastDay)}.`,
    );
  } else {
    add("window", "Forecast window", "pass", `Within the sample forecast, to ${prettyDate(lastForecastDay)}.`);
  }

  const endMinutes = startMinutes + duration;
  const flightStart = new Date(`${source.date}T${minutesToClock(startMinutes)}:00+09:00`);
  const hoursAhead = (flightStart.getTime() - now.getTime()) / 3600000;
  if (Number.isFinite(hoursAhead) && hoursAhead < 0 && source.date >= today) {
    add("lead", "Start time", "fail", "That start time has already passed today.");
  }

  // Seasonal wildlife closure.
  const month = parseDate(source.date)?.month;
  if (zone.closedMonths && zone.closedMonths.includes(month)) {
    add(
      "season",
      "Seasonal closure",
      "fail",
      `${zone.name} is closed 1 April to 30 June for the seabird colony; ${prettyDate(source.date)} falls inside it.`,
    );
  } else if (zone.closedMonths) {
    add("season", "Seasonal closure", "pass", "Outside the 1 April to 30 June closure.");
  }

  // Tower notice before the flight.
  if (zone.noticeHours > 0) {
    if (source.date === today || (Number.isFinite(hoursAhead) && hoursAhead < zone.noticeHours)) {
      add(
        "notice",
        "Tower notice",
        "fail",
        `${zone.name} needs a tower notice ${zone.noticeHours} h before departure. File for a later day or another zone.`,
      );
    } else {
      add(
        "notice",
        "Tower notice",
        "pass",
        `${zone.noticeHours} h notice is met; the request is filed with the tower when clearance is issued.`,
      );
    }
  }

  // Pilot rating the zone requires.
  const rank = { VLOS: 1, BVLOS: 2 };
  if ((rank[pilot.rating] || 0) < (rank[zone.rating] || 0)) {
    add(
      "rating",
      "Pilot rating",
      "fail",
      `${zone.name} needs a ${zone.rating} rating; ${pilot.name} holds ${pilot.rating}.`,
    );
  } else {
    add("rating", "Pilot rating", "pass", `${pilot.name} holds ${pilot.rating}, which covers this zone.`);
  }

  // The whole flight inside daylight.
  const daylight = daylightFor(source.date);
  const sunrise = clockToMinutes(daylight.sunrise);
  const sunset = clockToMinutes(daylight.sunset);
  if (startMinutes < sunrise || endMinutes > sunset) {
    add(
      "daylight",
      "Daylight",
      "fail",
      `The flight runs ${minutesToClock(startMinutes)}–${minutesToClock(endMinutes)}; daylight is ${daylight.sunrise}–${daylight.sunset} (approx.).`,
    );
  } else {
    add("daylight", "Daylight", "pass", `Inside daylight, ${daylight.sunrise}–${daylight.sunset} (approx.).`);
  }

  // Forecast over the hours the flight covers.
  const forecast = forecastFor(zone.id, source.date);
  const covered = forecast.hours.filter((hour) => {
    const hourStart = hour.hour * 60;
    return hourStart < endMinutes && hourStart + 60 > startMinutes;
  });
  const weather = covered.length
    ? {
        windMs: Math.max(...covered.map((hour) => hour.windMs)),
        gustMs: Math.max(...covered.map((hour) => hour.gustMs)),
        visibilityKm: Math.min(...covered.map((hour) => hour.visibilityKm)),
        precipMm: Math.max(...covered.map((hour) => hour.precipMm)),
        tempC: Math.round(
          (covered.reduce((sum, hour) => sum + hour.tempC, 0) / covered.length) * 10,
        ) / 10,
      }
    : { windMs: 0, gustMs: 0, visibilityKm: 0, precipMm: 0, tempC: 0 };

  if (weather.windMs > drone.maxWindMs) {
    add(
      "wind",
      "Wind",
      "fail",
      `Forecast wind ${weather.windMs} m/s is above the ${drone.name} limit of ${drone.maxWindMs} m/s.`,
    );
  } else if (weather.windMs >= drone.maxWindMs * LIMITS.cautionWindFraction) {
    add(
      "wind",
      "Wind",
      "warn",
      `Forecast wind ${weather.windMs} m/s is close to the ${drone.name} limit of ${drone.maxWindMs} m/s.`,
    );
  } else {
    add("wind", "Wind", "pass", `Forecast wind ${weather.windMs} m/s, within the ${drone.maxWindMs} m/s limit.`);
  }

  if (weather.gustMs > drone.maxGustMs) {
    add(
      "gust",
      "Gusts",
      "fail",
      `Forecast gusts ${weather.gustMs} m/s exceed the ${drone.name} limit of ${drone.maxGustMs} m/s.`,
    );
  } else {
    add("gust", "Gusts", "pass", `Forecast gusts ${weather.gustMs} m/s, within the ${drone.maxGustMs} m/s limit.`);
  }

  if (weather.visibilityKm < LIMITS.minVisibilityKm) {
    add(
      "visibility",
      "Visibility",
      "fail",
      `Forecast visibility ${weather.visibilityKm} km is below the ${LIMITS.minVisibilityKm} km minimum.`,
    );
  } else if (weather.visibilityKm < LIMITS.cautionVisibilityKm) {
    add(
      "visibility",
      "Visibility",
      "warn",
      `Forecast visibility ${weather.visibilityKm} km is workable but below ${LIMITS.cautionVisibilityKm} km.`,
    );
  } else {
    add("visibility", "Visibility", "pass", `Forecast visibility ${weather.visibilityKm} km.`);
  }

  if (weather.precipMm > LIMITS.maxPrecipMmPerHour) {
    add(
      "precip",
      "Precipitation",
      "fail",
      `Forecast ${weather.precipMm} mm/h of rain is above the ${LIMITS.maxPrecipMmPerHour} mm/h limit.`,
    );
  } else {
    add("precip", "Precipitation", "pass", `Forecast ${weather.precipMm} mm/h, within the limit.`);
  }

  if (weather.tempC < LIMITS.minTempC || weather.tempC > LIMITS.maxTempC) {
    add(
      "temp",
      "Temperature",
      "fail",
      `Forecast ${weather.tempC} °C is outside the ${LIMITS.minTempC} to ${LIMITS.maxTempC} °C battery range.`,
    );
  } else if (weather.tempC < LIMITS.minTempC + 3 || weather.tempC > LIMITS.maxTempC - 5) {
    add("temp", "Temperature", "warn", `Forecast ${weather.tempC} °C is near the battery range limit.`);
  } else {
    add("temp", "Temperature", "pass", `Forecast ${weather.tempC} °C.`);
  }

  // Endurance with the reserve kept back.
  const usableMin = Math.floor(drone.enduranceMin * (1 - LIMITS.reserveFraction));
  const batteryPercent = Math.round((duration / drone.enduranceMin) * 100);
  if (duration > usableMin) {
    add(
      "endurance",
      "Endurance",
      "fail",
      `${duration} min exceeds the ${usableMin} min usable flight time of the ${drone.name} with a 20% reserve.`,
    );
  } else if (batteryPercent >= LIMITS.cautionBatteryPercent) {
    add(
      "endurance",
      "Endurance",
      "warn",
      `${duration} min uses about ${batteryPercent}% of the ${drone.name} battery; keep the reserve in view.`,
    );
  } else {
    add(
      "endurance",
      "Endurance",
      "pass",
      `${duration} min of the ${usableMin} min usable flight time; about ${batteryPercent}% of the battery.`,
    );
  }

  // Ceiling: the lower of the zone and the aircraft.
  const ceiling = Math.min(zone.ceilingM, drone.maxAltitudeM);
  if (altitude > ceiling) {
    add(
      "ceiling",
      "Altitude",
      "fail",
      `${altitude} m is above the ${ceiling} m ceiling for ${zone.name} with this aircraft.`,
    );
  } else {
    add("ceiling", "Altitude", "pass", `${altitude} m planned, ceiling ${ceiling} m.`);
  }

  // Weekend market window in the populated area.
  if (zone.crowd) {
    const weekday = weekdayIndex(source.date);
    const from = clockToMinutes(zone.crowd.from);
    const to = clockToMinutes(zone.crowd.to);
    if (zone.crowd.weekdays.includes(weekday) && startMinutes < to && endMinutes > from) {
      add(
        "crowd",
        "Crowd window",
        "fail",
        `${zone.name} has no take-off ${zone.crowd.from}–${zone.crowd.to} at weekends while the market runs.`,
      );
    } else {
      add("crowd", "Crowd window", "pass", "Outside the weekend market window.");
    }
  }

  const verdict = blockers.length ? "no_go" : cautions.length ? "caution" : "go";
  const score = Math.max(0, Math.min(100, 100 - blockers.length * 25 - cautions.length * 8));

  return {
    ok: true,
    plan: {
      zoneId: zone.id,
      droneId: drone.id,
      pilotId: pilot.id,
      mission: mission.id,
      date: source.date,
      start: minutesToClock(startMinutes),
      durationMin: duration,
      altitudeM: altitude,
    },
    zone: { id: zone.id, name: zone.name, ceilingM: zone.ceilingM, noticeHours: zone.noticeHours },
    drone: { id: drone.id, name: drone.name, enduranceMin: drone.enduranceMin },
    pilot: { id: pilot.id, name: pilot.name, rating: pilot.rating },
    mission: { id: mission.id, name: mission.name },
    verdict,
    score,
    checks,
    cautions,
    blockers,
    weather,
    daylight,
    flight: {
      start: minutesToClock(startMinutes),
      end: minutesToClock(endMinutes),
      durationMin: duration,
    },
    limits: { ceilingM: ceiling, usableMin, batteryPercent },
    dateLabel: prettyDate(source.date),
    today,
    forecastSource: forecast.source,
  };
}

