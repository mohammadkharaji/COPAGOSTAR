"""Client packaging and server activation for deploy.ps1. Standard library only."""
import ctypes
import hashlib
import json
import os
from pathlib import Path
import shutil
import signal
import subprocess
import sys
import tempfile
import time
from urllib.request import urlopen
import uuid
import zipfile

ROOT = Path("/opt/sr")
LOCK = Path("/tmp/sr-deploy.lock")
PATHS = {"backend": "backend/app", "frontend": "frontend/dist"}


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def files(folder):
    if not folder.is_dir() or folder.is_symlink():
        raise RuntimeError(f"Expected a real directory at {folder}")
    result = {}
    for path in sorted(folder.rglob("*")):
        if path.is_symlink():
            raise RuntimeError(f"Refusing to deploy across symlink {path}")
        if path.is_file() and "__pycache__" not in path.parts and path.suffix != ".pyc":
            result[path.relative_to(folder).as_posix()] = sha(path)
    return result


def fingerprint(mapping):
    return hashlib.sha256(json.dumps(mapping, sort_keys=True).encode()).hexdigest()


def snapshot(components):
    state = ROOT / ".deploy-state.json"
    return {
        "live": {key: files(ROOT / PATHS[key]) for key in components},
        "state": json.loads(state.read_bytes()) if state.exists() else {},
    }


def exchange(live, staged):
    # Linux renameat2(RENAME_EXCHANGE). Never fall back to a gap in the live path.
    libc = ctypes.CDLL(None, use_errno=True)
    if libc.renameat2(-100, os.fsencode(live), -100, os.fsencode(staged), 2):
        err = ctypes.get_errno()
        raise OSError(err, os.strerror(err), str(live))


def restart_and_check(frontend, backend=False):
    subprocess.run(["systemctl", "restart", "sr-api"], check=True, timeout=120)
    if backend:
        subprocess.run(["systemctl", "restart", "sr-sync"], check=False, timeout=60)
    for _ in range(10):
        time.sleep(2)
        try:
            with urlopen("http://127.0.0.1:8000/health/ready", timeout=5) as response:
                if response.status != 200 or response.geturl() != "http://127.0.0.1:8000/health/ready":
                    continue
            if frontend:
                with urlopen("http://127.0.0.1:8000/", timeout=5) as response:
                    if response.status != 200 or response.read() != (ROOT / PATHS["frontend"] / "index.html").read_bytes():
                        continue
            if subprocess.run(["systemctl", "is-active", "--quiet", "sr-api"], timeout=10).returncode == 0:
                return
        except OSError:
            continue
    raise RuntimeError("sr-api failed readiness or frontend check")


def activate(run, before, commit, deleted=()):
    components = before["live"]
    previous = {}
    state = before["state"].copy()
    LOCK.mkdir()
    try:
        (LOCK / "owner").write_text(run.name)
        if snapshot(components) != before:
            raise RuntimeError("Server changed during transfer")
        for key in components:
            staged = run / (key + ".ready")
            live = ROOT / PATHS[key]
            if key == "backend":
                shutil.copytree(live, staged, ignore=shutil.ignore_patterns("__pycache__", "*.pyc"))
                for name in deleted:
                    (staged / name).unlink()
            shutil.copytree(run / key, staged, dirs_exist_ok=True)
            if key == "frontend" and not (staged / "index.html").is_file():
                raise RuntimeError("Missing frontend entry point")
            # Upload scratch space is private. Activated files must be readable by sr and nginx.
            for path in [staged, *staged.rglob("*")]:
                if path.is_dir():
                    path.chmod(0o755)
                elif (run / key / path.relative_to(staged)).is_file():
                    path.chmod(0o644)
            state[key] = {"commit": commit, "digest": fingerprint(files(staged))}
        manifest = run / "state.json"
        manifest.write_text(json.dumps(state))
        if snapshot(components) != before:
            raise RuntimeError("Server changed during staging")
        try:
            for key in components:
                live = ROOT / PATHS[key]
                staged = run / (key + ".ready")
                exchange(live, staged)
                previous[live] = staged
            restart_and_check("frontend" in components, backend="backend" in components)
            manifest.replace(ROOT / ".deploy-state.json")
        except BaseException:
            if previous:
                failures = []
                for live, staged in reversed(list(previous.items())):
                    try:
                        exchange(live, staged)
                    except Exception as exc:
                        failures.append(str(exc))
                try:
                    restart_and_check("frontend" in components, backend="backend" in components)
                except Exception as exc:
                    failures.append(str(exc))
                if failures:
                    (run / "RECOVER").write_text(str(failures))
                    raise RuntimeError(f"Rollback failed. Inspect {run}: {failures}")
            raise
    finally:
        (LOCK / "owner").unlink(missing_ok=True)
        LOCK.rmdir()


def unpack(run, expected):
    archive = run / "payload.zip"
    if sha(archive) != expected:
        raise RuntimeError("Incomplete upload: checksum mismatch")
    with zipfile.ZipFile(archive) as z:
        z.extractall(run)
    data = json.loads((run / "manifest.json").read_bytes())
    activate(run, **data)


def git(*args):
    return subprocess.check_output(["git", *args]).decode().strip()


def known_version(path, current, base):
    # Only the last recorded commit may be overwritten on managed installations.
    revisions = [base["commit"]] if base else git("log", "--format=%H", "--", path).splitlines()
    for revision in revisions:
        obj = subprocess.run(["git", "show", f"{revision}:{path}"], stdout=subprocess.PIPE, stderr=subprocess.DEVNULL)
        if obj.returncode == 0:
            normalized = obj.stdout.replace(b"\r\n", b"\n")
            if any(hashlib.sha256(data).hexdigest() == current
                   for data in (normalized, normalized.replace(b"\n", b"\r\n"))):
                return True
    return False


def package(archive, before, commit, expected_frontend):
    deleted = []
    with zipfile.ZipFile(archive, "w", zipfile.ZIP_DEFLATED) as z:
        for key, live in before["live"].items():
            base = before["state"].get(key, {})
            folder = Path(PATHS[key])
            if base:
                subprocess.run(["git", "merge-base", "--is-ancestor", base["commit"], commit], check=True)
            if key == "frontend":
                if base and not live:
                    raise RuntimeError("Managed frontend was deleted. Restore or reconcile it before deploying.")
                digest = fingerprint(live)
                built = files(folder)
                if live and digest not in (base.get("digest"), fingerprint(built), expected_frontend):
                    raise RuntimeError(f"Unmanaged frontend. Review deployed changes and merge before retrying with -ExpectedFrontendHash {digest}")
                for name in built:
                    z.write(folder / name, f"{key}/{name}")
            else:
                tracked = set(git("ls-files", "--", PATHS[key]).splitlines())
                old = set()
                if base:
                    old = set(git("ls-tree", "-r", "--name-only", base["commit"], PATHS[key]).splitlines())
                unchanged = base.get("digest") == fingerprint(live)
                z.writestr("backend/", "")
                for path in sorted(tracked | old):
                    name = Path(path).relative_to(folder).as_posix()
                    current = live.get(name)
                    if current is None and path in old and path in tracked:
                        raise RuntimeError(f"Managed file was deleted on server: {path}")
                    if path in tracked and sha(Path(path)) == current:
                        continue
                    # The directory digest includes untracked files copied from the server.
                    # Those files were never owned by the previously deployed Git revision.
                    if current and base and path not in old:
                        raise RuntimeError(f"Unmerged server file conflicts with new tracked path: {path}")
                    if current and not unchanged and not known_version(path, current, base):
                        raise RuntimeError(f"Unmerged server change in {path}")
                    if path in tracked:
                        z.write(path, f"{key}/{name}")
                    elif current:
                        deleted.append(name)
        z.writestr("manifest.json", json.dumps(dict(before=before, commit=commit, deleted=deleted)))


def publish(host, port, key, components, commit, expected_frontend=""):
    remote = ROOT.as_posix() + "/.deploy-" + uuid.uuid4().hex
    opts = ["-i", key, "-o", "ConnectTimeout=8", "-o", "BatchMode=yes"]
    ssh = ["ssh", "-n", *opts, "-p", port, host]
    scp = ["scp", *opts, "-P", port]
    helper = Path(__file__).resolve()
    command = f"set -e; cd {remote}; echo '{sha(helper)}  deploy_release.py' | sha256sum -c --status; python3 deploy_release.py"
    subprocess.run([*ssh, f"mkdir -m 700 {remote}"], check=True)
    try:
        subprocess.run([*scp, str(helper), host + ":" + remote + "/"], check=True)
        before = json.loads(subprocess.check_output([*ssh, command + " snapshot " + components]))
        with tempfile.TemporaryDirectory() as tmp:
            archive = Path(tmp) / "payload.zip"
            package(archive, before, commit, expected_frontend)
            subprocess.run([*scp, str(archive), host + ":" + remote + "/"], check=True)
            if git("rev-parse", "HEAD") != commit or git("status", "--porcelain", "--untracked-files=no"):
                raise RuntimeError("Local source changed during deployment")
            subprocess.run([*ssh, command + " activate " + sha(archive)], check=True)
    finally:
        # An interrupted SSH session may still be completing activation or rollback.
        subprocess.run([*ssh, f"set -e; cd {remote}; if [ ! -f ACTIVE ] && [ ! -f RECOVER ]; then rm -rf -- {remote}; fi"], check=False)


if __name__ == "__main__":
    mode, *args = sys.argv[1:]
    if mode == "snapshot":
        print(json.dumps(snapshot(args[0].split(","))))
    elif mode == "activate":
        signal.signal(signal.SIGHUP, signal.SIG_IGN)
        run = Path.cwd()
        active = run / "ACTIVE"
        active.touch()
        try:
            unpack(run, args[0])
        finally:
            active.unlink()
    elif mode == "publish":
        publish(*args)
