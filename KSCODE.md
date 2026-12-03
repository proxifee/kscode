# KsCode

INOVANET's build of [OpenIDEA](https://github.com/l0ng-ai/openidea) (Apache-2.0). Same code, plus a few
changes INOVANET needs that the plugin API can't provide. Not affiliated with JetBrains or the OpenIDEA
project.

## Branches and versions

- `main` mirrors upstream `l0ng-ai/openidea` (GitHub's "Sync fork" button).
- `kscode` holds our changes on top of an upstream release tag. Current base: `v0.1.57`.
- Versions: `<upstream version>-kscode.<n>`, e.g. `0.1.57-kscode.1`. Tags: `v0.1.57-kscode.1`.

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

## Updating to a new OpenIDEA release (every few weeks)

```sh
git fetch upstream --tags
git switch kscode
git rebase --onto v0.1.60 v0.1.57     # our commits onto the new base
# bump: Cargo.toml [workspace.package], package.json, src-tauri/tauri.conf.json, Cargo.lock members
git push --force-with-lease origin kscode
git tag v0.1.60-kscode.1 && git push origin v0.1.60-kscode.1
```

## Installing on Manjaro

- AppImage: download, `chmod +x`, run; or
- `.deb` via `debtap` / an own `PKGBUILD` (`kscode-bin`). It installs `/usr/bin/kscode`, so the
  AUR package `openidea-bin` can stay as a fallback.
- Plugins: KsCode has its own plugin folder (`~/.local/share/de.inovanet.kscode/plugins`); install
  INOVANET plugins there via Plugins › Install from Disk, or link them in its `links.json`.
