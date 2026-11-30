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
REPO = "952774/open-source-repo"
GITHUB_RAW = f"https://github.com/{REPO}/releases/latest/download/latest-android.json"
GHPROXY_RAW = f"https://gh-proxy.com/{GITHUB_RAW}"


def fetch(url: str, timeout: int = 25) -> tuple[int, bytes]:
    """返回 (HTTP状态码, body)，失败返回 (0, b'')。"""
    req = urllib.request.Request(url, headers={"User-Agent": "toolark-android-health"})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return resp.status, resp.read()
    except urllib.error.HTTPError as e:
        return e.code, b""
    except Exception:
        return 0, b""


def check_release_endpoints() -> tuple[list[str], list[str]]:
    """巡检更新清单端点：GitHub 原地址 + gh-proxy 镜像，校验版本与 APK 可达性。"""
    problems: list[str] = []
    info: list[str] = []

    versions: dict[str, str] = {}
    for label, url in (("GitHub", GITHUB_RAW), ("gh-proxy", GHPROXY_RAW)):
        status, body = fetch(url)
        if status != 200:
            problems.append(f"更新清单 {label} 端点不可达（HTTP {status}）")
            continue
        try:
            data = json.loads(body)
        except json.JSONDecodeError:
            problems.append(f"更新清单 {label} 返回非 JSON")
            continue
        ver = data.get("version", "?")
        versions[label] = ver
        apk_url = (data.get("apk") or {}).get("url", "")
        if not apk_url:
            problems.append(f"更新清单 {label} 缺少 APK 下载地址")
            continue
        apk_status, _ = fetch(apk_url, timeout=60)
        if apk_status != 200:
            problems.append(f"APK 下载地址不可达（{label} 清单，HTTP {apk_status}）")
        else:
            info.append(f"{label}: 清单 v{ver}，APK 可达")

    # 两个端点版本不一致 → CDN 缓存旧清单，需要提醒
    if len(versions) == 2 and versions["GitHub"] != versions["gh-proxy"]:
        problems.append(
            f"清单版本不一致：GitHub={versions['GitHub']}，gh-proxy={versions['gh-proxy']}"
            "（gh-proxy CDN 缓存未刷新，可等待过期或重发 Release）"
        )
    return problems, info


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

    # 更新端点巡检（无论仓库检查如何都执行）
    endpoint_problems, endpoint_info = check_release_endpoints()
    problems = dead + endpoint_problems

    lines = [
        "# ToolArk Android 健康检查报告",
        "",
        f"- 检查仓库：{len(repos)}",
        f"- 已失效（404）：{len(dead)}",
        f"- 已归档：{len(archived)}",
        "- 更新端点：",
    ]
    lines += [f"  - {s}" for s in endpoint_info] if endpoint_info else ["  - 无有效信息"]
    lines += ["", "## 问题", ""] if problems else ["", "## 问题", "", "- 无"]
    lines += [f"- {p}" for p in problems] + [""]
    if dead:
        lines += ["## 已失效仓库", ""] + [f"- {r}" for r in dead] + [""]
    if archived:
        lines += ["## 已归档仓库", ""] + [f"- {r}" for r in archived] + [""]

    REPORT.parent.mkdir(parents=True, exist_ok=True)
    REPORT.write_text("\n".join(lines), encoding="utf-8")
    print(f"报告：{REPORT}")
    print(f"失效 {len(dead)} / 归档 {len(archived)} / 端点问题 {len(endpoint_problems)}")

    if problems and not args.no_fail:
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
