"""Connect release files and preserve the writable layout used by store version 2.0.1."""
import os
from pathlib import Path
import secrets
import tempfile


def create_once(path, data):
    # Only publish a complete file, including when two starts overlap.
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as temp:
        tmp = Path(temp.name)
        try:
            temp.write(data)
            temp.flush()
            os.fsync(temp.fileno())
            try:
                os.link(tmp, path)
            except FileExistsError:
                pass
        finally:
            tmp.unlink(missing_ok=True)


def link(app_path, target):
    if app_path.is_symlink() and app_path.readlink() == target:
        return
    if app_path.is_dir() and not app_path.is_symlink():
        # The base image provides empty working directories.
        app_path.rmdir()
    if app_path.is_symlink():
        app_path.unlink()
    app_path.symlink_to(target)


def setup(app, storage, release):
    storage.mkdir(parents=True, exist_ok=True)
    for name in ("data", "state", "prompts", "logs", "images", "jsonl", "price_history"):
        directory = storage / name
        directory.mkdir(exist_ok=True)
        link(app / name, directory)
    for prompt in (release / "prompts").iterdir():
        if prompt.is_file() and not (storage / "prompts" / prompt.name).exists():
            create_once(storage / "prompts" / prompt.name, prompt.read_bytes())
    env = storage / ".env"
    if not env.exists():
        password = secrets.token_urlsafe(32)
        create_once(env, f"WEB_USERNAME=admin\nWEB_PASSWORD={password}\n".encode())
    config = storage / "config.json"
    if not config.exists():
        create_once(config, b"[]\n")
    link(app / ".env", env)
    link(app / "config.json", config)
    for name in ("dist", "src", "static", "config.json.example", "spider_v2.py"):
        link(app / name, release / name)


if __name__ == "__main__":
    setup(Path("/app"), Path("/lzcapp/var"), Path("/lzcapp/pkg/content/upstream"))
