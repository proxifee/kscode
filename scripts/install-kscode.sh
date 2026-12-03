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
#   4. INOVANET plugins: links the plugin packages from the dev server (KSCODE_PLUGINS_SSH)
# KsCode then updates itself (signed releases of the same repository).
#
# Options (environment): KSCODE_REPO (proxifee/kscode), KSCODE_BIN_DIR (~/.local/bin),
# KSCODE_PLUGINS_SSH (PHP-Entwicklung; empty: skip plugins),
# KSCODE_PLUGINS_DIR (/home/inovanet/code-server/PHP/.kscode-plugins), KSCODE_SKIP_SETTINGS=1.

set -euo pipefail

REPO="${KSCODE_REPO:-proxifee/kscode}"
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

# INOVANET plugins: unpacked into ~/.local/share/kscode-plugins and linked into KsCode
if [ -n "$PLUGINS_SSH" ]; then
  plugin_home="$DATA_HOME/kscode-plugins"
  if ssh -o BatchMode=yes -o ConnectTimeout=8 "$PLUGINS_SSH" "ls $PLUGINS_DIR/*.oiplugin" >"$tmp/plugins.txt" 2>/dev/null; then
    mkdir -p "$plugin_home" "$DATA_HOME/$APP_ID/plugins"
    while read -r remote; do
      [ -n "$remote" ] || continue
      name="$(basename "$remote" .oiplugin)"
      scp -q -o BatchMode=yes "$PLUGINS_SSH:$remote" "$tmp/$name.oiplugin"
      rm -rf "${plugin_home:?}/$name.tmp"
      python3 -c 'import sys, zipfile; zipfile.ZipFile(sys.argv[1]).extractall(sys.argv[2])' "$tmp/$name.oiplugin" "$plugin_home/$name.tmp"
      id="${name%-*}"                     # <id>-<version>
      rm -rf "${plugin_home:?}/$id"
      mv "$plugin_home/$name.tmp" "$plugin_home/$id"
      echo "$plugin_home/$id"
    done <"$tmp/plugins.txt" >"$tmp/linked.txt"
    python3 - "$DATA_HOME/$APP_ID/plugins/links.json" "$tmp/linked.txt" <<'PY'
import json, os, sys
path, linked = sys.argv[1], [l.strip() for l in open(sys.argv[2]) if l.strip()]
try:
    data = json.load(open(path))
except (OSError, ValueError):
    data = {}
paths = [p for p in data.get("paths", []) if os.path.isdir(p)]
for p in linked:
    if p not in paths:
        paths.append(p)
data["paths"] = paths
json.dump(data, open(path, "w"), indent=2)
print("\n".join(f"    {os.path.basename(p)}" for p in linked))
PY
    say "INOVANET plugins linked – KsCode asks once for their permissions (Settings › Plugins)"
  else
    warn "No INOVANET plugins from $PLUGINS_SSH:$PLUGINS_DIR (no SSH access or folder empty) – skipped."
  fi
fi

case ":$PATH:" in *":$BIN_DIR:"*) ;; *) warn "$BIN_DIR is not in PATH – start KsCode from the start menu or $BIN_DIR/kscode." ;; esac
say "Done: KsCode $version. Remote projects install KsCode's server on the host by themselves."
