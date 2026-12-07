import { describe, expect, it } from "vitest";
import { connectionSecretKey, deploymentConnectable, deploymentConnection, validateDeployment } from "./remoteSettings";

describe("deployment types", () => {
  it("reads existing servers as SFTP without changing their connection", () => {
    const legacy = { id: "existing", name: "Staging", sshConfig: "ssh", rootPath: "/srv", webUrl: "http://localhost" };
    const server = validateDeployment({ servers: [legacy] }).servers[0]!;
    expect(server).toMatchObject({ ...legacy, kind: "sftp" });
    expect(deploymentConnection(server)).toEqual({ kind: "sftp", ssh: "ssh" });
  });
  it.each(["sftp", "local"])("round trips %s settings", (kind) => {
    const settings = validateDeployment({ servers: [{ kind, rootPath: "/mounted/www", sshConfig: "retained" }] });
    expect(validateDeployment(JSON.parse(JSON.stringify(settings)))).toEqual(settings);
    expect(deploymentConnection(settings.servers[0]!)).toEqual(
      kind === "local" ? { kind: "local" } : { kind: "sftp", ssh: "retained" },
    );
  });
  it.each(["ftp", "ftps"])("connects %s servers with their host and the password saved under the server", (kind) => {
    const ftp = { host: "ftp.example.com", port: 2121, user: "web", passive: false, passwordFile: "" };
    const settings = validateDeployment({ servers: [{ kind, id: "s1", ftp }] });
    expect(validateDeployment(JSON.parse(JSON.stringify(settings)))).toEqual(settings);
    const connection = deploymentConnection(settings.servers[0]!);
    expect(connection).toEqual({ kind: "ftp", server: "s1", secure: kind === "ftps", ftp });
    expect(connectionSecretKey(connection)).toBe("ftp:s1");
  });
  it("defaults FTP to anonymous passive mode on port 21", () => {
    expect(validateDeployment({ servers: [{ kind: "ftp", ftp: { port: 0 } }] }).servers[0]!.ftp).toEqual({
      host: "",
      port: null,
      user: "",
      passive: true,
      passwordFile: "",
    });
  });
  it("lets an SFTP server without an SSH configuration log in itself (KsCode C18)", () => {
    const ftp = {
      host: "p1.webspaceconfig.de",
      port: null,
      user: "p1f1",
      passive: true,
      passwordFile: "/mnt/PHP/kunde.de/Dataexchange/.vscode/sftp.json",
    };
    const settings = validateDeployment({ servers: [{ kind: "sftp", id: "sftpjson-1", sshConfig: "", ftp }] });
    expect(validateDeployment(JSON.parse(JSON.stringify(settings)))).toEqual(settings);
    const server = settings.servers[0]!;
    expect(server.ftp.passwordFile).toBe(ftp.passwordFile);
    const connection = deploymentConnection(server);
    expect(connection).toEqual({ kind: "sftp", ssh: "", server: "sftpjson-1", login: ftp });
    expect(connectionSecretKey(connection)).toBe("sftp:sftpjson-1");
    expect(deploymentConnectable(server)).toBe(true);
    // an SSH configuration wins over the own login
    const withConfig = { ...server, sshConfig: "ssh-1" };
    expect(deploymentConnection(withConfig)).toEqual({ kind: "sftp", ssh: "ssh-1" });
    expect(connectionSecretKey(deploymentConnection(withConfig))).toBe("ssh-1");
    // neither: nothing to connect with
    expect(deploymentConnectable({ ...server, ftp: { ...ftp, host: "" } })).toBe(false);
  });
  it("normalizes unsupported types to SFTP", () => {
    for (const kind of [undefined, "webdav", "inPlace", null]) {
      expect(validateDeployment({ servers: [{ kind }] }).servers[0]!.kind).toBe("sftp");
    }
  });
});
