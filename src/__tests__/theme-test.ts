import {
  createPickerTheme,
  darkPickerTheme,
  lightPickerTheme,
} from "../ui/theme";

describe("createPickerTheme", () => {
  it("returns the base theme itself when no overrides are given", () => {
    expect(createPickerTheme(lightPickerTheme)).toBe(lightPickerTheme);
    expect(createPickerTheme(darkPickerTheme, undefined)).toBe(darkPickerTheme);
  });

  it("overrides a top-level colour and keeps the rest", () => {
    const theme = createPickerTheme(lightPickerTheme, { text: "#123456" });
    expect(theme.text).toBe("#123456");
    expect(theme.surface).toBe(lightPickerTheme.surface);
    expect(theme.accent).toBe(lightPickerTheme.accent);
  });

  it("merges a nested group key by key", () => {
    const theme = createPickerTheme(lightPickerTheme, {
      radii: { preview: 4 },
      ring: { width: 5 },
    });
    expect(theme.radii.preview).toBe(4);
    expect(theme.radii.list).toBe(lightPickerTheme.radii.list);
    expect(theme.radii.note).toBe(lightPickerTheme.radii.note);
    expect(theme.ring.width).toBe(5);
    expect(theme.ring.gap).toBe(lightPickerTheme.ring.gap);
  });

  it("merges a font inside fonts without dropping its other fields", () => {
    const theme = createPickerTheme(lightPickerTheme, {
      fonts: { label: { fontSize: 20 } },
    });
    expect(theme.fonts.label.fontSize).toBe(20);
    expect(theme.fonts.label.fontWeight).toBe(
      lightPickerTheme.fonts.label.fontWeight,
    );
    expect(theme.fonts.note).toEqual(lightPickerTheme.fonts.note);
  });

  it("ignores undefined override values", () => {
    const theme = createPickerTheme(lightPickerTheme, {
      text: undefined,
      radii: { preview: undefined },
    });
    expect(theme.text).toBe(lightPickerTheme.text);
    expect(theme.radii.preview).toBe(lightPickerTheme.radii.preview);
  });

  it("does not mutate the base theme", () => {
    const before = JSON.parse(JSON.stringify(lightPickerTheme));
    createPickerTheme(lightPickerTheme, {
      text: "#000000",
      radii: { preview: 1 },
      fonts: { label: { fontSize: 99 } },
    });
    expect(lightPickerTheme).toEqual(before);
  });
});
