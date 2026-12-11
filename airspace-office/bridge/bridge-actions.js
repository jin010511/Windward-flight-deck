// The read the airspace office shares with other agent sites. A calling site's browser
// loads bridge/action-bridge.html in a hidden frame and runs this module there, so it
// uses the office's data only and reads nothing from the page.
import { statusFor } from "../js/notices.js";
import { ZONES } from "../js/notices.js";

const ZONE_IDS = ZONES.map((zone) => zone.id);

class BridgeActions {
  static registerActions(actions) {
    actions.register(BridgeActions.statusAction());
  }

  static statusAction() {
    return {
      name: "get_airspace_status",
      description:
        "Check one zone and time window against the office's published sample notices. Returns status open, restricted or closed, the notices that apply with their ids and hours, and a summary.",
      effect: "read",
      availability: "bridge",
      // The same roster is on the public page, so every agent site may read it.
      callerOrigins: ["*"],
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
      execute: BridgeActions.status,
    };
  }

  static status(args) {
    return statusFor(args);
  }
}

export const registerActions = BridgeActions.registerActions;
