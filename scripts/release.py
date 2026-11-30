"""ToolArk Android 一键发布：构建 → 生成更新清单 → 上传 Release。

串联三步，保证更新说明一定进 latest-android.json（桌面端 v1.7.5 踩过只传 notes 到
publish 而 latest.json 仍是占位符的坑，这里从设计上杜绝）。

用法：
    python scripts/release.py --version 1.0.0 --notes-file RELEASE_NOTES_1.0.0.md
"""
import argparse
import os
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SCRIPTS = ROOT / "scripts"


def run(args, cwd=None):
    print(f"\n$ {' '.join(str(a) for a in args)}")
    r = subprocess.run(args, cwd=cwd or ROOT)
    if r.returncode != 0:
        raise SystemExit(f"失败：{args}")


def main():
    ap = argparse.ArgumentParser(description="ToolArk Android 一键发布")
    ap.add_argument("--version", required=True)
    ap.add_argument("--notes-file", required=True)
    ap.add_argument("--repo", default="952774/open-source-repo")
    ap.add_argument("--tag-prefix", default="android-v")
    ap.add_argument("--skip-build", action="store_true", help="跳过 APK 构建（已有产物时）")
    ap.add_argument("--yes", action="store_true", help="跳过确认提示（CI 用）")
    args = ap.parse_args()

    notes = Path(args.notes_file)
    if not notes.exists():
        raise SystemExit(f"找不到更新说明：{notes}")

    # 校验 package.json 版本号一致，防止发布版本与构建版本对不上
    import json
    pkg = json.loads((ROOT / "package.json").read_text(encoding="utf-8"))
    if pkg.get("version") != args.version:
        raise SystemExit(
            f"版本号不一致：package.json={pkg.get('version')} 但 --version={args.version}，"
            "请先同步 package.json"
        )

    if not args.yes:
        print(f"即将发布 ToolArk Android {args.version} 到 {args.repo}")
        print(f"Release tag: {args.tag_prefix}{args.version}")
        if input("确认发布？[y/N] ").strip().lower() != "y":
            raise SystemExit("已取消")

    if not args.skip_build:
        # 标准顺序：先构建 Web → 同步到原生 → 构建 APK（只构建一次）
        run(["npm", "run", "build"])
        # cap sync 偶发 graceful-fs ENOENT（Windows 文件锁），重试最多 3 次
        for attempt in range(1, 4):
            r = subprocess.run(["npx", "cap", "sync", "android"], cwd=ROOT)
            if r.returncode == 0:
                break
            print(f"cap sync 第 {attempt} 次失败，重试…")
            if attempt == 3:
                raise SystemExit("cap sync 连续 3 次失败，请检查文件占用")
            import time
            time.sleep(2)
        env = os.environ.copy()
        env.setdefault("JAVA_HOME", "C:/Program Files/Microsoft/jdk-17.0.18.8-hotspot")
        env.setdefault("ANDROID_HOME", "C:/AndroidSDK")
        # 签名密码从环境变量读取；未设置时构建未签名 APK，仍可发布但不建议
        build = ["gradlew.bat", "assembleRelease", "--no-daemon"] if os.name == "nt" else ["./gradlew", "assembleRelease", "--no-daemon"]
        print("\n$ 构建 Release APK")
        r = subprocess.run(build, cwd=ROOT / "android", env=env)
        if r.returncode != 0:
            raise SystemExit("APK 构建失败")

    run([
        sys.executable, str(SCRIPTS / "make-latest-json.py"),
        "--version", args.version,
        "--notes-file", str(notes),
        "--repo", args.repo,
        "--tag-prefix", args.tag_prefix,
    ])
    run([
        sys.executable, str(SCRIPTS / "publish_release.py"),
        "--version", args.version,
        "--notes-file", str(notes),
        "--repo", args.repo,
        "--tag-prefix", args.tag_prefix,
    ])

    print(f"\n发布完成。验证：")
    print(f"  https://gh-proxy.com/https://github.com/{args.repo}/releases/latest/download/latest-android.json")


if __name__ == "__main__":
    main()
