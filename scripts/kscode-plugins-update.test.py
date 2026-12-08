"""Tests of kscode-plugins-update (KsCode C24): python3 scripts/kscode-plugins-update.test.py"""

import contextlib
import importlib.machinery
import importlib.util
import io
import json
import os
import tempfile
import unittest
import zipfile
from unittest import mock

HERE = os.path.dirname(os.path.abspath(__file__))
_loader = importlib.machinery.SourceFileLoader("kscode_plugins_update", os.path.join(HERE, "kscode-plugins-update"))
_spec = importlib.util.spec_from_loader(_loader.name, _loader)
updater = importlib.util.module_from_spec(_spec)
_loader.exec_module(updater)


def manifest(pid, version):
    return f'id = "{pid}"\nname = "{pid}"\nversion = "{version}"\n\n[engines]\nopenidea = "^1.4"\n'


class Case(unittest.TestCase):
    def setUp(self):
        self._tmp = tempfile.TemporaryDirectory()
        root = self._tmp.name
        self.folder = os.path.join(root, "server")
        self.data = os.path.join(root, "data")
        os.makedirs(self.folder)
        env = {"KSCODE_PLUGINS_SSH": "", "KSCODE_PLUGINS_DIR": self.folder, "XDG_DATA_HOME": self.data}
        self.cfg = updater.Config(env)

    def tearDown(self):
        self._tmp.cleanup()

    def publish(self, pid, version, files=None, name=None, holds=None):
        path = os.path.join(self.folder, name or f"{pid}-{version}.oiplugin")
        with zipfile.ZipFile(path, "w") as z:
            z.writestr("plugin.toml", manifest(*(holds or (pid, version))))
            z.writestr("dist/plugin.wasm", f"wasm {version}")
            for rel, text in (files or {}).items():
                z.writestr(rel, text)
        return path

    def run_updater(self, **kw):
        out, err = io.StringIO(), io.StringIO()
        with contextlib.redirect_stdout(out), contextlib.redirect_stderr(err):
            code = updater.run(self.cfg, **kw)
        return code, out.getvalue(), err.getvalue()

    def copy(self, pid):
        return os.path.join(self.cfg.home, pid)

    def installed_version(self, pid):
        return updater.manifest_fields(os.path.join(self.copy(pid), "plugin.toml")).get("version")

    def links(self):
        with open(self.cfg.links) as f:
            return json.load(f)["paths"]


class Updates(Case):
    def test_a_first_run_installs_and_links_every_plugin_and_keeps_other_links(self):
        self.publish("inovanet.deploy", "0.7.3")
        self.publish("inovanet.typo3", "0.1.0")
        other = os.path.join(self.data, "elsewhere")
        os.makedirs(other)
        os.makedirs(os.path.dirname(self.cfg.links))
        with open(self.cfg.links, "w") as f:
            json.dump({"paths": [other, "/gone"], "keep": True}, f)

        code, out, _ = self.run_updater()

        self.assertEqual(code, 0)
        self.assertIn("inovanet.deploy 0.7.3 (new)", out)
        self.assertEqual(self.installed_version("inovanet.deploy"), "0.7.3")
        self.assertEqual(self.links(), [other, self.copy("inovanet.deploy"), self.copy("inovanet.typo3")])
        with open(self.cfg.links) as f:
            self.assertTrue(json.load(f)["keep"])

    def test_an_installed_version_is_not_downloaded_again(self):
        package = self.publish("inovanet.deploy", "0.7.3")
        self.run_updater()
        with open(package, "wb") as f:
            f.write(b"not a zip: downloading it would fail")
        links_before = os.stat(self.cfg.links).st_mtime_ns

        code, out, err = self.run_updater()

        self.assertEqual((code, err), (0, ""))
        self.assertIn("up to date: inovanet.deploy 0.7.3", out)
        self.assertEqual(os.stat(self.cfg.links).st_mtime_ns, links_before)

    def test_a_new_version_replaces_the_files_in_the_folder_kscode_watches(self):
        old = self.publish("inovanet.deploy", "0.7.3", {"icons/old.svg": "<svg/>"})
        self.run_updater()
        folder = os.stat(self.copy("inovanet.deploy")).st_ino
        os.makedirs(os.path.join(self.folder, "alt"))
        os.rename(old, os.path.join(self.folder, "alt", os.path.basename(old)))
        self.publish("inovanet.deploy", "0.7.4", {"icons/new.svg": "<svg/>"})

        code, out, _ = self.run_updater()

        self.assertEqual(code, 0)
        self.assertIn("inovanet.deploy 0.7.4 (was 0.7.3)", out)
        copy = self.copy("inovanet.deploy")
        self.assertEqual(os.stat(copy).st_ino, folder)
        self.assertEqual(self.installed_version("inovanet.deploy"), "0.7.4")
        self.assertEqual(sorted(updater.files_under(copy)), ["dist/plugin.wasm", "icons/new.svg", "plugin.toml"])
        with open(os.path.join(copy, "dist", "plugin.wasm")) as f:
            self.assertEqual(f.read(), "wasm 0.7.4")
        self.assertEqual(self.links(), [copy])
        self.assertEqual([n for n in os.listdir(self.cfg.home) if n.startswith(".") and n != ".update.lock"], [])

    def test_the_folder_decides_so_an_older_version_there_rolls_back(self):
        newer = self.publish("inovanet.deploy", "0.7.4")
        self.run_updater()
        os.remove(newer)
        self.publish("inovanet.deploy", "0.7.3")

        self.assertEqual(self.run_updater()[0], 0)
        self.assertEqual(self.installed_version("inovanet.deploy"), "0.7.3")

    def test_the_manifest_is_moved_in_last(self):
        self.publish("inovanet.deploy", "0.7.3", {"a.json": "{}", "z.json": "{}"})
        self.run_updater()
        os.remove(os.path.join(self.folder, "inovanet.deploy-0.7.3.oiplugin"))
        self.publish("inovanet.deploy", "0.7.4", {"a.json": "{}", "z.json": "{}"})
        moved = []
        real_replace = os.replace

        def recording(src, dst):
            moved.append(os.path.relpath(dst, self.copy("inovanet.deploy")))
            real_replace(src, dst)

        with mock.patch.object(updater.os, "replace", recording):
            self.run_updater()
        self.assertEqual(moved[-1], "plugin.toml")
        self.assertEqual(len(moved), 4)

    def test_a_plugin_linked_from_a_development_folder_is_left_alone(self):
        dev = os.path.join(self.data, "checkout")
        os.makedirs(dev)
        with open(os.path.join(dev, "plugin.toml"), "w") as f:
            f.write(manifest("inovanet.typo3", "0.2.0-dev"))
        os.makedirs(os.path.dirname(self.cfg.links))
        with open(self.cfg.links, "w") as f:
            json.dump({"paths": [dev]}, f)
        self.publish("inovanet.typo3", "0.1.0")

        code, out, _ = self.run_updater()

        self.assertEqual(code, 0)
        self.assertIn("development folder", out)
        self.assertFalse(os.path.exists(self.copy("inovanet.typo3")))
        self.assertEqual(self.links(), [dev])


class Packages(Case):
    def test_the_newest_package_of_a_plugin_wins(self):
        names = [
            "inovanet.deploy-0.7.3.oiplugin",
            "inovanet.deploy-0.10.0-beta.1.oiplugin",
            "inovanet.deploy-0.9.9.oiplugin",
            "my-plugin-1.2.0.oiplugin",
            "LIESMICH.oiplugin",
        ]
        with contextlib.redirect_stderr(io.StringIO()) as err:
            packages = updater.newest(names)
        self.assertEqual(
            packages,
            {
                "inovanet.deploy": ("0.10.0-beta.1", "inovanet.deploy-0.10.0-beta.1.oiplugin"),
                "my-plugin": ("1.2.0", "my-plugin-1.2.0.oiplugin"),
            },
        )
        self.assertIn("LIESMICH.oiplugin", err.getvalue())
        self.assertLess(updater.version_key("1.0.0-rc.1"), updater.version_key("1.0.0"))

    def test_a_package_holding_something_else_keeps_the_installed_copy(self):
        self.publish("inovanet.deploy", "0.7.3")
        self.run_updater()
        os.remove(os.path.join(self.folder, "inovanet.deploy-0.7.3.oiplugin"))
        self.publish("inovanet.deploy", "0.7.4", holds=("inovanet.other", "0.7.4"))

        code, _, err = self.run_updater()

        self.assertEqual(code, 1)
        self.assertIn("holds inovanet.other 0.7.4", err)
        self.assertEqual(self.installed_version("inovanet.deploy"), "0.7.3")
        self.assertEqual(self.links(), [self.copy("inovanet.deploy")])

    def test_a_package_with_paths_outside_its_folder_is_refused(self):
        path = self.publish("inovanet.deploy", "0.7.3")
        with zipfile.ZipFile(path, "a") as z:
            z.writestr("../escape.txt", "x")

        code, _, err = self.run_updater()

        self.assertEqual(code, 1)
        self.assertIn("unsafe path", err)
        self.assertFalse(os.path.exists(os.path.join(self.data, "escape.txt")))
        self.assertFalse(os.path.exists(self.copy("inovanet.deploy")))


class Offline(Case):
    def test_a_missing_folder_is_offline(self):
        os.rmdir(self.folder)
        code, _, err = self.run_updater()
        self.assertEqual(code, updater.OFFLINE)
        self.assertIn("plugins not checked", err)

    def test_an_unreachable_host_is_offline(self):
        self.cfg.ssh = "kscode-test-host.invalid"
        code, _, err = self.run_updater()
        self.assertEqual(code, updater.OFFLINE)
        self.assertIn("is not reachable", err)

    def test_a_second_run_waits_for_none(self):
        os.makedirs(self.cfg.home)
        with open(os.path.join(self.cfg.home, ".update.lock"), "w") as held:
            updater.fcntl.flock(held, updater.fcntl.LOCK_EX)
            code, out, _ = self.run_updater()
        self.assertEqual(code, 0)
        self.assertIn("Another plugin update is running", out)


if __name__ == "__main__":
    unittest.main()
