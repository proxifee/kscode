#!/usr/bin/env bash
# KsCode for INOVANET – install or reinstall on a Linux PC (x86_64).
#
#   curl -fsSL https://raw.githubusercontent.com/proxifee/kscode/kscode/scripts/install-kscode.sh | bash
#
# What it does, for the current user only (no root):
#   1. downloads the latest KsCode AppImage from https://github.com/proxifee/kscode/releases and
#      checks it against the checksum GitHub publishes for the file
#   2. installs it as ~/.local/bin/kscode with a start menu entry and icon
#   3. first install only: takes over OpenIDEA's settings (SSH connections, keymap, theme …)
#   4. INOVANET plugins: installs kscode-plugins-update, which links the plugin packages from the
#      dev server (KSCODE_PLUGINS_SSH), runs it, and sets up a systemd user timer that runs it
#      hourly, so new plugin versions arrive by themselves
# KsCode then updates itself (signed releases of the same repository).
#
# Options (environment): KSCODE_REPO (proxifee/kscode), KSCODE_BRANCH (kscode: where
# kscode-plugins-update comes from), KSCODE_BIN_DIR (~/.local/bin),
# KSCODE_PLUGINS_SSH (PHP-Entwicklung; empty: skip plugins),
# KSCODE_PLUGINS_DIR (/home/inovanet/code-server/PHP/.kscode-plugins), KSCODE_SKIP_SETTINGS=1,
# KSCODE_NO_TIMER=1 (no hourly plugin updates).

set -euo pipefail

REPO="${KSCODE_REPO:-proxifee/kscode}"
BRANCH="${KSCODE_BRANCH:-kscode}"
BIN_DIR="${KSCODE_BIN_DIR:-$HOME/.local/bin}"
DATA_HOME="${XDG_DATA_HOME:-$HOME/.local/share}"
CONFIG_HOME="${XDG_CONFIG_HOME:-$HOME/.config}"
APP_ID="de.inovanet.kscode"
PLUGINS_SSH="${KSCODE_PLUGINS_SSH-PHP-Entwicklung}"
PLUGINS_DIR="${KSCODE_PLUGINS_DIR:-/home/inovanet/code-server/PHP/.kscode-plugins}"

say() { printf '\033[1m==> %s\033[0m\n' "$*"; }
warn() { printf '\033[33m!   %s\033[0m\n' "$*" >&2; }
die() { printf '\033[31mx   %s\033[0m\n' "$*" >&2; exit 1; }

[ "$(uname -s)" = Linux ] || die "KsCode is built for Linux only."
[ "$(uname -m)" = x86_64 ] || die "KsCode is built for x86_64 only (this is $(uname -m))."
for tool in curl python3 sha256sum; do command -v "$tool" >/dev/null || die "$tool is missing."; done

# AppImages need FUSE 2 (libfuse.so.2). KsCode's self-update replaces the AppImage file, so it is
# not unpacked instead.
has_fuse2() {
  local d cache
  for d in /usr/lib /usr/lib64 /lib /lib64 /usr/lib/x86_64-linux-gnu /lib/x86_64-linux-gnu; do
    [ -e "$d/libfuse.so.2" ] && return 0
  done
  # no pipe into `grep -q`: with pipefail, ldconfig's SIGPIPE would turn a match into "missing";
  # Debian keeps ldconfig in /sbin, outside a user's PATH
  cache="$({ ldconfig -p || /sbin/ldconfig -p || /usr/sbin/ldconfig -p; } 2>/dev/null || true)"
  grep -q 'libfuse\.so\.2' <<<"$cache"
}
if ! has_fuse2; then
  warn "FUSE 2 (libfuse.so.2) is missing – AppImages can't start without it. Install it, then run this again:"
  warn "  Manjaro/Arch: sudo pacman -S fuse2     Ubuntu/Debian: sudo apt install libfuse2t64 (older: libfuse2)"
  exit 1
fi

say "Looking up the latest KsCode release of $REPO"
release_json="$(curl -fsSL -H 'Accept: application/vnd.github+json' "https://api.github.com/repos/$REPO/releases/latest")"
read -r version url digest < <(python3 -c '
import json, sys
r = json.load(sys.stdin)
for a in r.get("assets", []):
    if a["name"].endswith("_amd64.AppImage"):
        print(r["tag_name"], a["browser_download_url"], a.get("digest") or "-")
        break
else:
    sys.exit("no AppImage in the latest release")
' <<<"$release_json")

tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
say "Downloading KsCode $version"
curl -fL --progress-bar -o "$tmp/kscode.AppImage" "$url"
if [ "$digest" != "-" ]; then
  expected="${digest#sha256:}"
  actual="$(sha256sum "$tmp/kscode.AppImage" | cut -d' ' -f1)"
  [ "$expected" = "$actual" ] || die "checksum mismatch (expected $expected, got $actual) – download not installed."
  say "Checksum ok"
else
  warn "GitHub gave no checksum for the file – installed without checking it."
fi

mkdir -p "$BIN_DIR"
install -m 0755 "$tmp/kscode.AppImage" "$BIN_DIR/kscode"
say "Installed $BIN_DIR/kscode"

# start menu entry + icon
icon_dir="$DATA_HOME/icons/hicolor/256x256/apps"
mkdir -p "$icon_dir" "$DATA_HOME/applications"
curl -fsSL -o "$icon_dir/kscode.png" "https://raw.githubusercontent.com/$REPO/$version/src-tauri/icons/128x128@2x.png" ||
  warn "icon not downloaded (the start menu shows a generic one)"
cat >"$DATA_HOME/applications/kscode.desktop" <<EOF
[Desktop Entry]
Type=Application
Name=KsCode
GenericName=IDE
Comment=INOVANET build of OpenIDEA
Exec=$BIN_DIR/kscode %F
Icon=kscode
Terminal=false
Categories=Development;IDE;
StartupWMClass=kscode
EOF
command -v update-desktop-database >/dev/null && update-desktop-database "$DATA_HOME/applications" >/dev/null 2>&1 || true
command -v gtk-update-icon-cache >/dev/null && gtk-update-icon-cache -q "$DATA_HOME/icons/hicolor" >/dev/null 2>&1 || true
say "Start menu entry: KsCode"

# first install: OpenIDEA's settings (saved passwords are shared through the keyring already)
target_config="$CONFIG_HOME/$APP_ID"
source_config="$CONFIG_HOME/ai.l0ng.openidea"
if [ "${KSCODE_SKIP_SETTINGS:-}" != 1 ] && [ ! -e "$target_config" ] && [ -d "$source_config" ]; then
  mkdir -p "$target_config"
  cp -a "$source_config/." "$target_config/"
  rm -f "$target_config"/.window-state.json "$target_config"/.window-groups.json* 2>/dev/null || true
  say "Took over OpenIDEA's settings ($source_config)"
fi

# INOVANET plugins: kscode-plugins-update unpacks them into ~/.local/share/kscode-plugins and links
# them into KsCode; the timer runs it hourly, and a running KsCode reloads a plugin it updated
if [ -n "$PLUGINS_SSH" ]; then
  updater="$BIN_DIR/kscode-plugins-update"
  # next to this script when run from a checkout, else from the branch the script comes from
  here="${BASH_SOURCE[0]:-}"
  if [ -n "$here" ] && [ -f "$here" ] && [ -f "$(dirname -- "$here")/kscode-plugins-update" ]; then
    cp "$(dirname -- "$here")/kscode-plugins-update" "$tmp/kscode-plugins-update"
  else
    curl -fsSL -o "$tmp/kscode-plugins-update" "https://raw.githubusercontent.com/$REPO/$BRANCH/scripts/kscode-plugins-update" ||
      die "kscode-plugins-update not downloaded from $REPO ($BRANCH)."
  fi
  install -m 0755 "$tmp/kscode-plugins-update" "$updater"

  status=0
  KSCODE_PLUGINS_SSH="$PLUGINS_SSH" KSCODE_PLUGINS_DIR="$PLUGINS_DIR" XDG_DATA_HOME="$DATA_HOME" "$updater" || status=$?
  case "$status" in
    0) say "INOVANET plugins linked – KsCode asks once for their permissions (Settings › Plugins)" ;;
    2) warn "No INOVANET plugins from $PLUGINS_SSH:$PLUGINS_DIR (no SSH access or folder missing) – skipped." ;;
    *) warn "Not every INOVANET plugin was installed (see above)." ;;
  esac

  # hourly updates: a systemd user timer (2 minutes after login, then every hour)
  if [ "${KSCODE_NO_TIMER:-}" = 1 ]; then
    :
  elif command -v systemctl >/dev/null && systemctl --user show-environment >/dev/null 2>&1; then
    unit_dir="$CONFIG_HOME/systemd/user"
    mkdir -p "$unit_dir"
    cat >"$unit_dir/kscode-plugins-update.service" <<EOF
[Unit]
Description=KsCode: update the INOVANET plugins from $PLUGINS_SSH

[Service]
Type=oneshot
Environment="KSCODE_PLUGINS_SSH=$PLUGINS_SSH" "KSCODE_PLUGINS_DIR=$PLUGINS_DIR" "XDG_DATA_HOME=$DATA_HOME"
ExecStart="$updater" --notify
# 2: the dev server is not reachable (offline) – the next run tries again
SuccessExitStatus=2
EOF
    cat >"$unit_dir/kscode-plugins-update.timer" <<'EOF'
[Unit]
Description=KsCode: update the INOVANET plugins every hour

[Timer]
OnStartupSec=2min
OnUnitActiveSec=1h
RandomizedDelaySec=5min

[Install]
WantedBy=timers.target
EOF
    if systemctl --user daemon-reload && systemctl --user enable --now kscode-plugins-update.timer >/dev/null 2>&1; then
      say "Plugin updates: every hour by themselves (kscode-plugins-update.timer); at once: kscode-plugins-update"
    else
      warn "The hourly plugin update timer could not be started – run kscode-plugins-update for new plugin versions."
    fi
  else
    warn "No systemd user session – run kscode-plugins-update for new plugin versions."
  fi
fi

case ":$PATH:" in *":$BIN_DIR:"*) ;; *) warn "$BIN_DIR is not in PATH – start KsCode from the start menu or $BIN_DIR/kscode." ;; esac
say "Done: KsCode $version. Remote projects install KsCode's server on the host by themselves."
