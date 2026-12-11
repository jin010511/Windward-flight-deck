// The read this site shares with other agent sites through its action bridge.
// A caller's browser loads bridge/action-bridge.html in a hidden frame; this module runs
// there, so it must not touch the page: it reads the site's own data modules only, and
// returns what the public page already shows.
import { DRONES, LIMITS, MISSIONS, PILOTS, SITE, ZONES, addDays, todayISO } from "../js/data.js";

class BridgeActions {
  /** Register the shared read. */
  static registerActions(actions) {
    actions.register(BridgeActions.publicBriefAction());
  }

  /** Describe the shared read. */
  static publicBriefAction() {
    return {
      name: "get_public_brief",
      description:
        "Read this site's public brief: the zones with their ceilings and requirements, the fleet, crew and mission type ids, the operator's limits, today's date and the sample forecast window. It returns no visitor's plan or clearance.",
      effect: "read",
      availability: "bridge",
      // Everything here is already on the public page, so every agent site may read it.
      callerOrigins: ["*"],
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: BridgeActions.publicBrief,
    };
  }

  /** The public brief, with fresh values from the clock. */
  static publicBrief() {
    const today = todayISO(new Date());
    return {
      site: {
        name: SITE.name,
        operator: SITE.operator,
        region: SITE.region,
        datasetNote: SITE.datasetNote,
      },
      today,
      forecastWindow: { from: today, to: addDays(today, LIMITS.maxLeadDays) },
      limits: { ...LIMITS },
      zones: ZONES.map((zone) => ({
        id: zone.id,
        name: zone.name,
        airspace: zone.airspace,
        ceilingM: zone.ceilingM,
        rating: zone.rating,
        noticeHours: zone.noticeHours,
        closedMonths: zone.closedMonths || [],
        crowd: zone.crowd || null,
        summary: zone.summary,
      })),
      drones: DRONES.map((drone) => ({ ...drone })),
      pilots: PILOTS.map((pilot) => ({
        id: pilot.id,
        name: pilot.name,
        rating: pilot.rating,
        summary: pilot.summary,
      })),
      missions: MISSIONS.map((mission) => ({ ...mission })),
      page: new URL("../", import.meta.url).href,
    };
  }
}

export const registerActions = BridgeActions.registerActions;
