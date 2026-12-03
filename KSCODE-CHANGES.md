# KsCode – alle Anpassungen gegenüber OpenIDEA

Diese Liste ist die Checkliste für jedes Update auf eine neue OpenIDEA-Version. Jede Anpassung
steht hier mit Datei, Inhalt und dem Weg, sie nachzuziehen. **Wer etwas am Fork ändert, trägt es
hier ein.**

Stand: Basis OpenIDEA `main` @ `920e32110` (03.12.2026, `v0.1.57` + 73 Commits), KsCode `0.1.57-kscode.1`. (Bis 03.12.2026 hieß der Fork „KevinIDE“: Repo `proxifee/kevinide`, Tag `v0.1.57-kevinide.1`.)

## So wird aktualisiert (Kurzfassung)

**Vor jedem Build** werden alle neuen Commits des Originals nachgezogen (`upstream/main`, nicht
nur Release-Tags):

```sh
git fetch upstream --tags
git switch kscode
git branch backup/kscode-vor-upstream-$(date +%Y%m%d)   # Rückweg, falls etwas schiefgeht
git rebase upstream/main                  # nur unsere Commits wandern auf den neuen Stand
# Konflikte: Abschnitt A–C unten je Datei prüfen; bei Konflikten in den Dateien von
# Abschnitt B die Fassung des Originals nehmen ("theirs") und danach das Skript laufen lassen:
python3 scripts/kscode-rebrand.py      # Name/Logo erneut setzen, meldet verschobene Stellen
python3 scripts/kscode-rebrand.py --check
python3 scripts/kscode-version.py 0.1.60-kscode.1   # Version (A1): neue Upstream-Version → .1,
                                                   # sonst gleiche Upstream-Version, n + 1
# Tests (unten), Commit, Tag
```

## A. Einmalig eingerichtet (Commit „chore(kscode): KsCode 0.1.57-kscode.1 …“)

| #   | Datei                                                                                                                                    | Anpassung                                                                                                                                                                                      | Beim Update                                                                                                                                   |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| A1  | `Cargo.toml` (`[workspace.package] version`), `package.json`, `src-tauri/tauri.conf.json`, `Cargo.lock` (49 eigene Pakete ohne `source`) | Version `<openidea>-kscode.<n>`                                                                                                                                                                | `python3 scripts/kscode-version.py 0.1.60-kscode.1` setzt alle vier Stellen (A11).                                                            |
| A2  | `src-tauri/tauri.conf.json`                                                                                                              | `productName` KsCode, `identifier` `de.inovanet.kscode`, Fenstertitel, `mainBinaryName` `kscode`, Beschreibung/Copyright, `bundle.targets` `["deb","appimage"]`                                | Bei Konflikt: Fassung des Originals nehmen und diese Felder wieder setzen.                                                                    |
| A3  | `src-tauri/tauri.conf.json` `plugins.updater`                                                                                            | `pubkey` = KsCode-Schlüssel (`~/.config/kscode/updater.key.pub`), `endpoints` = `https://github.com/proxifee/kscode/releases/latest/download/latest.json`                                      | Muss bleiben, sonst bietet KsCode OpenIDEA-Updates an.                                                                                        |
| A4  | `src-tauri/tauri.linux.conf.json`                                                                                                        | Fenstertitel `KsCode`                                                                                                                                                                          | wie A2                                                                                                                                        |
| A5  | `src-tauri/src/commands/window.rs` `CNB_ENDPOINT`                                                                                        | Spiegel-Updatequelle = eigene GitHub-Releases                                                                                                                                                  | Konstante wieder setzen.                                                                                                                      |
| A6  | `crates/ide-tools/src/server.rs` `RELEASES`, `CNB_RELEASES`                                                                              | Server für Remote-Projekte aus `proxifee/kscode`                                                                                                                                               | Konstanten wieder setzen. Ohne das lädt KsCode den Server des Originals (falscher Signierschlüssel).                                          |
| A7  | `src/features/whats-new/WhatsNew.tsx` `RELEASES`                                                                                         | Link auf die eigenen Releases                                                                                                                                                                  | Konstante wieder setzen.                                                                                                                      |
| A8  | `.github/workflows/release.yml`                                                                                                          | Tags `!v*-kscode.*` ausgenommen                                                                                                                                                                | Zeile `tags: ["v*", "!v*-kscode.*"]` wieder setzen, sonst baut jeder unserer Tags alle Plattformen des Originals.                             |
| A9  | `.github/workflows/kscode-release.yml` (neu)                                                                                             | eigener Release-Build: Linux x64 (.deb, AppImage), Server linux-x86_64, `latest.json`, Veröffentlichen; Release-Text nennt den Upstream-Commit (GitHub-Compare `main...proxifee:kscode:<tag>`) | Eigene Datei, keine Konflikte. Bei Änderungen am Original-Workflow (`release-build.yml`) Versionen der Actions und die apt-Pakete abgleichen. |
| A10 | `KSCODE.md`, `KSCODE-CHANGES.md` (neu)                                                                                                   | Doku                                                                                                                                                                                           | –                                                                                                                                             |
| A11 | `scripts/kscode-version.py` (neu)                                                                                                        | Version an allen Stellen setzen                                                                                                                                                                | Eigene Datei, keine Konflikte.                                                                                                                |
| A12 | `scripts/install-kscode.sh` (neu)                                                                                                        | Installation/Neuinstallation auf den PCs: AppImage, Startmenü, Einstellungen aus OpenIDEA, INOVANET-Plugins vom Entwicklungsserver; FUSE-2-Prüfung ohne `ldconfig                              | grep -q` (SIGPIPE + pipefail meldete „fehlt“, obwohl da)                                                                                      | Eigene Datei, keine Konflikte. Prüfen, ob die Release-Dateinamen (`*_amd64.AppImage`) gleich bleiben. |

Bewusst **nicht** geändert: `crates/ide-ssh/src/secrets.rs` (`SERVICE = "ai.l0ng.openidea"`) – KsCode
und OpenIDEA teilen damit die gespeicherten SSH-/FTP-Passwörter. Plugin-Schnittstelle
(`openidea:plugin`, `openidea-plugin`, `.openidea/`, `openidea-server`) bleibt gleich.

## B. Name und Logo („KsCode“) – per Skript `scripts/kscode-rebrand.py`

Commit „chore(kscode): KsCode name and logo“. Das Skript setzt alle Stellen und meldet, wenn eine
beim Original verschwunden ist.

| #   | Datei                                                                                                                                                                                            | Anpassung                                                                                                                                                                                                          |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| B1  | `src-tauri/icons/*.png`, `icon.ico`, `icon.icns`, `Square*Logo.png`, `StoreLogo.png`                                                                                                             | Neues Icon, erzeugt aus `src-tauri/icons/source/kscode.svg` mit `npx @tauri-apps/cli@2.13 icon <1024px.png>` (PNG mit `rsvg-convert -w 1024 -h 1024`). **Nicht im Skript** – bei Konflikt unsere Dateien behalten. |
| B2  | `src-tauri/icons/source/kscode.svg`, `kscode-mark.svg` (neu)                                                                                                                                     | Icon-Quellen (indigo `#4B3FD1`, dunkel `#16142B`, bernstein `#FFB020`, „ks_“)                                                                                                                                      |
| B3  | `src/workbench/Workbench.tsx`                                                                                                                                                                    | Ladebild: `kscode-mark.svg`, Name                                                                                                                                                                                  |
| B4  | `src/workbench/TitleBar.tsx`, `src/workbench/Welcome.tsx`, `src/features/welcome/WelcomeView.tsx`, `src/features/welcome/ProjectsPage.tsx`, `src/features/app/AboutDialog.tsx`                   | sichtbarer Name                                                                                                                                                                                                    |
| B5  | `index.html`                                                                                                                                                                                     | Seitentitel, Startbild: Logo und Schriftzug (das Skript vergleicht ohne Zeilenumbrüche, weil Prettier beim Commit umbricht)                                                                                        |
| B6  | `src/platform/locales/*.json` (alle Sprachen)                                                                                                                                                    | Name in Fenstertitel, Menüs, Über-Dialog, Update-Meldungen; Copyright-Zeile um „KsCode © 2026 INOVANET“ ergänzt                                                                                                    |
| B7  | `src/platform/locales/text/*.json`                                                                                                                                                               | Eintrag „Welcome to KsCode“ statt „Welcome to OpenIDEA“                                                                                                                                                            |
| B8  | Tests: `src/workbench/TitleBar.test.tsx`, `lightEdit.test.tsx`, `src/features/welcome/welcome.test.tsx`, `src/features/app/__tests__/shell.test.tsx`, `src/platform/locales/textCatalog.test.ts` | erwarten „KsCode“; „KsCode“ als nicht zu übersetzender Produktname                                                                                                                                                 |
| B9  | `public/boot.js`, `src/platform/boot.test.ts`                                                                                                                                                    | Startfehler-Seite („KsCode could not start“, alle Texte dort)                                                                                                                                                      |

Bewusst weiter „OpenIDEA“: Hinweistexte, Fehlermeldungen, Speicheranzeige – weniger Konflikte, kein Funktionsunterschied.

## C. Funktionen und Fehlerbehebungen

| #   | Dateien                                                                                                                                                                                                                                                          | Anpassung                                                                                                                                                                                                                                                                     | Upstream-PR?       |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------ |
| C1  | `src/features/settings/pages/deploymentModel.ts` (`remoteRootPath`, `joinRemoteRoot`, `folderWithin`), `DeploymentBody.tsx` (MappingsTab), `deploymentModel.test.ts`                                                                                             | **Root path „/“**: blieb nach dem Kürzen leer, der Ordner-Knopf am Deployment-Pfad war gesperrt („Set an absolute root path first“). Jetzt bleibt „/“ die Wurzel.                                                                                                             | ja, Fehlerbehebung |
| C2  | `src/features/deployment/model.ts` (`mappingRole`, `mappedLocal`, `foldersTowardMappings`), `remoteHost.ts` (`revealMappings`), `RemoteHostView.tsx` (`rowClassName`, `getDetail`), `Deployment.module.css` (`.mappedFolder`, `.towardMapping`), `model.test.ts` | **Remote Host zeigt den Projektpfad** wie PhpStorm: zugeordneter Ordner grün hinterlegt mit „↔ lokaler Ordner“, Weg dorthin grün, beim ersten Öffnen bis dorthin aufgeklappt.                                                                                                 | ja, Funktion       |
| C3  | `crates/ide-language/src/lib.rs` (`IndentConfig`), Test `crates/ide-language/tests/indent_json.rs`                                                                                                                                                               | Fehler des Originals: `IndentConfig` schreibt `tabSize`, liest aber nur `tab-size`. Der Abgleich der Plugin-Sprachen mit dem Server eines Remote-Fensters scheiterte daran („missing field tab-size“, TYPO3-Plugin). Liest jetzt beides (`alias`).                            | ja                 |
| C4  | `src/features/app/windows.ts` (`file.openProjectPath`), Test in `__tests__/windows.test.ts`                                                                                                                                                                      | `open-project` eines Plugins darf einen Remote-Ort (`ssh://<Verbindung>/<Pfad>`) nennen, wie Open Recent. Das Plugin muss so nicht mehr auf `file.openRecentProject` warten (lief in die 5-s-Grenze, wenn das Fenster umschaltet oder nach Vertrauen fragt).                  | ja                 |
| C5  | `src/features/plugins/pluginIcon.ts` (`standalone` exportiert), `uiPoints.tsx` (Fenster- und Datei-Symbole), Test in `__tests__/pluginIcon.test.tsx`                                                                                                             | Fehler des Originals: Fenster- und Datei-Symbole von Plugins verloren die Angaben am `<svg>` (z. B. `stroke`) und waren dann unsichtbar; jetzt wie das Plugin-Symbol selbst über `standalone`.                                                                                | ja                 |
| C6  | `crates/ide-remote/src/service.rs` (`targets_covering`, `on_saved`, `on_deleted`), Test in `crates/ide-remote/tests/local.rs`                                                                                                                                    | Automatischer Upload an eine Standard-Gruppe nur noch an die Server, deren Zuordnung die Datei enthält (lokal geprüft). Vorher verband sich KsCode bei jedem Speichern mit allen Servern der Gruppe und fragte nach deren Passwort (Projekte mit Shopware- und TYPO3-Ordner). | ja                 |

## Tests vor jedem Release

```sh
pnpm install --frozen-lockfile
pnpm exec vitest run src/features/deployment src/features/settings/pages src/workbench src/features/welcome src/features/app src/platform/locales
pnpm exec tsc --noEmit
cargo test -p ide-tools server       # Server-URLs
cargo test -p ide-language --test indent_json
cargo test -p ide-remote --test local automatic_upload
```

## Release

`git tag v<version> && git push origin v<version>` → Workflow „KsCode release“ (ca. 50 Min.).
Secrets `TAURI_SIGNING_PRIVATE_KEY` und `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` müssen im Repo stehen
(Schlüssel: `~/.config/kscode/` auf Kevins Laptop – gesichert halten).
