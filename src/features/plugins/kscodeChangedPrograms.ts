/**
 * KsCode C22: a system update replaced programs a plugin may run (ssh, curl, python3 …). Their
 * pins no longer match, so KsCode refuses every call of the plugin until they are approved again,
 * which before meant finding each one in Settings › Plugins. The host reports them
 * (`programsChanged`, at most once an hour per plugin); one window asks once for all of them and
 * approves each again as the permission's "Revalidate" in Settings › Plugins does.
 *
 * Every window hears the host. The one in front asks at once; the others wait for their next
 * focus, so the question also comes when KsCode was in the background, and then ask only if no
 * window answered since (`localStorage`, shared by the windows).
 */
import { tx } from "@/platform/i18n";
import { confirm } from "@/workbench/messages";
import { pluginsBackend } from "./backend";
import { refreshPlugins, usePlugins } from "./store";

/** What the question depends on outside this module (replaced in tests). */
export interface WindowEnv {
  focused(): boolean;
  /** Resolves on the window's next focus. */
  nextFocus(): Promise<void>;
  storage: Pick<Storage, "getItem" | "setItem">;
  now(): number;
}

const browserWindow: WindowEnv = {
  focused: () => document.hasFocus(),
  nextFocus: () => new Promise((resolve) => window.addEventListener("focus", () => resolve(), { once: true })),
  get storage() {
    return localStorage;
  },
  now: () => Date.now(),
};

const answeredKey = (pluginId: string) => `kscode.changedPrograms.answered.${pluginId}`;

let asking = false;
/** Plugins this window waits to ask about on its next focus. */
const waiting = new Set<string>();

/** Asks about `capabilities` (`process:<program>`) of `pluginId`; true when they were approved again. */
export async function approveChangedPrograms(
  pluginId: string,
  capabilities: readonly string[],
  env: WindowEnv = browserWindow,
): Promise<boolean> {
  if (!capabilities.length) return false;
  const heard = env.now();
  if (!env.focused()) {
    if (waiting.has(pluginId)) return false;
    waiting.add(pluginId);
    try {
      await env.nextFocus();
    } finally {
      waiting.delete(pluginId);
    }
    // Another window asked (and was answered) in the meantime.
    if (Number(env.storage.getItem(answeredKey(pluginId)) ?? 0) >= heard) return false;
  }
  if (asking) return false;
  asking = true;
  try {
    const name = usePlugins.getState().plugins.find((p) => p.id === pluginId)?.name ?? pluginId;
    const programs = capabilities.map((c) => c.replace(/^process:/, "")).join(", ");
    const approved = await confirm({
      title: tx("Programs changed since you approved them"),
      message: tx`${name} may run ${programs}, but they changed since you approved them (for example through a system update), so they are blocked. Approve them again?`,
      ok: tx("Approve Again"),
      icon: "warning",
    });
    env.storage.setItem(answeredKey(pluginId), String(env.now()));
    if (!approved) return false;
    for (const capability of capabilities) await pluginsBackend().chooseProgram(pluginId, capability, "global", null);
    await refreshPlugins();
    return true;
  } finally {
    asking = false;
  }
}
