// KsCode C20: Project instead of the INOVANET Projekte view, Remote Host always open.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { registerToolWindow } from "../contributions";
import { loadToolWindowLayout, useToolWindowLayout } from "./store";

const PICKER = "plugin.inovanet.deploy.projects";

function save(scope: string, layout: Record<string, unknown>) {
  localStorage.setItem(`openidea.layout.v1:${scope}`, JSON.stringify({ v: 2, ...layout }));
}

let unregister = () => {};
beforeEach(() => {
  unregister = registerToolWindow({
    id: "remoteHost",
    title: "Remote Host",
    icon: "web",
    anchor: "right",
    component: () => null,
  });
});
afterEach(() => {
  unregister();
  localStorage.clear();
});

describe("the tool windows a project opens with (C20)", () => {
  it("a new project opens with Project and Remote Host", () => {
    loadToolWindowLayout("/new");
    const { visible } = useToolWindowLayout.getState();
    expect(visible.left).toBe("project");
    expect(visible.right).toBe("remoteHost");
  });

  it("a project left through the INOVANET Projekte view opens with Project", () => {
    save("ssh://c/mnt/PHP/a.de", { visible: { left: PICKER, right: null } });
    loadToolWindowLayout("ssh://c/mnt/PHP/a.de");
    const { visible, mounted } = useToolWindowLayout.getState();
    expect(visible.left).toBe("project");
    expect(visible.right).toBe("remoteHost");
    expect(mounted.has(PICKER)).toBe(false);
    expect(mounted.has("remoteHost")).toBe(true);
  });

  it("Remote Host doesn't push away another window in its area", () => {
    save("/p", { visible: { left: "structure", right: "notifications" } });
    loadToolWindowLayout("/p");
    const { visible } = useToolWindowLayout.getState();
    expect(visible.left).toBe("structure");
    expect(visible.right).toBe("notifications");
  });

  it("both open where the user moved them", () => {
    save("/moved", {
      visible: { right: PICKER },
      placements: {
        project: { anchor: "right", order: 10 },
        remoteHost: { anchor: "bottom", split: true, order: 10 },
      },
    });
    loadToolWindowLayout("/moved");
    const { visible } = useToolWindowLayout.getState();
    expect(visible.right).toBe("project");
    expect(visible.left).toBeNull();
    expect(visible["bottom-split"]).toBe("remoteHost");
  });

  it("Remote Host waits for the deployment feature", () => {
    unregister();
    loadToolWindowLayout("/early");
    expect(useToolWindowLayout.getState().visible.right).toBeNull();
  });
});
