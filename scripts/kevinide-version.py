#!/usr/bin/env python3
"""KevinIDE: sets the version everywhere it lives, as upstream's release-prepare does.

    python3 scripts/kevinide-version.py 0.1.60-kevinide.1

Cargo.toml ([workspace.package]), package.json, src-tauri/tauri.conf.json and the workspace members
in Cargo.lock (packages without `source`). Then commit and tag `v<version>`.
"""

import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent

if len(sys.argv) != 2 or not re.fullmatch(r"\d+\.\d+\.\d+-kevinide\.\d+", sys.argv[1].lstrip("v")):
    sys.exit("usage: kevinide-version.py <openidea version>-kevinide.<n>, e.g. 0.1.60-kevinide.1")
new = sys.argv[1].lstrip("v")

cargo = ROOT / "Cargo.toml"
lines = cargo.read_text().split("\n")
start = lines.index("[workspace.package]")
old = None
for i in range(start + 1, len(lines)):
    if lines[i].startswith("["):
        break
    m = re.fullmatch(r'version = "([^"]+)"', lines[i].strip())
    if m:
        old = m.group(1)
        lines[i] = lines[i].replace(old, new)
        break
if old is None:
    sys.exit("Cargo.toml: no version in [workspace.package]")
if old == new:
    sys.exit(f"already {new}")
cargo.write_text("\n".join(lines))

for rel in ("package.json", "src-tauri/tauri.conf.json"):
    path = ROOT / rel
    text = path.read_text()
    needle = f'"version": "{old}"'
    if text.count(needle) != 1:
        sys.exit(f"{rel}: expected one {needle}")
    path.write_text(text.replace(needle, f'"version": "{new}"', 1))

lock = ROOT / "Cargo.lock"
blocks = lock.read_text().split("\n[[package]]\n")
count = 0
for i in range(1, len(blocks)):
    if "source = " not in blocks[i] and f'\nversion = "{old}"\n' in "\n" + blocks[i]:
        blocks[i] = blocks[i].replace(f'version = "{old}"', f'version = "{new}"', 1)
        count += 1
lock.write_text("\n[[package]]\n".join(blocks))
print(f"{old} -> {new}: Cargo.toml, package.json, tauri.conf.json, Cargo.lock ({count} packages)")
print(f'next: git commit -am "chore(kevinide): v{new}" && git tag v{new}')
