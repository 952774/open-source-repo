"""生成安卓端更新清单 latest-android.json（应用内更新检查消费）。

适配桌面端 ToolArk scripts/make-latest-json.py：
- 桌面端是 Tauri updater 的 latest.json（签名 + 平台 signature）
- 安卓端是自定义清单，含版本号 / 纯文本说明 / APK 镜像地址 / 大小 / SHA256

用法：
    python scripts/make-latest-json.py --version 1.0.0 --notes-file RELEASE_NOTES_1.0.0.md
"""
import argparse
import hashlib
import json
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
APK_DIR = ROOT / "android" / "app" / "build" / "outputs" / "apk" / "release"
GHPROXY = "https://gh-proxy.com/"


def to_plain_notes(md: str, limit: int = 1400) -> str:
    """把 RELEASE_NOTES 的 Markdown 压成弹窗里能读的纯文本（复用桌面端口径）。"""
    import re

    out = []
    for raw in md.splitlines():
        line = raw.strip()
        if not line:
            out.append("")
            continue
        if re.fullmatch(r"\|[\s:|-]+\|", line):
            continue
        if line.startswith("# "):
            out.append(line[2:].strip())
            continue
        if line.startswith("## "):
            out.append("")
            out.append("▍" + line[3:].strip())
            continue
        if line.startswith("### "):
            out.append("· " + line[4:].strip())
            continue
        if line.startswith(("- ", "* ")):
            line = "· " + line[2:].strip()
        while line.startswith(">"):
            line = line[1:].strip()
        line = line.replace("**", "").replace("`", "")
        line = re.sub(r"\[([^\]]+)\]\([^)]+\)", r"\1", line)
        if line.startswith("|") and line.endswith("|"):
            cells = [c.strip() for c in line.strip("|").split("|") if c.strip()]
            line = " · ".join(cells)
        out.append(line)

    text = "\n".join(out)
    text = re.sub(r"\n{3,}", "\n\n", text).strip()
    if len(text) > limit:
        text = text[:limit].rstrip() + "…\n\n（完整更新说明见 GitHub Release 页面）"
    return text


def main():
    ap = argparse.ArgumentParser(description="生成安卓端更新清单")
    ap.add_argument("--version", required=True)
    ap.add_argument("--notes-file", required=True)
    ap.add_argument("--repo", default="952774/open-source-repo")
    ap.add_argument("--tag-prefix", default="android-v", help="安卓端 tag 前缀，避免与桌面端 v* 冲突")
    ap.add_argument("--direct-url", action="store_true", help="下载地址用 GitHub 原地址（默认走 gh-proxy）")
    args = ap.parse_args()

    notes = Path(args.notes_file)
    if not notes.exists():
        raise SystemExit(f"找不到更新说明：{notes}")

    apks = sorted(APK_DIR.glob("*.apk"), key=lambda p: p.stat().st_mtime, reverse=True)
    if not apks:
        raise SystemExit(f"找不到 Release APK，目录：{APK_DIR}\n请先构建：./gradlew assembleRelease")
    apk = apks[0]
    sha = hashlib.sha256(apk.read_bytes()).hexdigest()

    # 规范资产名：ToolArk_Android_<ver>.apk（对齐桌面端 ToolArk_<ver>_x64-setup.exe 命名习惯）
    asset_name = f"ToolArk_Android_{args.version}.apk"
    tag = f"{args.tag_prefix}{args.version}"
    github_url = f"https://github.com/{args.repo}/releases/download/{tag}/{asset_name}"
    download_url = github_url if args.direct_url else GHPROXY + github_url

    latest = {
        "version": args.version,
        "notes": to_plain_notes(notes.read_text(encoding="utf-8")),
        "pub_date": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "platform": "android",
        "apk": {
            "name": asset_name,
            "size": apk.stat().st_size,
            "sha256": sha,
            "url": download_url,
        },
    }

    out = ROOT / "latest-android.json"
    out.write_text(json.dumps(latest, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"APK：{apk.name} ({apk.stat().st_size:,} bytes)")
    print(f"SHA256：{sha}")
    print(f"已生成：{out}")
    print(f"下载地址：{download_url}")


if __name__ == "__main__":
    main()
