"""Verify the release assets, runtime and browser injects before creating the archive."""
from pathlib import Path
import re

import yaml

root = Path(__file__).resolve().parents[1]
manifest = yaml.safe_load((root / "lzc-manifest.yml").read_text())
recipe = yaml.safe_load((root / "lazycat-action.yml").read_text())
source = recipe["build"]["prepare"]["output_image"]
text = (root / "lzc-manifest.yml").read_text()
if "# upstream: " + source not in text:
    raise SystemExit("Packaged runtime must come from the digest checked in the update recipe")
if not re.fullmatch(r"registry\.lazycat\.cloud/[a-z0-9._/-]+(?::[0-9a-f]{16}|@sha256:[0-9a-f]{64})",
                    manifest["services"]["monitor"]["image"]):
    raise SystemExit("Package requires an official copied runtime")
build = yaml.safe_load((root / "lzc-build.yml").read_text())
if "deploy_params" in build or (root / "lzc-deploy-params.yml").exists():
    raise SystemExit("New deploy parameters pause upgrades from 2.0.1 before the service starts")
monitor = manifest["services"]["monitor"]
if "setup_script" in monitor and ("command" in monitor or "entrypoint" in monitor):
    raise SystemExit("LzcOS cannot combine setup_script with a service command or entrypoint")
content = root / "content"
if monitor.get("command") != "sh /lzcapp/pkg/content/runtime/start.sh" or not (content / "runtime/start.sh").is_file():
    raise SystemExit("Monitor must run the initializer before starting the release")
for inject in manifest["application"]["injects"]:
    for action in inject["do"]:
        asset = action["src"].removeprefix("file:///lzcapp/pkg/content/")
        if not (content / asset).is_file():
            raise SystemExit(f"Missing inject asset {asset}")
upstream = content / "upstream"
for name in ("dist/index.html", "src/app.py", "spider_v2.py", "prompts/base_prompt.txt", "LICENSE"):
    if not (upstream / name).is_file():
        raise SystemExit(f"Missing release file {name}")
if not re.fullmatch("[0-9a-f]{40}", (upstream / "REVISION").read_text().strip()):
    raise SystemExit("Missing immutable upstream source revision")
