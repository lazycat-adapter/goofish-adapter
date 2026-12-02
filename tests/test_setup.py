import importlib.util
from pathlib import Path
import tempfile
import unittest

spec = importlib.util.spec_from_file_location("setup", Path(__file__).parents[1] / "content/runtime/setup.py")
runtime = importlib.util.module_from_spec(spec)
spec.loader.exec_module(runtime)


class SetupTest(unittest.TestCase):
    def test_first_start_and_upgrade(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            app, storage, release = [root / name for name in ("app", "var", "release")]
            app.mkdir()
            (release / "prompts").mkdir(parents=True)
            (release / "prompts/base_prompt.txt").write_text("initial")
            runtime.setup(app, storage, release)
            self.assertRegex((app / ".env").read_text(), r"^WEB_USERNAME=admin\nWEB_PASSWORD=[a-zA-Z0-9_-]{43}\n$")
            self.assertEqual((app / ".env").stat().st_mode & 0o777, 0o600)
            credential = "WEB_USERNAME=custom\nWEB_PASSWORD=existing-password\n"
            (storage / ".env").write_text(credential)
            (app / "prompts/base_prompt.txt").write_text("custom")
            (storage / "data/app.sqlite3").write_bytes(b"existing database")
            runtime.setup(app, storage, release)
            self.assertEqual((app / ".env").read_text(), credential)
            self.assertEqual((app / "prompts/base_prompt.txt").read_text(), "custom")
            self.assertEqual((app / "data/app.sqlite3").read_bytes(), b"existing database")
            for name in ("data", "state", "prompts", "logs", "images", "jsonl", "price_history", ".env", "config.json"):
                self.assertEqual((app / name).resolve(), storage / name)
