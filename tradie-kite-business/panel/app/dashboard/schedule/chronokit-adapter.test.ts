import { describe, expect, it } from "vitest";
import type { ScheduleResponse } from "@tradiemate/contracts/panel";
import { schedulePeople } from "../../../lib/adapters/wave23";
import {
  buildChronoAssignees,
  buildChronoEvents,
  resolveDropAssignment,
  utcIsoToBusinessWallDate,
  wallDateToYmd,
  ymdToWallDate,
} from "./chronokit-adapter";

const uuid = (n: string) =>
  `${n.repeat(8)}-${n.repeat(4)}-4${n.repeat(3)}-8${n.repeat(3)}-${n.repeat(12)}`;

const sampleSchedule: ScheduleResponse = {
  from: "2026-12-03",
  to: "2026-12-09",
  days: [
    {
      day: "2026-12-03",
      people: [
        {
          profileId: uuid("2"),
          name: "Dave",
          jobs: [
            {
              jobId: uuid("7"),
              title: "Hot water",
              suburb: "Paddington",
              status: "CONFIRMED",
              scheduledAt: "2026-12-03T07:30:00Z",
              customerName: "Sarah K.",
              customerPhone: "0431 220 118",
              notes: "Dog in yard",
            },
          ],
        },
      ],
    },
    {
      day: "2026-12-04",
      people: [],
    },
  ],
  unassigned: [
    {
      jobId: uuid("8"),
      title: "Outdoor tap",
      suburb: "Red Hill",
      scheduledAt: null,
      status: "PENDING",
      customerName: "Jen W.",
      customerPhone: null,
      notes: null,
    },
  ],
  people: [
    {
      profileId: uuid("2"),
      name: "Dave",
      role: "owner",
      licenceStatus: "ok",
      licenceExpiresAt: "2027-06-30T00:00:00Z",
    },
    {
      profileId: uuid("3"),
      name: "Sam",
      role: "tradie",
      licenceStatus: "blocked",
      licenceExpiresAt: "2026-11-01T00:00:00Z",
    },
  ],
};

describe("chronokit-adapter", () => {
  it("projects UTC timestamps into business wall-clock dates across Australian timezones", () => {
    // 2026-12-03T07:30:00Z is 18:30 in Sydney (AEDT UTC+11) and 17:30 in Brisbane (AEST UTC+10)
    const sydney = utcIsoToBusinessWallDate("2026-12-03T07:30:00Z", "Australia/Sydney");
    expect(sydney.ymd).toBe("2026-12-03");
    expect(sydney.hours).toBe(18);
    expect(sydney.minutes).toBe(30);
    expect(sydney.date.getHours()).toBe(18);
    expect(sydney.date.getMinutes()).toBe(30);

    const brisbane = utcIsoToBusinessWallDate("2026-12-03T07:30:00Z", "Australia/Brisbane");
    expect(brisbane.ymd).toBe("2026-12-03");
    expect(brisbane.hours).toBe(17);
    expect(brisbane.minutes).toBe(30);

    // Crossing UTC midnight: 2027-04-03T13:30:00Z is Sun 4 Apr 00:30 in Sydney, Sat 3 Apr 23:30 in Brisbane
    const sydneyDst = utcIsoToBusinessWallDate("2027-04-03T13:30:00Z", "Australia/Sydney");
    expect(sydneyDst.ymd).toBe("2027-04-04");
    expect(sydneyDst.hours).toBe(0);
    expect(sydneyDst.minutes).toBe(30);

    const brisbaneSameInstant = utcIsoToBusinessWallDate("2027-04-03T13:30:00Z", "Australia/Brisbane");
    expect(brisbaneSameInstant.ymd).toBe("2027-04-03");
    expect(brisbaneSameInstant.hours).toBe(23);
    expect(brisbaneSameInstant.minutes).toBe(30);
  });

  it("maps blocked crew members to unavailable assignees with a full-day blocked slot", () => {
    const people = schedulePeople(sampleSchedule);
    const assignees = buildChronoAssignees(people, "2026-12-03");

    expect(assignees).toHaveLength(2);
    expect(assignees[0]).toMatchObject({
      id: uuid("2"),
      name: "Dave",
      available: true,
      blockedSlots: [],
    });
    expect(assignees[1]).toMatchObject({
      id: uuid("3"),
      name: "Sam",
      available: false,
    });
    expect(assignees[1]!.blockedSlots).toHaveLength(1);
    expect(assignees[1]!.blockedSlots![0]!.reason).toBe("Licence expired");
    expect(wallDateToYmd(assignees[1]!.blockedSlots![0]!.start)).toBe("2026-12-03");
  });

  it("builds ChronoKit events only for assigned scheduled jobs and preserves elementId + selected state", () => {
    const people = schedulePeople(sampleSchedule);
    const events = buildChronoEvents(
      sampleSchedule,
      people,
      ["2026-12-03", "2026-12-04"],
      "Australia/Sydney",
      uuid("7"),
    );

    expect(events).toHaveLength(1);
    expect(events[0]!.id).toBe(uuid("7"));
    expect(events[0]!.elementId).toBe(`job-${uuid("7")}`);
    expect(events[0]!.selected).toBe(true);
    expect(events[0]!.start.getHours()).toBe(18);
    expect(events[0]!.start.getMinutes()).toBe(30);
    expect(events[0]!.end.getHours()).toBe(19);
    expect(events[0]!.end.getMinutes()).toBe(30);
    expect(events[0]!.ariaLabel).toContain("18:30");
    expect(events[0]!.ariaLabel).toContain("Dave");
    expect(events[0]!.ariaLabel).toContain("Hot water");
  });

  it("resolves drop reassignments and blocks drops onto licence-blocked crew or out-of-window days", () => {
    const people = schedulePeople(sampleSchedule);
    const [event] = buildChronoEvents(
      sampleSchedule,
      people,
      ["2026-12-03", "2026-12-04"],
      "Australia/Sydney",
      null,
    );

    const allowed = resolveDropAssignment(
      {
        event: event!,
        newStart: ymdToWallDate("2026-12-04", 10, 0),
        newEnd: ymdToWallDate("2026-12-04", 11, 0),
        newAssigneeIds: [uuid("2")],
      },
      people,
      ["2026-12-03", "2026-12-04"],
    );
    expect(allowed).toEqual({
      ok: true,
      jobId: uuid("7"),
      personId: uuid("2"),
      day: "2026-12-04",
    });

    const blocked = resolveDropAssignment(
      {
        event: event!,
        newStart: ymdToWallDate("2026-12-03", 10, 0),
        newEnd: ymdToWallDate("2026-12-03", 11, 0),
        newAssigneeIds: [uuid("3")],
      },
      people,
      ["2026-12-03", "2026-12-04"],
    );
    expect(blocked.ok).toBe(false);
    if (!blocked.ok) {
      expect(blocked.reason).toBe("blocked");
      expect(blocked.message).toContain("Sam");
      expect(blocked.message).toContain("Licence expired");
    }

    const outOfRange = resolveDropAssignment(
      {
        event: event!,
        newStart: ymdToWallDate("2026-12-12", 10, 0),
        newEnd: ymdToWallDate("2026-12-12", 11, 0),
      },
      people,
      ["2026-12-03", "2026-12-04"],
    );
    expect(outOfRange.ok).toBe(false);
    if (!outOfRange.ok) expect(outOfRange.reason).toBe("out-of-range");
  });
});
