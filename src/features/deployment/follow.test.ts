// KsCode C15: the Remote Host window follows the file in the editor to the server of its folder.
import { afterEach, expect, it } from "vitest";
import { useProject } from "@/platform/project";
import { followActiveFile } from "./index";
import { useDeployment } from "./store";

const ROOT = "/mnt/Entwicklung/PHP/kunde.de";
const server = (id: string, local: string) => ({
  id,
  name: id,
  kind: "ftp",
  ftp: { host: "127.0.0.1", port: 21, user: "u" },
  rootPath: "/",
  mappings: [{ local, deployment: `/html/${id}`, web: "" }],
});

afterEach(() => {
  useProject.setState({ project: null, settings: null });
  useDeployment.setState({ remoteServer: null });
});

it("switches the Remote Host window to the server of the file's folder", () => {
  useProject.setState({
    project: { root: ROOT, name: "kunde.de", displayName: "kunde.de", trusted: true, isGit: false } as never,
    settings: {
      deployment: {
        servers: [server("shop", "_1001"), server("typo3", "_1002")],
        groups: [{ id: "alle", name: "Alle Ordner", servers: ["shop", "typo3"] }],
        defaultServer: "alle",
      },
    } as never,
  });
  followActiveFile(`${ROOT}/_1002/setup.typoscript`);
  expect(useDeployment.getState().remoteServer).toBe("typo3");
  followActiveFile(`${ROOT}/_1001/css/a.scss`);
  expect(useDeployment.getState().remoteServer).toBe("shop");
  // a file no server maps keeps the choice
  followActiveFile(`${ROOT}/README.md`);
  expect(useDeployment.getState().remoteServer).toBe("shop");
});
