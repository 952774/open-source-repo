"""创建安卓端 GitHub Release 并上传 Release APK + latest-android.json。

适配桌面端 scripts/publish_release.py：
- tag 用 android-vX.Y.Z（与桌面端 v* 隔离）
- 同名 Release 已存在时先删后重建（便于重发）
- 资产：APK + latest-android.json（安卓端不需要 Tauri 的 .sig）

用法：
    python scripts/publish_release.py --version 1.0.0 --notes-file RELEASE_NOTES_1.0.0.md
"""
import argparse
import json
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_REPO = "952774/open-source-repo"


def api(url, token, data=None, method="GET", raw=None, ctype=None):
    headers = {"Authorization": f"Bearer {token}", "User-Agent": "toolark-android"}
    if data is not None or ctype:
        headers["Accept"] = "application/vnd.github+json"
    if ctype:
        headers["Content-Type"] = ctype
    body = raw if raw is not None else (json.dumps(data).encode() if data is not None else None)
    req = urllib.request.Request(url, data=body, headers=headers, method=method)
    with urllib.request.urlopen(req, timeout=180) as resp:
        content = resp.read()
    return json.loads(content) if content else {}


def main():
    ap = argparse.ArgumentParser(description="发布 ToolArk Android Release")
    ap.add_argument("--version", required=True)
    ap.add_argument("--notes-file", default="")
    ap.add_argument("--notes", default="")
    ap.add_argument("--repo", default=DEFAULT_REPO)
    ap.add_argument("--tag-prefix", default="android-v")
    args = ap.parse_args()

    token = (ROOT / ".github-token").read_text(encoding="utf-8").strip() if (ROOT / ".github-token").exists() else ""
    if not token:
        token_file = Path("E:/AI/2026-11-24-14-10-00/toolark/.github-token")
        if token_file.exists():
            token = token_file.read_text(encoding="utf-8").strip()
    if not token:
        raise SystemExit("缺少 .github-token（需 repo 权限）")

    notes = args.notes or (Path(args.notes_file).read_text(encoding="utf-8") if args.notes_file else f"ToolArk Android {args.version}")

    apk_dir = ROOT / "android" / "app" / "build" / "outputs" / "apk" / "release"
    apks = sorted(apk_dir.glob("*.apk"), key=lambda p: p.stat().st_mtime, reverse=True)
    if not apks:
        raise SystemExit(f"找不到 Release APK：{apk_dir}")
    apk = apks[0]
    latest = ROOT / "latest-android.json"
    if not latest.exists():
        raise SystemExit("缺少 latest-android.json，请先运行 make-latest-json.py")

    tag = f"{args.tag_prefix}{args.version}"

    # 已存在同名 Release 时先删掉（便于重发）
    try:
        existing = api(f"https://api.github.com/repos/{args.repo}/releases/tags/{tag}", token)
        api(f"https://api.github.com/repos/{args.repo}/releases/{existing['id']}", token, method="DELETE")
        print(f"已删除旧 Release {tag}（准备重发）")
    except urllib.error.HTTPError:
        pass

    rel = api(
        f"https://api.github.com/repos/{args.repo}/releases", token,
        data={
            "tag_name": tag,
            "name": f"ToolArk Android {args.version}",
            "body": notes,
            "draft": False,
            "prerelease": False,
        },
        method="POST",
        ctype="application/json",
    )
    print(f"Release 创建成功：{rel['html_url']}")

    # APK 资产用规范名（与 make-latest-json.py 的下载 URL 一致）
    asset_name = f"ToolArk_Android_{args.version}.apk"
    for path, upload_name in ((apk, asset_name), (latest, latest.name)):
        result = api(
            f"https://uploads.github.com/repos/{args.repo}/releases/{rel['id']}/assets?name={upload_name}",
            token, method="POST", raw=path.read_bytes(),
            ctype="application/octet-stream" if path.suffix == ".apk" else "application/json",
        )
        print(f"  uploaded {upload_name} ({result['size']:,} bytes)")

    print("\n发布完成。验证端点：")
    print(f"  https://gh-proxy.com/https://github.com/{args.repo}/releases/latest/download/latest-android.json")


if __name__ == "__main__":
    main()
