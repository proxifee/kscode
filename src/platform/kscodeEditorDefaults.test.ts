// KsCode C26: the editor shows no line at the hard-wrap column unless it is switched on.
import { describe, expect, it } from "vitest";
import { EDITOR_EXTRA_DEFAULTS } from "./editorSettings";

describe("KsCode editor defaults", () => {
  it("has the hard wrap and visual guides off", () => {
    expect(EDITOR_EXTRA_DEFAULTS.appearance.hardWrapGuides).toBe(false);
  });
});
