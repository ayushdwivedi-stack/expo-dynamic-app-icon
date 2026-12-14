import {
  defaultState,
  toIconChangeEvent,
  toIconState,
  toThemeIcons,
} from "../shared";

describe("toThemeIcons", () => {
  it("returns the pair when light and dark are strings", () => {
    expect(toThemeIcons({ light: "Light", dark: "Dark" })).toEqual({
      light: "Light",
      dark: "Dark",
    });
  });

  it("keeps only light and dark", () => {
    expect(toThemeIcons({ light: "A", dark: "B", extra: 1 })).toEqual({
      light: "A",
      dark: "B",
    });
  });

  it("keeps empty strings, they are still strings", () => {
    expect(toThemeIcons({ light: "", dark: "" })).toEqual({
      light: "",
      dark: "",
    });
  });

  it.each([null, undefined, 0, 1, "", "dark", true, false])(
    "returns null for the non-object %p",
    (value) => {
      expect(toThemeIcons(value)).toBeNull();
    },
  );

  it.each([
    ["missing light", { dark: "Dark" }],
    ["missing dark", { light: "Light" }],
    ["empty object", {}],
    ["numeric light", { light: 1, dark: "Dark" }],
    ["numeric dark", { light: "Light", dark: 2 }],
    ["null light", { light: null, dark: "Dark" }],
    ["null dark", { light: "Light", dark: null }],
    ["boolean values", { light: true, dark: false }],
    ["object values", { light: {}, dark: [] }],
  ])("returns null for %s", (_label, value) => {
    expect(toThemeIcons(value)).toBeNull();
  });
});

describe("defaultState", () => {
  it("describes the primary icon with nothing pending", () => {
    expect(defaultState()).toEqual({
      current: "DEFAULT",
      pending: null,
      pendingApply: null,
      selected: "DEFAULT",
      followingTheme: null,
    });
  });

  it("returns a fresh object each call", () => {
    const first = defaultState();
    const second = defaultState();
    expect(first).not.toBe(second);
    first.current = "Changed";
    first.pending = "Other";
    expect(second.current).toBe("DEFAULT");
    expect(defaultState().current).toBe("DEFAULT");
    expect(defaultState().pending).toBeNull();
  });
});

describe("toIconState", () => {
  it.each([null, undefined, {}])("fills defaults for %p", (raw) => {
    expect(toIconState(raw)).toEqual({
      current: "DEFAULT",
      pending: null,
      pendingApply: null,
      selected: "DEFAULT",
      followingTheme: null,
    });
  });

  it("treats empty strings like missing fields", () => {
    expect(
      toIconState({
        current: "",
        pending: "",
        selected: "",
        pendingApply: "now",
      }),
    ).toEqual({
      current: "DEFAULT",
      pending: null,
      pendingApply: null,
      selected: "DEFAULT",
      followingTheme: null,
    });
  });

  it("treats null fields like missing fields", () => {
    expect(
      toIconState({ current: null, pending: null, selected: null }),
    ).toMatchObject({ current: "DEFAULT", pending: null, selected: "DEFAULT" });
  });

  it("keeps the current icon and falls back selected to it", () => {
    expect(toIconState({ current: "Blue" })).toMatchObject({
      current: "Blue",
      pending: null,
      pendingApply: null,
      selected: "Blue",
    });
  });

  it("falls back selected to pending, then to current", () => {
    expect(toIconState({ current: "Blue", pending: "Red" }).selected).toBe(
      "Red",
    );
    expect(
      toIconState({ current: "Blue", pending: "Red", selected: "Green" })
        .selected,
    ).toBe("Green");
    expect(toIconState({ current: "Blue", pending: "" }).selected).toBe("Blue");
  });

  it("defaults pendingApply to background when something is pending", () => {
    expect(toIconState({ current: "Blue", pending: "Red" })).toMatchObject({
      pending: "Red",
      pendingApply: "background",
    });
    expect(
      toIconState({ current: "Blue", pending: "Red", pendingApply: null })
        .pendingApply,
    ).toBe("background");
  });

  it("keeps the native pendingApply when something is pending", () => {
    for (const mode of ["background", "nextLaunch", "now"] as const) {
      expect(
        toIconState({ pending: "Red", pendingApply: mode }).pendingApply,
      ).toBe(mode);
    }
  });

  it("makes pendingApply null when nothing is pending", () => {
    expect(
      toIconState({ current: "Blue", pendingApply: "nextLaunch" }).pendingApply,
    ).toBeNull();
    expect(
      toIconState({ current: "Blue", pending: null, pendingApply: "now" })
        .pendingApply,
    ).toBeNull();
  });

  it("cleans up followingTheme", () => {
    expect(
      toIconState({ followingTheme: { light: "L", dark: "D" } }).followingTheme,
    ).toEqual({ light: "L", dark: "D" });
    expect(
      toIconState({ followingTheme: { light: "L" } }).followingTheme,
    ).toBeNull();
    expect(toIconState({ followingTheme: "dark" }).followingTheme).toBeNull();
    expect(toIconState({ followingTheme: null }).followingTheme).toBeNull();
  });

  it("does not copy unknown native fields", () => {
    const raw = { current: "Blue", type: "pending" };
    expect(toIconState(raw)).not.toHaveProperty("type");
  });
});

describe("toIconChangeEvent", () => {
  it('has type "pending" only for "pending"', () => {
    expect(toIconChangeEvent({ type: "pending", pending: "Red" }).type).toBe(
      "pending",
    );
  });

  it('has type "applied" for "applied" and for anything else', () => {
    expect(toIconChangeEvent({ type: "applied" }).type).toBe("applied");
    expect(toIconChangeEvent({ type: "Pending" }).type).toBe("applied");
    expect(toIconChangeEvent({ type: "" }).type).toBe("applied");
    expect(toIconChangeEvent({ type: "weird" }).type).toBe("applied");
    expect(toIconChangeEvent({}).type).toBe("applied");
    expect(toIconChangeEvent(null).type).toBe("applied");
    expect(toIconChangeEvent(undefined).type).toBe("applied");
  });

  it("includes the cleaned-up state fields", () => {
    expect(
      toIconChangeEvent({
        type: "pending",
        current: "Blue",
        pending: "Red",
        followingTheme: { light: "L", dark: "D" },
      }),
    ).toEqual({
      type: "pending",
      current: "Blue",
      pending: "Red",
      pendingApply: "background",
      selected: "Red",
      followingTheme: { light: "L", dark: "D" },
    });
    expect(toIconChangeEvent(null)).toEqual({
      ...defaultState(),
      type: "applied",
    });
  });
});
