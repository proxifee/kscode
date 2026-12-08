# KsCode

INOVANET's build of [OpenIDEA](https://github.com/l0ng-ai/openidea) (Apache-2.0). Same code, plus a few
changes INOVANET needs that the plugin API can't provide. Not affiliated with JetBrains or the OpenIDEA
project.

## Branches and versions

- `main` mirrors upstream `l0ng-ai/openidea` (GitHub's "Sync fork" button).
- `kscode` holds our changes on top of upstream `main`, pulled in before every build. Current base:
  `2a736e04e` (07.12.2026, `v0.1.58` + 100 commits).
- Versions: `<upstream version>-kscode.<n>`, e.g. `0.1.57-kscode.1`. Tags: `v0.1.57-kscode.1`. The upstream
  version is the one in upstream's `tauri.conf.json`; `n` counts our builds on it.

## What differs from OpenIDEA (stage 0)

| Change                                                                                                      | Where                                                                                    |
| ----------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| Name `KsCode`, program `kscode`, app id `de.inovanet.kscode` (own settings and data, runs next to OpenIDEA) | `src-tauri/tauri.conf.json`, `src-tauri/tauri.linux.conf.json`                           |
| Updates from this fork's releases, signed with the fork's key                                               | `tauri.conf.json` `plugins.updater`, `src-tauri/src/commands/window.rs` (`CNB_ENDPOINT`) |
| Remote development servers from this fork's releases                                                        | `crates/ide-tools/src/server.rs`                                                         |
| Linux packages: `.deb` and AppImage only (RPM rejects `-` in versions)                                      | `tauri.conf.json` `bundle.targets`                                                       |
| Own release workflow (Linux x64 + server linux-x86_64); upstream `release.yml` ignores our tags             | `.github/workflows/kscode-release.yml`, `release.yml`                                    |
| "What's new" links to this fork's releases                                                                  | `src/features/whats-new/WhatsNew.tsx`                                                    |

Saved SSH/FTP passwords use the same keychain service as OpenIDEA (`crates/ide-ssh/src/secrets.rs`
unchanged), so both apps can use them.

Planned changes (stages 1–3): see the plan in the INOVANET plugin repository
(`eigenentwicklung/openidea-inovanet-deploy`, `doc/KSCODE.md`).

## One-time setup on GitHub

1. **Actions › enable workflows** (forks start with them off).
2. **Disable the scheduled upstream workflows** in Actions: `Nightly` and `Plugin index` (they would build
   upstream nightlies and fetch the plugin index every hour). Optionally `CI` and `Language smoke`
   (they run on every push to `main`, i.e. on every "Sync fork").
3. **Secrets** (Settings › Secrets and variables › Actions › New repository secret):
   - `TAURI_SIGNING_PRIVATE_KEY`: content of `~/.config/kscode/updater.key` (on Kevin's laptop)
   - `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`: content of `~/.config/kscode/updater.key.password`
     The public key is in `tauri.conf.json`. Losing the private key means installed copies can't update
     themselves any more: keep a backup.

## Releasing

```sh
git tag v0.1.57-kscode.1 && git push origin v0.1.57-kscode.1
```

`KsCode release` builds (about 50 min desktop, 20 min server, in parallel), uploads the `.deb`, the
AppImage, the server archive and `latest.json`, and publishes the release. Installed KsCode updates
itself from it.

## Updating from OpenIDEA (before every build)

Every build first pulls in all new upstream commits, from `main`, not only release tags:

```sh
git fetch upstream --tags
git switch kscode
git branch backup/kscode-before-upstream-$(date +%Y%m%d)
git rebase upstream/main                          # only our commits move onto the new state
python3 scripts/kscode-rebrand.py --check         # upstream may add or move product names
python3 scripts/kscode-version.py 0.1.57-kscode.2 # new upstream version: .1, else n + 1
# tests (KSCODE-CHANGES.md), commit
git push --force-with-lease origin kscode
git tag v0.1.57-kscode.2 && git push origin v0.1.57-kscode.2
```

## Installing (all INOVANET PCs are Linux x64)

One command per PC, as the user (no root):

```sh
curl -fsSL https://raw.githubusercontent.com/proxifee/kscode/kscode/scripts/install-kscode.sh | bash
```

`scripts/install-kscode.sh` downloads the latest release's AppImage (checked against GitHub's checksum),
installs `~/.local/bin/kscode` with a start menu entry and icon, takes over OpenIDEA's settings on the
first install, and links the INOVANET plugins from the dev server (`PHP-Entwicklung:/home/inovanet/code-server/PHP/.kscode-plugins/*.oiplugin`)
with `~/.local/bin/kscode-plugins-update` (`scripts/kscode-plugins-update`), which a systemd user timer
(`kscode-plugins-update.timer`) then runs 2 minutes after login and every hour.
Needs FUSE 2 for AppImages (`sudo pacman -S fuse2` / `sudo apt install libfuse2t64`). Running it again
reinstalls KsCode and refreshes the plugins.

- **Updates**: KsCode updates itself from this repository's releases (at start and every 4 hours).
- **Remote projects**: KsCode installs its server on the host (e.g. 192.168.1.190) when connecting.
- **Plugins**: new plugin version → `openidea-plugin pack <dir> --out <id>-<version>.oiplugin` (the
  deploy plugin: `tools/publish.sh`), put it in the folder above and move the old one to `alt/`.
  Every PC picks it up within the hour (at once: `kscode-plugins-update`): it replaces the files of
  `~/.local/share/kscode-plugins/<id>` in place, and a running KsCode reloads the plugin and passes it
  on to its remote windows. Granted permissions stay; KsCode asks only for ones a version adds. The
  folder decides: an older version put back there rolls back. A new plugin shows once a window
  reloads its plugin list (Settings › Plugins, a new window, a restart). Logs:
  `journalctl --user -u kscode-plugins-update`.
- Ubuntu/Debian alternative: the release's `.deb` (`sudo apt install ./KsCode_<version>_amd64.deb`).
- OpenIDEA (e.g. AUR `openidea-bin`) can stay installed next to KsCode: own app id, own settings.
