/**
 * KsCode C22: a system update replaced programs a plugin may run (ssh, curl, python3 …). Their
 * pins no longer match, so KsCode refuses every call of the plugin until they are approved again,
 * which before meant finding each one in Settings › Plugins. The host reports them
 * (`programsChanged`, at most once an hour per plugin); the focused window asks once for all of
 * them and approves each again as the permission's "Revalidate" in Settings › Plugins does.
 */
import { tx } from "@/platform/i18n";
import { confirm } from "@/workbench/messages";
import { pluginsBackend } from "./backend";
import { refreshPlugins, usePlugins } from "./store";

let asking = false;

/** Asks about `capabilities` (`process:<program>`) of `pluginId`; true when they were approved again. */
export async function approveChangedPrograms(
  pluginId: string,
  capabilities: readonly string[],
  focused: () => boolean = () => document.hasFocus(),
): Promise<boolean> {
  // Every window hears the host; the one in front asks, the others stay quiet.
  if (asking || !capabilities.length || !focused()) return false;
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
    if (!approved) return false;
    for (const capability of capabilities) await pluginsBackend().chooseProgram(pluginId, capability, "global", null);
    await refreshPlugins();
    return true;
  } finally {
    asking = false;
  }
}
