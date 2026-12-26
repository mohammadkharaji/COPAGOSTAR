"""Run the actual backup shell body in a temporary filesystem with simulated services."""
from pathlib import Path
import os
import shutil
import subprocess
import tarfile

import pytest


@pytest.mark.parametrize("failure", ["", "copy", "compress", "restart", "ready"])
def test_backup_snapshot_restores_service_before_compression(tmp_path, failure):
    script = Path(__file__).resolve().parents[2] / "scripts" / "backup_server.ps1"
    body = script.read_text(encoding="utf-8").split("$RemoteScript = @'\n", 1)[1].split("\n'@", 1)[0]
    body = body.replace("__NAME__", "backup").replace("__DIR__", "backups").replace("__STOP__", "1")
    body = body.replace('-C / ', '-C root ').replace('[ -e "/$p" ]', '[ -e "root/$p" ]')
    for file in ("opt/sr/data/sales", "etc/sr/config", "etc/systemd/system/sr-api.service",
                 "etc/systemd/system/sr-sync.service"):
        target = tmp_path / "root" / file
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(b"snapshot value")
    fake = r"""
install() { mkdir -p "${@: -1}"; }
chmod() { :; }
flock() { return 0; }
curl() { if [[ "$FAIL" == ready ]]; then echo 503; else echo 200; fi; }
sleep() { :; }
systemctl() {
  case "$1" in
    is-active) [[ "$3" == sr-api || "$3" == postgresql ]] ;;
    stop) echo "stop $2" >> trace; [[ $# == 2 && "$2" == sr-api ]] ;;
    start) echo "start $2" >> trace
           [[ $# == 2 && "$2" == sr-api ]] || return 1
           echo live > root/opt/sr/data/sales
           [[ "$FAIL" != restart ]] ;;
  esac
}
su() { case "$*" in *psql*) echo 1 ;; *pg_dump*) echo "sample SQL dump";; esac; }
tar() { [[ "$FAIL" != copy ]] || return 1; command tar "$@"; }
gzip() { echo compress >> trace; [[ "$FAIL" != compress ]] || return 1; command gzip "$@"; }
"""
    bash = (str(Path(shutil.which("git")).parents[1] / "bin/bash.exe") if os.name == "nt"
            else shutil.which("bash"))
    result = subprocess.run([bash, "-c", fake + body], cwd=tmp_path, env={**os.environ, "FAIL": failure},
                            capture_output=True, text=True, timeout=30)
    assert (result.returncode != 0) == bool(failure), result.stderr
    trace = (tmp_path / "trace").read_text().splitlines()
    assert trace[:2] == ["stop sr-api", "start sr-api"]
    assert not list((tmp_path / "backups").glob(".snapshot.*"))
    archive = tmp_path / "backups/backup.tar.gz"
    assert archive.exists() == (not failure)
    if not failure:
        import gzip

        with tarfile.open(archive) as tar:
            assert tar.extractfile("opt/sr/data/sales").read() == b"snapshot value"
            for db in ("sr_club", "sr_auth"):
                dump = tar.extractfile(f"opt/sr/backups/pg/{db}_latest.sql.gz").read()
                assert gzip.decompress(dump).strip() == b"sample SQL dump"


@pytest.mark.parametrize("mode", ["success", "interrupted", "corrupt"])
def test_local_archive_published_after_verification(tmp_path, mode):
    import hashlib

    script = Path(__file__).resolve().parents[2] / "scripts" / "backup_server.ps1"
    payload = b"verified snapshot"
    (tmp_path / "source").write_bytes(payload)
    runner = tmp_path / "test.ps1"
    runner.write_text("""
param($BackupScript, $Digest, $Mode)
function ssh { $global:LASTEXITCODE = 0; Write-Output $Digest }
function scp {
  Copy-Item -LiteralPath source -Destination $args[-1]
  $global:LASTEXITCODE = [int]($Mode -eq 'interrupted')
}
& $BackupScript -Server fixture -KeyFile source -OutDir output
""", encoding="utf-8")
    digest = hashlib.sha256(payload).hexdigest() if mode != "corrupt" else "0" * 64
    shell = shutil.which("pwsh") or shutil.which("powershell")
    result = subprocess.run([shell, "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", str(runner),
                             str(script), digest, mode], cwd=tmp_path, capture_output=True, timeout=30)
    archives = list((tmp_path / "output").iterdir())
    if mode == "success":
        assert result.returncode == 0, result.stderr
        assert len(archives) == 2
        assert next(p for p in archives if p.suffix == ".gz").read_bytes() == payload
    else:
        assert result.returncode != 0
        assert archives == []
