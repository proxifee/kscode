/**
 * KsCode C20: the tool windows a project opens with.
 *
 * - The INOVANET Projekte view only picks the project to open. A project that was left through it
 *   opens with the Project view in its place, not with the picker.
 * - Remote Host is always open: a project opens with it whenever no other window has its area.
 */
import type { SlotRecord, ToolWindowPlacement, ToolWindowSlot } from "./store";

/** Views that pick a project to open (plugin `inovanet.deploy`, view `projects`). */
export const PROJECT_PICKER_VIEWS: readonly string[] = ["plugin.inovanet.deploy.projects"];
export const PROJECT_VIEW = "project";
/** Deployment's Remote Host (`REMOTE_HOST_WINDOW`). */
export const ALWAYS_OPEN_VIEW = "remoteHost";

/** Where each window docks without a placement of the user's (neither is a split window). */
const HOME: Readonly<Record<string, ToolWindowSlot>> = { [PROJECT_VIEW]: "left", [ALWAYS_OPEN_VIEW]: "right" };

function slotOf(id: string, placements: Readonly<Record<string, ToolWindowPlacement>>): ToolWindowSlot {
  const p = placements[id];
  if (!p) return HOME[id]!;
  return p.split ? `${p.anchor}-split` : p.anchor;
}

/**
 * `visible` as a project opens with it. `registered`: whether a tool window is registered. Remote
 * Host is, once the features are active (the window's project loads after that).
 */
export function openLayout(
  visible: SlotRecord,
  placements: Readonly<Record<string, ToolWindowPlacement>>,
  registered: (id: string) => boolean,
): SlotRecord {
  const out = { ...visible };
  let picker = false;
  for (const slot of Object.keys(out) as ToolWindowSlot[]) {
    const id = out[slot];
    if (id && PROJECT_PICKER_VIEWS.includes(id)) {
      out[slot] = null;
      picker = true;
    }
  }
  if (picker) {
    const home = slotOf(PROJECT_VIEW, placements);
    if (!out[home]) out[home] = PROJECT_VIEW;
  }
  const remote = slotOf(ALWAYS_OPEN_VIEW, placements);
  if (registered(ALWAYS_OPEN_VIEW) && !out[remote]) out[remote] = ALWAYS_OPEN_VIEW;
  return out;
}
