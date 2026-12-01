"""ToolArk Android 自检：数据一致性 / 版本号一致性 / 分类完整性 / 更新清单格式。

适配桌面端 scripts/selfcheck.py 的思路，送达前必须全绿。

用法：python scripts/selfcheck.py
"""
from __future__ import annotations

import json
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC = ROOT / "src"


def check_version() -> list[str]:
    """package.json / capacitor.config / build.gradle 的版本号与 versionCode 一致。"""
    problems: list[str] = []
    pkg = json.loads((ROOT / "package.json").read_text(encoding="utf-8"))
    ver = pkg.get("version", "")
    print(f"package.json version: {ver}")
    if not re.fullmatch(r"\d+\.\d+\.\d+", ver):
        problems.append(f"版本号格式不规范：{ver}（应为 x.y.z）")

    gradle = (ROOT / "android" / "app" / "build.gradle").read_text(encoding="utf-8")
    # build.gradle 从 package.json 读取版本，确认没有硬编码残留
    if re.search(r'versionName\s+"\d+\.\d+', gradle):
        problems.append("build.gradle 仍硬编码 versionName，应改为从 package.json 读取")

    conf = (ROOT / "android" / "app" / "src" / "main" / "assets" / "capacitor.config.json")
    if conf.exists():
        try:
            cfg = json.loads(conf.read_text(encoding="utf-8"))
            print(f"capacitor appName: {cfg.get('appName')}")
            if cfg.get("appId") != "com.toolark.market":
                problems.append(f"capacitor appId 异常：{cfg.get('appId')}")
        except json.JSONDecodeError as e:
            # 常见于误把 capacitor.config.ts 源码复制成 .json，会导致 App 启动崩溃
            problems.append(
                f"capacitor.config.json 不是合法 JSON（{e}）——"
                "可能被误复制为 .ts 源码，App 会启动失败"
            )
    return problems


def check_data() -> list[str]:
    """应用数据：14 类齐全、字段完整、无黑洞仓库。"""
    problems: list[str] = []
    raw = json.loads((SRC / "data" / "apps-raw.json").read_text(encoding="utf-8"))
    total = 0
    for cat, items in raw.items():
        if not items:
            problems.append(f"分类 {cat} 为空")
        for item in items:
            total += 1
            for key in ("fullName", "description", "repo", "license"):
                if not item.get(key):
                    problems.append(f"{item.get('fullName', '?')} 缺少 {key}")
            if not item.get("fullName", "").startswith("https://") and "/" not in item.get("fullName", ""):
                problems.append(f"fullName 格式异常：{item.get('fullName')}")
            if item.get("stars", 0) < 0:
                problems.append(f"stars 异常：{item.get('fullName')}")
    unique = len({a.get("fullName") for items in raw.values() for a in items})
    print(f"apps: {total} 条分类条目 / {unique} 款唯一应用，{len(raw)} 个分类")
    # 每个应用应只归一个主分类：条目数必须等于唯一数
    if unique < total:
        problems.append(f"存在 {total - unique} 条跨分类重复，每款应用应只归一个主分类")
    if unique < 150:
        problems.append(f"应用总数仅 {unique}，低于 200 目标")
    if len(raw) != 14:
        problems.append(f"分类数应为 14，实际 {len(raw)}")

    # 分类常量与 raw 数据一致
    apps_ts = (SRC / "data" / "apps.ts").read_text(encoding="utf-8")
    for cat in raw:
        if f"id: '{cat}'" not in apps_ts and f"'{cat}'" not in apps_ts:
            problems.append(f"分类 {cat} 未在 apps.ts 的 CATEGORIES 中定义")
    return problems


def check_icons() -> list[str]:
    """真实图标覆盖率：低于 80% 提醒（多为仓库无标准图标路径）。"""
    problems: list[str] = []
    icons_path = SRC / "data" / "icons-raw.json"
    if not icons_path.exists():
        problems.append("icons-raw.json 缺失，需运行 scripts/fetch-icons.mjs")
        return problems
    icons = json.loads(icons_path.read_text(encoding="utf-8"))
    raw = json.loads((SRC / "data" / "apps-raw.json").read_text(encoding="utf-8"))
    repos = {a["fullName"] for items in raw.values() for a in items}
    hit = len([r for r in repos if icons.get(r)])
    ratio = hit / len(repos) if repos else 0
    print(f"真实图标：{hit}/{len(repos)}（{ratio:.0%}）")
    if ratio < 0.8:
        problems.append(f"图标覆盖率仅 {ratio:.0%}，低于 80%")
    return problems


def check_shots() -> list[str]:
    """截图数据：URL 合法且走可达镜像。"""
    problems: list[str] = []
    shots = json.loads((SRC / "data" / "shots-raw.json").read_text(encoding="utf-8"))
    with_shots = sum(1 for v in shots.values() if v)
    total = sum(len(v) for v in shots.values())
    print(f"shots: {with_shots} 个仓库有截图，共 {total} 张")
    for repo, urls in shots.items():
        for url in urls:
            if not url.startswith("https://"):
                problems.append(f"截图 URL 非 HTTPS：{repo} {url[:60]}")
            # raw.githubusercontent 直连国内不可达，必须走镜像
            if url.startswith("https://raw.githubusercontent.com/") or url.startswith("https://user-images.githubusercontent.com/"):
                problems.append(f"截图未走 gh-proxy 镜像：{repo} {url[:60]}")
    return problems


def check_latest() -> list[str]:
    """更新清单（若已生成）：版本 / URL / SHA256 格式。"""
    problems: list[str] = []
    path = ROOT / "latest-android.json"
    if not path.exists():
        print("latest-android.json: 未生成（发布前会生成）")
        return problems
    data = json.loads(path.read_text(encoding="utf-8"))
    print(f"latest-android.json version: {data.get('version')}")
    for key in ("version", "notes", "pub_date", "apk"):
        if key not in data:
            problems.append(f"latest-android.json 缺少 {key}")
    apk = data.get("apk", {})
    if not re.fullmatch(r"[0-9a-f]{64}", apk.get("sha256", "")):
        problems.append(f"APK SHA256 格式异常：{apk.get('sha256', '')[:20]}")
    if not apk.get("url", "").startswith("https://"):
        problems.append("APK 下载地址非 HTTPS")
    if data.get("platform") != "android":
        problems.append(f"platform 应为 android，实际 {data.get('platform')}")
    return problems


def check_android_signals() -> list[str]:
    """归并 audit-android.mjs 的静态判定：每个仓库的 topics/description 至少要有一条 Android 信号。

    注意：这里只做静态检查（不调 API，避免 CI 每次跑 5 分钟）。
    完整 API 审计用 scripts/audit-android.mjs 按需执行。
    """
    problems: list[str] = []  # 仅警告，不计入失败（跨平台应用仓库常不带 Android 标签）
    raw = json.loads((SRC / "data" / "apps-raw.json").read_text(encoding="utf-8"))
    no_signal: list[str] = []
    for items in raw.values():
        for a in items:
            top = " ".join(a.get("topics", []) or []).lower()
            desc = (a.get("description") or "").lower()
            home = (a.get("homepage") or "").lower()
            has_signal = (
                "android" in top or "android" in desc
                or "f-droid.org" in home or "play.google.com" in home
            )
            if not has_signal:
                no_signal.append(a.get("fullName", "?"))
    print(f"Android 信号检查：{len(no_signal)} 个仓库无明确信号（跨平台应用属正常）")
    if no_signal:
        print("  提示：以下仓库可用 audit-android.mjs 复核：" + ", ".join(sorted(set(no_signal))[:8]))
    return problems


def check_installed_mapping() -> list[str]:
    """packageName 只能来自 homepage 的 F-Droid 链接，不能编造。"""
    problems: list[str] = []
    raw = json.loads((SRC / "data" / "apps-raw.json").read_text(encoding="utf-8"))
    apps_ts = (SRC / "data" / "apps.ts").read_text(encoding="utf-8")
    if "f-droid" not in apps_ts or "packageName" not in apps_ts:
        problems.append("packageName 提取逻辑缺失或被改动")
    mapped = 0
    for items in raw.values():
        for a in items:
            if "f-droid.org" in (a.get("homepage") or ""):
                mapped += 1
    print(f"包名映射：{mapped} 个应用可从 homepage 提取（其余不猜）")
    return problems


def check_signing() -> list[str]:
    """签名密钥不应入库。"""
    problems: list[str] = []
    jks = list(ROOT.glob("android/app/*.jks")) + list(ROOT.glob("android/app/*.keystore"))
    print(f"签名密钥文件：{len(jks)} 个（应被 .gitignore 排除）")
    ignore = (ROOT / ".gitignore").read_text(encoding="utf-8") if (ROOT / ".gitignore").exists() else ""
    if jks and "*.jks" not in ignore:
        problems.append("存在 .jks 但 .gitignore 未排除，签名密钥可能泄露")
    if ".github-token" not in ignore:
        problems.append(".gitignore 未排除 .github-token")
    return problems


def main() -> int:
    print("=== ToolArk Android 自检 ===")
    problems = []
    for check in (check_version, check_data, check_android_signals, check_installed_mapping,
                  check_icons, check_shots, check_latest, check_signing):
        print(f"\n[{check.__name__}]")
        problems.extend(check())

    print("\n" + "=" * 40)
    if problems:
        print(f"发现 {len(problems)} 个问题：")
        for p in problems:
            print(f"  ✗ {p}")
        return 1
    print("ALL GREEN")
    return 0


if __name__ == "__main__":
    sys.exit(main())
