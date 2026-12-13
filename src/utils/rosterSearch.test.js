import { describe, expect, it } from "vitest";
import { attendanceChanges, attendanceTarget } from "./attendance";
import { filterRoster } from "./rosterSearch";
import { matchSpeakers, unspokenOptions } from "./speakersQueue";

const roster = [
  { id: "us", country: "United States", countryCode: "USA", present: true, voting: true },
  { id: "br", country: "Brazil", countryCode: "BRA", delegate: "Jos\u00e9", school: "East High", present: true },
  { id: "nl", country: "Netherlands", countryCode: "NLD", present: false },
];

describe("roll call tools", () => {
  it.each([[" Holland ", "nl"], ["bra", "br"], ["jose", "br"], ["east high", "br"], ["USA", "us"]])(
    "finds a delegation by %s", (query, id) => {
      expect(filterRoster(roster, query, "all").map((d) => d.id)).toEqual([id]);
    }
  );

  it("combines search with mutually exclusive statuses", () => {
    expect(filterRoster(roster, "", "present")).toEqual([roster[1]]);
    expect(filterRoster(roster, "Brazil", "absent")).toEqual([]);
    expect(filterRoster(roster, "USA", "voting")).toEqual([roster[0]]);
  });

  it("only counts actual observer changes", () => {
    const observer = { ...roster[1], observer: true };
    expect(attendanceChanges([observer], "voting")).toEqual([]);
    expect(attendanceTarget(observer, "voting")).toBe("present");
    expect(attendanceTarget(observer, "absent")).toBe("absent");
  });
});

describe("speaker selection", () => {
  const options = [
    { id: "a", name: "Australia", code: "AUS", present: true },
    { id: "b", name: "United States", code: "USA", alias: ["US"], present: true },
    { id: "c", name: "Austria", code: "AUT", hasSpoken: true, present: true },
    { id: "d", name: "Brazil", code: "BRA", present: false },
  ];

  it("prefers exact aliases and supports codes", () => {
    expect(matchSpeakers(options, " us ")[0].id).toBe("b");
    expect(matchSpeakers(options, "aut")).toEqual([options[2]]);
  });
  it("excludes queued, absent and previously recognized speakers", () => {
    expect(unspokenOptions(options, [{ id: "b" }])).toEqual([options[0]]);
  });
  it("uses the full roster before roll call", () => {
    const all = options.map((s) => ({ ...s, present: false }));
    expect(unspokenOptions(all, []).map((s) => s.id)).toEqual(["a", "d", "b"]);
  });
});
