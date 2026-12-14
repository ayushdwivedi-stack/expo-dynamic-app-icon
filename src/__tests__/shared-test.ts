import {
  DEFAULT_ICON,
  defaultState,
  toIconChangeEvent,
  toIconState,
  toThemeIcons,
} from "../shared";

describe("toThemeIcons", () => {
  it("returns null for non-objects", () => {
    expect(toThemeIcons(null)).toBeNull();
    expect(toThemeIcons(undefined)).toBeNull();
    expect(toThemeIcons("light")).toBeNull();
    expect(toThemeIcons(42)).toBeNull();
    expect(toThemeIcons(true)).toBeNull();
  });

  it("returns null when light or dark is missing or not a string", () => {
    expect(toThemeIcons({})).toBeNull();
    expect(toThemeIcons({ light: "sun" })).toBeNull();
    expect(toThemeIcons({ dark: "moon" })).toBeNull();
    expect(toThemeIcons({ light: "sun", dark: null })).toBeNull();
    expect(toThemeIcons({ light: 123, dark: "moon" })).toBeNull();
    expect(toThemeIcons({ light: "sun", dark: { name: "moon" } })).toBeNull();
  });

  it("returns the light and dark pair when both are strings", () => {
    expect(toThemeIcons({ light: "DEFAULT", dark: "midnight" })).toEqual({
      light: "DEFAULT",
      dark: "midnight",
    });
    expect(toThemeIcons({ light: "sun", dark: "moon", extra: true })).toEqual({
      light: "sun",
      dark: "moon",
    });
  });
});

describe("defaultState", () => {
  it("returns the default icon state", () => {
    expect(defaultState()).toEqual({
      current: DEFAULT_ICON,
      pending: null,
      pendingApply: null,
      selected: DEFAULT_ICON,
      followingTheme: null,
    });
  });

  it("returns a fresh object on each call", () => {
    const first = defaultState();
    const second = defaultState();

    expect(first).not.toBe(second);
    first.current = "sunset";
    first.pending = "midnight";
    expect(second.current).toBe(DEFAULT_ICON);
    expect(second.pending).toBeNull();
  });
});

describe("toIconState", () => {
  it("fills defaults for null, undefined and empty objects", () => {
    const expected = defaultState();
    expect(toIconState(null)).toEqual(expected);
    expect(toIconState(undefined)).toEqual(expected);
    expect(toIconState({})).toEqual(expected);
  });

  it("treats empty strings in current and pending as defaults", () => {
    expect(
      toIconState({
        current: "",
        pending: "",
        pendingApply: "now",
        selected: "",
      }),
    ).toEqual(defaultState());
  });

  it("sets pendingApply to null when nothing is pending", () => {
    expect(
      toIconState({
        current: "sunset",
        pending: null,
        pendingApply: "nextLaunch",
      }),
    ).toEqual({
      current: "sunset",
      pending: null,
      pendingApply: null,
      selected: "sunset",
      followingTheme: null,
    });
  });

  it("defaults pendingApply to background when pending is set without pendingApply", () => {
    expect(
      toIconState({
        current: "DEFAULT",
        pending: "midnight",
        pendingApply: null,
      }),
    ).toEqual({
      current: "DEFAULT",
      pending: "midnight",
      pendingApply: "background",
      selected: "midnight",
      followingTheme: null,
    });
  });

  it("falls back selected to pending, then current, unless explicitly set", () => {
    expect(toIconState({ current: "sunset" }).selected).toBe("sunset");
    expect(
      toIconState({ current: "sunset", pending: "midnight" }).selected,
    ).toBe("midnight");
    expect(
      toIconState({
        current: "sunset",
        pending: "midnight",
        selected: "ocean",
      }).selected,
    ).toBe("ocean");
  });

  it("coerces followingTheme through toThemeIcons", () => {
    expect(
      toIconState({
        followingTheme: { light: "DEFAULT", dark: "midnight" },
      }).followingTheme,
    ).toEqual({ light: "DEFAULT", dark: "midnight" });

    expect(
      toIconState({
        followingTheme: { light: "DEFAULT", dark: 42 },
      }).followingTheme,
    ).toBeNull();
  });
});

describe("toIconChangeEvent", () => {
  it("gives type pending only when raw.type is pending", () => {
    expect(
      toIconChangeEvent({
        current: "DEFAULT",
        pending: "sunset",
        pendingApply: "background",
        type: "pending",
      }),
    ).toEqual({
      current: "DEFAULT",
      pending: "sunset",
      pendingApply: "background",
      selected: "sunset",
      followingTheme: null,
      type: "pending",
    });
  });

  it("gives type applied for any other type or missing type", () => {
    expect(toIconChangeEvent(null).type).toBe("applied");
    expect(toIconChangeEvent(undefined).type).toBe("applied");
    expect(toIconChangeEvent({}).type).toBe("applied");
    expect(toIconChangeEvent({ type: "applied" }).type).toBe("applied");
    expect(toIconChangeEvent({ type: "something-else" }).type).toBe("applied");
    expect(toIconChangeEvent({ type: "" }).type).toBe("applied");
  });
});
