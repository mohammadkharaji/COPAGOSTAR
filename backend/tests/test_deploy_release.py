"""Offline deployment checks. No SSH, systemd or production paths."""
import importlib.util
import os
from pathlib import Path
import shutil

import pytest

SCRIPT = Path(__file__).resolve().parents[2] / "scripts" / "deploy_release.py"
spec = importlib.util.spec_from_file_location("release", SCRIPT)
release = importlib.util.module_from_spec(spec)
spec.loader.exec_module(release)


@pytest.fixture
def site(tmp_path, monkeypatch):
    monkeypatch.setattr(release, "ROOT", tmp_path)
    monkeypatch.setattr(release, "LOCK", tmp_path / "lock")
    for key, path in release.PATHS.items():
        live = tmp_path / path
        live.mkdir(parents=True)
        (live / "file").write_text("old")
        (live / "index.html").write_text("old")
        previous = live.with_suffix(".prev")
        previous.mkdir()
        (previous / "file").write_text("obsolete")

    def exchange(a, b):
        temp = a.with_suffix(".moving")
        a.rename(temp)
        b.rename(a)
        temp.rename(b)

    if os.name == "nt":
        monkeypatch.setattr(release, "exchange", exchange)
    monkeypatch.setattr(release, "restart_and_check", lambda frontend, backend=True: None)
    return tmp_path


def bundle(site, components):
    snapshot = release.snapshot(components)
    run = site / "run"
    run.mkdir()
    for name in components:
        folder = run / name
        folder.mkdir()
        (folder / "file").write_text("new")
        if name == "frontend":
            (folder / "index.html").write_text("new")
    return run, snapshot


@pytest.mark.parametrize("components", [["backend"], ["frontend"], ["backend", "frontend"]])
def test_rollback_only_this_run(site, monkeypatch, components):
    run, snapshot = bundle(site, components)
    calls = []

    def check(frontend, backend=True):
        calls.append((frontend, backend))
        if len(calls) == 1:
            raise RuntimeError("not ready")

    monkeypatch.setattr(release, "restart_and_check", check)
    with pytest.raises(RuntimeError, match="not ready"):
        release.activate(run, snapshot, "version")
    assert len(calls) == 2
    for path in release.PATHS.values():
        assert (site / path / "file").read_text() == "old"
        assert ((site / path).with_suffix(".prev") / "file").read_text() == "obsolete"
    assert not release.LOCK.exists()


def test_partial_swap(site, monkeypatch):
    run, snapshot = bundle(site, ["backend", "frontend"])
    original = release.exchange

    def fail_second(live, new):
        if live == site / "frontend/dist":
            raise OSError("disk error")
        original(live, new)

    monkeypatch.setattr(release, "exchange", fail_second)
    with pytest.raises(OSError, match="disk error"):
        release.activate(run, snapshot, "version")
    assert (site / "backend/app/file").read_text() == "old"


def test_concurrent_change_or_lock(site):
    run, snapshot = bundle(site, ["backend"])
    release.LOCK.mkdir()
    with pytest.raises(FileExistsError):
        release.activate(run, snapshot, "version")
    assert release.LOCK.exists()
    release.LOCK.rmdir()
    live = site / "backend/app/file"
    live.write_text("concurrent")
    with pytest.raises(RuntimeError, match="changed"):
        release.activate(run, snapshot, "version")
    assert live.read_text() == "concurrent"


def test_success_preserves_other_backend_files(site):
    run, snapshot = bundle(site, ["backend", "frontend"])
    release.activate(run, snapshot, "version")
    assert (site / "backend/app/index.html").read_text() == "old"
    assert (site / "backend/app/file").read_text() == "new"
    assert (site / "frontend/dist/index.html").read_text() == "new"
    assert not release.LOCK.exists()


def test_incomplete_transfer_rejected(site):
    run = site / "run"
    run.mkdir()
    (run / "payload.zip").write_bytes(b"partial")
    with pytest.raises(RuntimeError, match="checksum"):
        release.unpack(run, "expected")
    assert (site / "backend/app/file").read_text() == "old"


def test_round_trip_packages_only_changes_and_blocks_drift(site, tmp_path, monkeypatch):
    import subprocess
    import zipfile

    local = tmp_path / "repo"
    local.mkdir()
    monkeypatch.chdir(local)
    release.git("init", "-b", "main")
    for path in release.PATHS.values():
        shutil.copytree(site / path, local / path)
    release.git("add", "backend/app", "frontend/dist")
    release.git("-c", "user.name=Fixture", "-c", "user.email=f@example.test", "commit", "-m", "initial")
    (local / "backend/app/file").write_text("updated")
    (local / "frontend/dist/index.html").write_text("updated")
    release.git("add", "backend/app/file", "frontend/dist/index.html")
    release.git("-c", "user.name=Fixture", "-c", "user.email=f@example.test", "commit", "-m", "next")
    commit = release.git("rev-parse", "HEAD")
    before = release.snapshot(release.PATHS)
    run = site / "transfer"
    run.mkdir()
    archive = run / "payload.zip"
    with pytest.raises(RuntimeError, match="Unmanaged frontend"):
        release.package(archive, before, commit, "")
    release.package(archive, before, commit, release.fingerprint(before["live"]["frontend"]))
    with zipfile.ZipFile(archive) as payload:
        assert "backend/file" in payload.namelist()
        assert "backend/index.html" not in payload.namelist()
    release.unpack(run, release.sha(archive))
    assert (site / "frontend/dist/index.html").read_text() == "updated"
    assert (site / "backend/app/file").read_text() == "updated"
    (site / "backend/app/file").write_text("manual edit")
    with pytest.raises(RuntimeError, match="Unmerged"):
        release.package(archive, release.snapshot(["backend"]), commit, "")

    # Invoke only -DryRun inside this clean fixture. No remote commands may run.
    powershell = shutil.which("powershell") or shutil.which("pwsh")
    if powershell:
        (local / "scripts").mkdir()
        shutil.copy2(SCRIPT.with_name("deploy.ps1"), local / "scripts")
        release.git("add", "scripts/deploy.ps1")
        release.git("-c", "user.name=Fixture", "-c", "user.email=f@example.test", "commit", "-m", "script")
        result = subprocess.run([powershell, "-NoProfile", "-ExecutionPolicy", "Bypass", "-File",
                                 "scripts/deploy.ps1", "-BackendOnly", "-SkipTests", "-SkipFetch", "-DryRun"],
                                capture_output=True, text=True, timeout=30)
        assert result.returncode == 0, result.stdout + result.stderr
        assert "DRY RUN passed" in result.stdout


def test_rollback_recovery_failure_is_visible(site, monkeypatch):
    run, before = bundle(site, ["backend"])

    def unavailable(frontend, backend=True):
        raise RuntimeError("unavailable")

    monkeypatch.setattr(release, "restart_and_check", unavailable)
    with pytest.raises(RuntimeError, match="Rollback failed"):
        release.activate(run, before, "version")
    assert (run / "RECOVER").exists()
    assert not release.LOCK.exists()
    assert (site / "backend/app/file").read_text() == "old"


@pytest.mark.parametrize("component", ["backend", "frontend"])
def test_deleted_managed_files_block_deploy(site, monkeypatch, component):
    monkeypatch.chdir(site)
    monkeypatch.setattr(release.subprocess, "run", lambda *args, **kwargs: None)
    monkeypatch.setattr(release, "git", lambda *args: "backend/app/file")
    before = release.snapshot([component])
    before["state"][component] = {"commit": "previous", "digest": release.fingerprint(before["live"][component])}
    before["live"][component] = {}
    with pytest.raises(RuntimeError, match="deleted"):
        release.package(site / "bundle.zip", before, "new", "")


def test_untracked_server_file_cannot_be_overwritten_by_later_release(site, monkeypatch):
    monkeypatch.chdir(site)
    monkeypatch.setattr(release.subprocess, "run", lambda *args, **kwargs: None)
    monkeypatch.setattr(release, "git", lambda cmd, *args: "backend/app/file" if cmd == "ls-files" else "")
    before = release.snapshot(["backend"])
    before["state"]["backend"] = {"commit": "previous", "digest": release.fingerprint(before["live"]["backend"])}
    (site / "backend/app/file").write_text("new git file with the same name")
    with pytest.raises(RuntimeError, match="Unmerged"):
        release.package(site / "bundle.zip", before, "new", "")
