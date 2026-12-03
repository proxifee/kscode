#!/usr/bin/env python3
"""KsCode: puts the name "KsCode" and its logo where OpenIDEA shows its own name.

Run it after moving the fork onto a new OpenIDEA release (see KSCODE.md):

    python3 scripts/kscode-rebrand.py          # apply
    python3 scripts/kscode-rebrand.py --check  # only report what is not rebranded yet

It is idempotent. When upstream moved or reworded one of the spots, it stops with the file and
the text it could not find, so the list below can be adapted. Product names in hints, error
messages and plugin-facing names (`openidea:plugin`, `.openidea/`, `openidea-server`) stay
OpenIDEA on purpose: fewer conflicts when updating, and the plugin API stays compatible.

What it does not touch (committed once, see KSCODE-CHANGES.md): tauri.conf.json, the icons,
the update/server URLs, the workflows.
"""

import json
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
NAME = "KsCode"
CHECK = "--check" in sys.argv
problems: list[str] = []
changed: list[str] = []

# (file, old, new): every occurrence of `old` becomes `new`; done when only `new` is left.
REPLACE = [
    ("src/workbench/TitleBar.tsx", 'const label = name ?? "OpenIDEA";', f'const label = name ?? "{NAME}";'),
    ("src/workbench/Workbench.tsx", "icons/source/openidea-mark.svg", "icons/source/kscode-mark.svg"),
    ("src/workbench/Workbench.tsx", "<span>OpenIDEA</span>", f"<span>{NAME}</span>"),
    ("src/workbench/Welcome.tsx", "<T>OpenIDEA</T>", f"<T>{NAME}</T>"),
    ("src/workbench/Welcome.tsx", 'title="Welcome to OpenIDEA"', f'title="Welcome to {NAME}"'),
    ("src/features/welcome/WelcomeView.tsx", "<T>OpenIDEA</T>", f"<T>{NAME}</T>"),
    ("src/features/welcome/ProjectsPage.tsx", "<T>Welcome to OpenIDEA</T>", f"<T>Welcome to {NAME}</T>"),
    ("src/features/app/AboutDialog.tsx", ">OpenIDEA {build?.version", f">{NAME} {{build?.version"),
    ("index.html", "<title>OpenIDEA</title>", f"<title>{NAME}</title>"),
    # start-up error page (every "OpenIDEA" there is shown text, in English and Chinese)
    ("public/boot.js", "OpenIDEA", NAME),
    ("src/platform/boot.test.ts", 'toContain("OpenIDEA could not start")', f'toContain("{NAME} could not start")'),
    ("src/platform/boot.test.ts", 'toContain("OpenIDEA 无法启动")', f'toContain("{NAME} 无法启动")'),
    # update notifications and the app menu name the product (keyed catalogs, B6)
    ("src/features/app/__tests__/updates.test.ts", "OpenIDEA", NAME),
    ("src/features/app/__tests__/menuBridge.test.ts", '"Quit OpenIDEA"', f'"Quit {NAME}"'),
    # tests that name the product
    ("src/workbench/TitleBar.test.tsx", '{ name: "OpenIDEA" }', f'{{ name: "{NAME}" }}'),
    ("src/workbench/lightEdit.test.tsx", '"Welcome to OpenIDEA"', f'"Welcome to {NAME}"'),
    ("src/features/welcome/welcome.test.tsx", 'getByText("OpenIDEA")', f'getByText("{NAME}")'),
    ("src/features/welcome/welcome.test.tsx", 'getByText("Welcome to OpenIDEA")', f'getByText("Welcome to {NAME}")'),
    ("src/features/app/__tests__/shell.test.tsx", 'windowTitle(null, null)).toBe("OpenIDEA")', f'windowTitle(null, null)).toBe("{NAME}")'),
    # product names the text catalogs don't translate
    ("src/platform/locales/textCatalog.test.ts", '  "OpenIDEA",\n', f'  "OpenIDEA",\n  "{NAME}",\n'),
]

SPLASH_LOGO = """<svg class="splash-logo" viewBox="22 24 56 56" aria-hidden="true">
        <rect x="22" y="26" width="56" height="52" rx="12" fill="#4B3FD1" />
        <rect x="27" y="26" width="46" height="42" rx="9" fill="#16142B" />
        <rect x="34.2" y="36" width="3.2" height="16.5" fill="#F4F2FF" />
        <path d="M37.4 46.2 L44.2 39.4 M38.8 44.6 L45 52.5" stroke="#F4F2FF" stroke-width="3.1" stroke-linecap="square" fill="none" />
        <path d="M57.8 42.6 H52.2 A2.65 2.65 0 0 0 52.2 47.9 H55.2 A2.65 2.65 0 0 1 55.2 53.2 H49.6" stroke="#F4F2FF" stroke-width="3" stroke-linecap="square" fill="none" />
        <rect x="61" y="50.7" width="6.6" height="2.5" fill="#FFB020" />
      </svg>"""

SPLASH_WORDMARK = f"""<!-- KsCode: the wordmark as text (no outlines of the name in Inter at hand); same box as upstream's. -->
      <svg class="splash-wordmark" viewBox="0 -1984 9994 2478" role="img" aria-label="{NAME}">
        <text x="4997" y="0" text-anchor="middle" fill="currentColor" font-family="Inter, 'Noto Sans', system-ui, sans-serif" font-weight="500" font-size="2100">{NAME}</text>
      </svg>"""


def write(path: pathlib.Path, text: str, before: str) -> None:
    if text == before:
        return
    changed.append(str(path.relative_to(ROOT)))
    if not CHECK:
        path.write_text(text)


def replace_all() -> None:
    for rel, old, new in REPLACE:
        path = ROOT / rel
        text = path.read_text()
        if new in text and (old not in text or old in new):
            continue  # done (also when the new text contains the old one)
        if old in text:
            write(path, text.replace(old, new), text)
        else:
            problems.append(f"{rel}: neither {old!r} nor {new!r} found")


def same_markup(a: str, b: str) -> bool:
    """Equal apart from layout: the pre-commit hook's prettier rewraps the splash svgs."""
    norm = lambda s: re.sub(r"\s*(/?>)", r"\1", re.sub(r"\s+", " ", s)).replace("> ", ">").replace(" <", "<")
    return norm(a) == norm(b)


def splash() -> None:
    path = ROOT / "index.html"
    text = path.read_text()
    before = text
    logo = re.search(r'<svg class="splash-logo".*?</svg>', text, re.S)
    if not logo:
        problems.append("index.html: splash logo not found")
    elif not same_markup(logo.group(0), SPLASH_LOGO):
        text = text[: logo.start()] + SPLASH_LOGO + text[logo.end() :]
    word = re.search(r'(<!--[^>]*?-->\s*)?<svg class="splash-wordmark".*?</svg>', text, re.S)
    if not word:
        problems.append("index.html: splash wordmark not found")
    elif not same_markup(word.group(0), SPLASH_WORDMARK):
        text = text[: word.start()] + SPLASH_WORDMARK + text[word.end() :]
    write(path, text, before)


# One `"key": "value"` per line in the catalogs: edited line by line to keep their layout.
LINE = re.compile(r'^(\s*)("(?:[^"\\]|\\.)*")(\s*:\s*)("(?:[^"\\]|\\.)*")(,?)\s*$')


def keyed_catalogs() -> None:
    """Message catalogs (`app.title.default` …): the product name in every value."""
    for path in sorted((ROOT / "src/platform/locales").glob("*.json")):
        text = path.read_text()
        out = []
        for line in text.split("\n"):
            m = LINE.match(line)
            if m and "OpenIDEA" in m.group(4):
                key = json.loads(m.group(2))
                value = json.loads(m.group(4))
                if key == "app.about.copyright":
                    # keep the upstream copyright, add ours
                    if NAME not in value:
                        value = f"{value} · {NAME} © 2026 INOVANET"
                else:
                    value = value.replace("OpenIDEA", NAME)
                line = f"{m.group(1)}{m.group(2)}{m.group(3)}{json.dumps(value, ensure_ascii=False)}{m.group(5)}"
            out.append(line)
        write(path, "\n".join(out), text)


def text_catalogs() -> None:
    """Text catalogs keyed by the English source: the entries of the texts renamed above."""
    renamed = {"Welcome to OpenIDEA": f"Welcome to {NAME}", "OpenIDEA": NAME, "OpenIDEA could not start": f"{NAME} could not start"}
    for path in sorted((ROOT / "src/platform/locales/text").glob("*.json")):
        text = path.read_text()
        out = []
        for line in text.split("\n"):
            m = LINE.match(line)
            if m and json.loads(m.group(2)) in renamed:
                key = renamed[json.loads(m.group(2))]
                value = json.loads(m.group(4)).replace("OpenIDEA", NAME)
                line = f"{m.group(1)}{json.dumps(key, ensure_ascii=False)}{m.group(3)}{json.dumps(value, ensure_ascii=False)}{m.group(5)}"
            out.append(line)
        write(path, "\n".join(out), text)


replace_all()
splash()
keyed_catalogs()
text_catalogs()

for p in problems:
    print(f"PROBLEM {p}", file=sys.stderr)
print(("would change: " if CHECK else "changed: ") + (", ".join(changed) if changed else "nothing (already rebranded)"))
sys.exit(1 if problems or (CHECK and changed) else 0)
