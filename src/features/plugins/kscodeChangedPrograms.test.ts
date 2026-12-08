import { beforeEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  confirm: vi.fn(),
  chooseProgram: vi.fn(async () => ({})),
  refreshPlugins: vi.fn(async () => {}),
}));
vi.mock("@/workbench/messages", () => ({ confirm: mocks.confirm }));
vi.mock("./backend", () => ({ pluginsBackend: () => ({ chooseProgram: mocks.chooseProgram }) }));
vi.mock("./store", () => ({
  refreshPlugins: mocks.refreshPlugins,
  usePlugins: { getState: () => ({ plugins: [{ id: "inovanet.deploy", name: "INOVANET Deploy" }] }) },
}));

import { approveChangedPrograms, type WindowEnv } from "./kscodeChangedPrograms";

const CHANGED = ["process:curl", "process:ssh"];

/** A window, `focused` or not; its storage is shared like localStorage between windows. */
function window(focused: boolean, storage: Map<string, string>, clock: { t: number }) {
  let focus: () => void = () => {};
  const env: WindowEnv = {
    focused: () => focused,
    nextFocus: () => new Promise((resolve) => (focus = resolve)),
    storage: { getItem: (k) => storage.get(k) ?? null, setItem: (k, v) => void storage.set(k, v) },
    now: () => clock.t,
  };
  return { env, focus: () => focus() };
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

beforeEach(() => vi.clearAllMocks());

it("asks once for all changed programs and approves each again as Revalidate does", async () => {
  mocks.confirm.mockResolvedValue(true);
  const front = window(true, new Map(), { t: 1 });
  expect(await approveChangedPrograms("inovanet.deploy", CHANGED, front.env)).toBe(true);
  expect(mocks.confirm).toHaveBeenCalledTimes(1);
  const message = String(mocks.confirm.mock.calls[0]![0].message);
  expect(message).toContain("INOVANET Deploy");
  expect(message).toContain("curl, ssh");
  expect(mocks.chooseProgram.mock.calls).toEqual([
    ["inovanet.deploy", "process:curl", "global", null],
    ["inovanet.deploy", "process:ssh", "global", null],
  ]);
  expect(mocks.refreshPlugins).toHaveBeenCalled();
});

it("leaves the programs blocked when the user says no", async () => {
  mocks.confirm.mockResolvedValue(false);
  expect(await approveChangedPrograms("inovanet.deploy", CHANGED, window(true, new Map(), { t: 1 }).env)).toBe(false);
  expect(mocks.chooseProgram).not.toHaveBeenCalled();
});

it("asks only one question at a time", async () => {
  let answer: (ok: boolean) => void = () => {};
  mocks.confirm.mockImplementation(() => new Promise<boolean>((resolve) => (answer = resolve)));
  const front = window(true, new Map(), { t: 1 });
  const first = approveChangedPrograms("inovanet.deploy", CHANGED, front.env);
  expect(await approveChangedPrograms("inovanet.deploy", CHANGED, front.env)).toBe(false);
  answer(false);
  await first;
  expect(mocks.confirm).toHaveBeenCalledTimes(1);
});

it("a window in the background asks on its next focus (KsCode was not in front)", async () => {
  mocks.confirm.mockResolvedValue(true);
  const back = window(false, new Map(), { t: 1 });
  const asked = approveChangedPrograms("inovanet.deploy", CHANGED, back.env);
  // Heard again while waiting: still one question.
  expect(await approveChangedPrograms("inovanet.deploy", CHANGED, back.env)).toBe(false);
  await flush();
  expect(mocks.confirm).not.toHaveBeenCalled();
  back.focus();
  expect(await asked).toBe(true);
  expect(mocks.confirm).toHaveBeenCalledTimes(1);
});

it("a window in the background stays quiet when another window was answered meanwhile", async () => {
  mocks.confirm.mockResolvedValue(false);
  const storage = new Map<string, string>();
  const clock = { t: 1 };
  const back = window(false, storage, clock);
  const front = window(true, storage, clock);
  const waiting = approveChangedPrograms("inovanet.deploy", CHANGED, back.env);
  clock.t = 2;
  await approveChangedPrograms("inovanet.deploy", CHANGED, front.env);
  back.focus();
  expect(await waiting).toBe(false);
  expect(mocks.confirm).toHaveBeenCalledTimes(1);
});
