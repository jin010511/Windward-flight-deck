// Registers the site's operations with the agent runtime. agent-manifest.json loads
// this module, and only the names in "actions.agentTools" become model tools, called
// website_<name>. Each action wraps the page object in js/app.js, so the assistant and
// the page's own buttons follow one set of rules.
import { App } from "./js/app.js";
import { DRONES, MISSIONS, PILOTS, ZONES } from "./js/data.js";

// The page is started by js/boot.js. Start it here too if the runtime loads actions first.
const page = () => App.page || App.start();

const ZONE_IDS = ZONES.map((zone) => zone.id);
const DRONE_IDS = DRONES.map((drone) => drone.id);
const PILOT_IDS = PILOTS.map((pilot) => pilot.id);
const MISSION_IDS = MISSIONS.map((mission) => mission.id);

/** The plan fields every evaluation, fill and clearance call takes. */
const PLAN_PROPERTIES = {
  zoneId: {
    type: "string",
    enum: ZONE_IDS,
    description: "Zone id from website_get_flight_deck_state.",
  },
  droneId: {
    type: "string",
    enum: DRONE_IDS,
    description: "Aircraft id from the fleet list.",
  },
  pilotId: {
    type: "string",
    enum: PILOT_IDS,
    description: "Pilot id from the crew list.",
  },
  mission: {
    type: "string",
    enum: MISSION_IDS,
    description: "Mission type id.",
  },
  date: {
    type: "string",
    description: "Local date, YYYY-MM-DD, inside the forecast window.",
  },
  start: {
    type: "string",
    description: "Local start time, HH:MM in 24 hours.",
  },
  durationMin: {
    type: "integer",
    minimum: 5,
    maximum: 120,
    description: "Flight time in minutes.",
  },
  altitudeM: {
    type: "integer",
    minimum: 5,
    maximum: 120,
    description: "Planned altitude in metres above ground.",
  },
};

const PLAN_REQUIRED = Object.keys(PLAN_PROPERTIES);

/**
 * The site's operations as runtime actions.
 *
 * A refusal is returned as {ok: false, reason, field}, never thrown, so the page and the
 * agent show the same message. A throw would be reported as an unknown outcome.
 */
class SiteActions {
  /** Register the four actions. */
  static registerActions(actions) {
    actions.register(SiteActions.readStateAction());
    actions.register(SiteActions.evaluateAction());
    actions.register(SiteActions.fillPlanAction());
    actions.register(SiteActions.clearanceAction());
  }

  /** A read: everything the assistant needs to answer about this page. */
  static readStateAction() {
    return {
      name: "get_flight_deck_state",
      description:
        "Read this page's real data: today's date, the forecast window, zones and their ceilings and requirements, the fleet, crew, missions, the site's limits, the current planner plan and its last check, clearances filed in this tab, and the airspace office's page link. Call it before answering about zones, aircraft, crew, weather or clearances, and again in each turn that needs it: the visitor can change the page too.",
      effect: "read",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: SiteActions.readState,
    };
  }

  static readState() {
    return page().getState();
  }

  /** A read with arguments: the site's verdict for one plan, changing nothing. */
  static evaluateAction() {
    return {
      name: "evaluate_flight",
      description:
        "Check one plan against the site's rules and sample forecast without changing the page. Returns the verdict (go, caution or no_go), a score, every check with pass, warn or fail and its reason, and the weather over the flight window. Use it for any can-I-fly question; read the state first in the same turn for today's date and the forecast window. Refuses input with ok false and a reason.",
      effect: "read",
      inputSchema: {
        type: "object",
        properties: { ...PLAN_PROPERTIES },
        required: [...PLAN_REQUIRED],
        additionalProperties: false,
      },
      execute: SiteActions.evaluate,
    };
  }

  static evaluate(args) {
    return page().evaluate(args);
  }

  /** A write: put a plan in the planner and show its check. */
  static fillPlanAction() {
    return {
      name: "fill_flight_plan",
      description:
        "Put a plan in the visible planner and show its check. Call it only when the visitor asks to fill or change the planner. Returns the plan, verdict and new version, or ok false with the site's reason. Files nothing.",
      effect: "write",
      inputSchema: {
        type: "object",
        properties: { ...PLAN_PROPERTIES },
        required: [...PLAN_REQUIRED],
        additionalProperties: false,
      },
      execute: SiteActions.fillPlan,
    };
  }

  static fillPlan(args) {
    return page().fillPlan(args);
  }

  /** An irreversible action: file a clearance, after the page's own check and a dialog. */
  static clearanceAction() {
    return {
      name: "request_clearance",
      description:
        "File a clearance for a checked plan. First agree the plan with the visitor and get the pilot's crew id. Call website_get_flight_deck_state in this same turn for expectedVersion: a result from an earlier turn is not kept. Set acknowledgeCautions true only after the visitor agrees to each caution the check returns. The browser asks the visitor to confirm before this runs. It refuses a no_go plan, a stale version and unacknowledged cautions. Returns the clearance code, or ok false with the reason.",
      effect: "irreversible",
      inputSchema: {
        type: "object",
        properties: {
          ...PLAN_PROPERTIES,
          expectedVersion: {
            type: "integer",
            minimum: 0,
            description: "The latest version from website_get_flight_deck_state in this turn.",
          },
          acknowledgeCautions: {
            type: "boolean",
            description: "True only when the visitor agrees to every caution item.",
          },
          note: {
            type: "string",
            maxLength: 140,
            description: "Optional short note the visitor wants on the clearance.",
          },
        },
        required: [...PLAN_REQUIRED, "expectedVersion"],
        additionalProperties: false,
      },
      execute: SiteActions.requestClearance,
    };
  }

  static requestClearance(args) {
    return page().requestClearance(args);
  }
}

export const registerActions = SiteActions.registerActions;
