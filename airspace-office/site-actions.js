// Registers the office's reads with the runtime. The page's own check button uses the
// same statusFor() function, so a calling site and this page always agree.
import { App } from "./js/office.js";
import { ZONES } from "./js/notices.js";

// The page is started by js/boot.js. Start it here too if the runtime loads actions first.
const page = () => App.page || App.start();

const ZONE_IDS = ZONES.map((zone) => zone.id);

class SiteActions {
  static registerActions(actions) {
    actions.register(SiteActions.stateAction());
    actions.register(SiteActions.statusAction());
  }

  static stateAction() {
    return {
      name: "get_airspace_office_state",
      description:
        "Read the office's public data: today's date, the zones, the standing notice rules and the last window checked on this page. Call it before answering about zones or notice rules.",
      effect: "read",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: SiteActions.state,
    };
  }

  static state() {
    return page().getState();
  }

  static statusAction() {
    return {
      name: "get_airspace_status",
      description:
        "Check one zone and time window against the office's sample notices. Returns status open, restricted or closed, the notices that apply with their ids and hours, and a one-line summary. Changes nothing. Give the date as YYYY-MM-DD and the start as HH:MM.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["zoneId", "date", "start", "durationMin"],
        properties: {
          zoneId: { type: "string", enum: ZONE_IDS, description: "Zone id, GH-01 to GH-05." },
          date: { type: "string", description: "Local date, YYYY-MM-DD." },
          start: { type: "string", description: "Local start time, HH:MM in 24 hours." },
          durationMin: {
            type: "integer",
            minimum: 5,
            maximum: 240,
            description: "Window length in minutes.",
          },
        },
      },
      execute: SiteActions.status,
    };
  }

  static status(args) {
    return page().status(args);
  }
}

export const registerActions = SiteActions.registerActions;
