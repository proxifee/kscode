// KsCode C18 (SFTP server with its own login and the password of its sftp.json) and C19 (the
// "sftp.json" button reads the project's sftp.json files again through the INOVANET Deploy plugin).
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_DEPLOYMENT_SERVER } from "@/platform/remoteSettings";
import { useProject } from "@/platform/project";
import { PageContext } from "../components/context";
import { validateSettings } from "../model/schema";
import { openSettings, useSettingsDialog } from "../model/staging";
import { DEPLOYMENT_PAGES } from "../pages/deployment";
import { preloadBuiltinPage } from "../pages/lazyPage";

const mocks = vi.hoisted(() => ({ run: vi.fn(), current: vi.fn(), saved: vi.fn(), test: vi.fn() }));
vi.mock("@/platform/ipc", async (original) => {
  const actual = await original<typeof import("@/platform/ipc")>();
  return {
    ...actual,
    isTauri: () => true,
    commands: {
      ...actual.commands,
      pluginRunCommand: mocks.run,
      projectCurrent: mocks.current,
      sshPasswordSaved: mocks.saved,
      deployTestConnection: mocks.test,
    },
  };
});

const option = DEPLOYMENT_PAGES[0]!.sections![0]!.options[0]!;
if (option.kind !== "custom") throw new Error("Deployment editor missing");
const Editor = option.component;
const savedDialog = useSettingsDialog.getState();
const savedProject = useProject.getState();
const PAGE = DEPLOYMENT_PAGES[0]!.id;
const CONTEXT = { pageId: PAGE, scope: "project" } as const;
const PASSWORD_FILE = "/mnt/PHP/kunde.de/Dataexchange/.vscode/sftp.json";

const sftpServer = {
  ...DEFAULT_DEPLOYMENT_SERVER,
  id: "sftpjson-1",
  name: "Dataexchange",
  kind: "sftp",
  sshConfig: "",
  ftp: { host: "p1.webspaceconfig.de", port: null, user: "p1f1", passive: true, passwordFile: PASSWORD_FILE },
};
const project = (servers: unknown[]) => ({
  root: "/mnt/PHP/kunde.de",
  name: "kunde.de",
  displayName: "kunde.de",
  isGit: false,
  trusted: true,
  settings: validateSettings({ deployment: { servers } }),
});

beforeAll(() => preloadBuiltinPage(PAGE));
beforeEach(() => {
  vi.resetAllMocks();
  mocks.saved.mockResolvedValue(false);
  mocks.test.mockResolvedValue({ status: "ok", data: null });
  mocks.run.mockResolvedValue({ status: "ok", data: null });
});
afterEach(() => {
  cleanup();
  useSettingsDialog.setState(savedDialog, true);
  useProject.setState(savedProject, true);
});

function mount(servers: unknown[]) {
  const p = project(servers);
  useProject.setState({ project: p as never, settings: p.settings });
  openSettings(PAGE);
  return render(
    <PageContext.Provider value={CONTEXT}>
      <Editor />
    </PageContext.Provider>,
  );
}

describe("SFTP server with its own login (C18)", () => {
  it("shows host, user and where the password comes from, and tests with that login", async () => {
    mount([sftpServer]);
    expect((screen.getByLabelText("Host") as HTMLInputElement).value).toBe("p1.webspaceconfig.de");
    expect((screen.getByLabelText("User name") as HTMLInputElement).value).toBe("p1f1");
    expect(screen.getByLabelText("Password").getAttribute("placeholder")).toBe("From sftp.json");
    expect(screen.getByText(PASSWORD_FILE, { exact: false })).toBeTruthy();
    expect(screen.queryByLabelText("Passive mode")).toBeNull();
    fireEvent.click(screen.getByText("Test Connection"));
    await waitFor(() => expect(mocks.test).toHaveBeenCalled());
    expect(mocks.test.mock.calls[0]![0]).toEqual({
      kind: "sftp",
      ssh: "",
      server: "sftpjson-1",
      login: sftpServer.ftp,
    });
  });
});

describe("sftp.json button (C19)", () => {
  it("runs the plugin's import and shows the servers it wrote", async () => {
    mount([]);
    // the project reads the plugin's write a moment later: first still the old state
    mocks.current
      .mockResolvedValueOnce(project([]))
      .mockResolvedValueOnce(project([]))
      .mockResolvedValue(project([sftpServer]));
    fireEvent.click(screen.getByText("sftp.json"));
    await waitFor(() => expect(screen.getByText("Dataexchange")).toBeTruthy(), { timeout: 3000 });
    expect(mocks.run).toHaveBeenCalledWith("inovanet.deploy", "import-sftp-json", null, null, null, null, null, null);
    expect(mocks.current.mock.calls.length).toBeGreaterThanOrEqual(3);
  });

  it("says why when the plugin can't", async () => {
    mount([]);
    mocks.run.mockResolvedValue({ status: "error", error: { kind: "notFound", message: "no plugin inovanet.deploy" } });
    fireEvent.click(screen.getByText("sftp.json"));
    mocks.current.mockResolvedValue(project([]));
    await waitFor(() => expect(screen.getByText(/no plugin inovanet.deploy/)).toBeTruthy());
    expect(mocks.current).toHaveBeenCalledTimes(1);
  });
});
