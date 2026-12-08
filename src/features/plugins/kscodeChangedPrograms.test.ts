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

import { approveChangedPrograms } from "./kscodeChangedPrograms";

const CHANGED = ["process:curl", "process:ssh"];

beforeEach(() => vi.clearAllMocks());

it("asks once for all changed programs and approves each again as Revalidate does", async () => {
  mocks.confirm.mockResolvedValue(true);
  expect(await approveChangedPrograms("inovanet.deploy", CHANGED, () => true)).toBe(true);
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
  expect(await approveChangedPrograms("inovanet.deploy", CHANGED, () => true)).toBe(false);
  expect(mocks.chooseProgram).not.toHaveBeenCalled();
});

it("asks only in the window in front, and only one question at a time", async () => {
  expect(await approveChangedPrograms("inovanet.deploy", CHANGED, () => false)).toBe(false);
  expect(mocks.confirm).not.toHaveBeenCalled();

  let answer: (ok: boolean) => void = () => {};
  mocks.confirm.mockImplementation(() => new Promise<boolean>((resolve) => (answer = resolve)));
  const first = approveChangedPrograms("inovanet.deploy", CHANGED, () => true);
  expect(await approveChangedPrograms("inovanet.deploy", CHANGED, () => true)).toBe(false);
  answer(false);
  await first;
  expect(mocks.confirm).toHaveBeenCalledTimes(1);
});
