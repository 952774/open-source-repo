"""健康巡检：检查 apps-raw.json 里的 GitHub 仓库是否仍存在、未被归档。

用法：
    python scripts/health_check.py                 # 检查全部
    python scripts/health_check.py --limit 20      # 只查前 20 个（CI 省额度）
    python scripts/health_check.py --no-fail       # 发现问题也返回 0（CI 周检用）
"""
from __future__ import annotations

import argparse
import json
import pathlib
import sys
import time
import urllib.error
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parent.parent
DATA = ROOT / "src" / "data" / "apps-raw.json"
REPORT = ROOT / "reports" / "health-report.md"


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--limit", type=int, default=0)
    ap.add_argument("--no-fail", action="store_true")
    ap.add_argument("--token", default="", help="GitHub token（可选，提高限额）")
    args = ap.parse_args()

    token = args.token
    if not token:
        for p in (ROOT / ".github-token", pathlib.Path("E:/AI/2026-11-24-14-10-00/toolark/.github-token")):
            if p.exists():
                token = p.read_text(encoding="utf-8").strip()
                break

    raw = json.loads(DATA.read_text(encoding="utf-8"))
    repos = sorted({a["fullName"] for items in raw.values() for a in items})
    if args.limit:
        repos = repos[:args.limit]
    print(f"检查 {len(repos)} 个仓库")

    dead: list[str] = []
    archived: list[str] = []
    for i, full in enumerate(repos, 1):
        req = urllib.request.Request(
            f"https://api.github.com/repos/{full}",
            headers={"User-Agent": "toolark-android-health", "Accept": "application/vnd.github+json"},
        )
        if token:
            req.add_header("Authorization", f"Bearer {token}")
        try:
            with urllib.request.urlopen(req, timeout=20) as resp:
                meta = json.loads(resp.read())
            if meta.get("archived"):
                archived.append(full)
        except urllib.error.HTTPError as e:
            if e.code == 404:
                dead.append(full)
            else:
                print(f"  ! {full} HTTP {e.code}")
        except Exception:
            print(f"  ! {full} 网络错误")
        if i % 20 == 0:
            print(f"  {i}/{len(repos)}")
        time.sleep(0.1)

    lines = [
        "# ToolArk Android 健康检查报告",
        "",
        f"- 检查仓库：{len(repos)}",
        f"- 已失效（404）：{len(dead)}",
        f"- 已归档：{len(archived)}",
        "",
    ]
    if dead:
        lines += ["## 已失效仓库", ""] + [f"- {r}" for r in dead] + [""]
    if archived:
        lines += ["## 已归档仓库", ""] + [f"- {r}" for r in archived] + [""]
    if not dead and not archived:
        lines.append("全部正常。")

    REPORT.parent.mkdir(parents=True, exist_ok=True)
    REPORT.write_text("\n".join(lines), encoding="utf-8")
    print(f"报告：{REPORT}")
    print(f"失效 {len(dead)} / 归档 {len(archived)}")

    if dead and not args.no_fail:
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
