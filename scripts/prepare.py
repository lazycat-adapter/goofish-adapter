"""Prepare the same app files as upstream Dockerfile.release from a pinned checkout."""
import hashlib
import os
from pathlib import Path
import shutil
import subprocess
import tempfile

ROOT = Path(__file__).resolve().parents[1]
# The published runtime was built from these inputs at 49fe2b3.
RUNTIME_INPUTS = {
    "Dockerfile.base": "802b916cbd787d6472014c2e1408e76931b41312e05df488ef974edde832a95d",
    "requirements-runtime.txt": "3dcbd1b45e737c1f246b09eb5a61d0a731f2c8b9c830003403ded7552bd74c27",
    "Dockerfile.release": "9fc5244d7a5d2bd67ab0b24131a5d64420a8db14c36a03555e05560cc30c5165",
}


def main():
    source = Path(os.environ["LAZYCAT_SOURCE_DIR"]).resolve()
    revision = os.environ["LAZYCAT_SOURCE_REVISION"]
    checkout = subprocess.check_output(["git", "-C", source, "rev-parse", "HEAD"], text=True).strip()
    if checkout != revision:
        raise SystemExit("Checkout does not match the selected release")
    for filename, expected in RUNTIME_INPUTS.items():
        if hashlib.sha256((source / filename).read_bytes()).hexdigest() != expected:
            raise SystemExit(f"Review the upstream runtime image and packaging inputs after changes to {filename}")
    with tempfile.TemporaryDirectory(dir=ROOT / "content") as temp:
        bundle = Path(temp) / "upstream"
        bundle.mkdir()
        ui = source / "web-ui"
        # The lock references two npm registries. Fetch from npm and retain integrity checks.
        subprocess.run(["npm", "ci", "--registry=https://registry.npmjs.org",
                        "--replace-registry-host=always", "--no-fund", "--no-audit"], cwd=ui, check=True)
        subprocess.run(["npm", "run", "build"], cwd=ui, check=True)
        for name in ("src", "static", "prompts", "dist"):
            shutil.copytree(source / name, bundle / name, ignore=shutil.ignore_patterns("__pycache__", "*.pyc"))
        for name in ("spider_v2.py", "config.json.example", "LICENSE"):
            shutil.copyfile(source / name, bundle / name)
        (bundle / "REVISION").write_text(revision + "\n")
        destination = ROOT / "content/upstream"
        if destination.exists():
            shutil.rmtree(destination)
        bundle.rename(destination)
    subprocess.run(["npm", "test"], cwd=ROOT, check=True)


if __name__ == "__main__":
    main()
