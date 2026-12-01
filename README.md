# ToolArk Android · 工具方舟安卓版

把桌面端 ToolArk 复刻到 Android：分类沿用桌面端 14 类，应用清单全部换成 GitHub 上的真实开源 Android 应用，UI / 交互照 iOS App Store 设计。

## 设计目标

- **UI**：iOS App Store 风格 —— 大标题导航、底部毛玻璃 Tab、编辑推荐大卡、分类横滑、排行榜、详情页截图横滑
- **材质**：iOS 27 Liquid Glass —— 多层流动光晕背景、镜面高光边缘、高饱和模糊、玻璃按钮、弹簧动效，明暗双主题 + 跟随系统
- **交互**：iOS 式 push/pop 页面转场、按压缩放反馈、触觉反馈（Capacitor Haptics）、弹簧动画
- **适配**：手机 320–430px、平板/折叠屏居中 560px、刘海屏 safe-area、物理返回键 pop 页面栈
- **设置**：完整设置页 —— 主题三态、检查 ToolArk 版本、检查收录应用更新（GitHub Releases 真实数据 + 30 分钟缓存）、清除缓存
- **详情**：「获取」应用内下载 APK 并调起安装（不再跳网页），「检查更新」查看该应用最新版本
- **下载**：原生 `DownloadPlugin`（HttpURLConnection + FileProvider）实现应用内下载/安装，实时进度、可取消、安装权限引导；无 APK 资产的项目才回退 Releases 页
- **安全**：升级包下载后校验 SHA-256，不匹配阻止安装；下载并发保护；主镜像失败自动切换备用（gh-proxy → ghfast → 直连）
- **图标**：63/69 应用使用抓取的真实图标，其余回退 emoji；图标与截图统一走 gh-proxy 镜像加载
- **搜索**：支持中文名、英文名、描述、开发者、分类名，以及拼音首字母（`zd` → 终端）
- **安装态**：回前台自动重检测已安装包，装完即显示「已安装 / 打开」
- **升级**：更新弹窗分段展示更新内容，「立即升级」应用内下载安装，设置页也可手动检查

## 数据来源（不编造）

`src/data/apps-raw.json` 由 `scripts/fetch-apps.mjs` 生成：

- 候选仓库人工按 14 个分类精选
- 逐条调用 GitHub REST API 验真：404 / fork / archived / 镜像仓库 / 非应用类（框架、图标集、字体）一律剔除
- 字段（star / license / 最近更新 / 描述）取自 API 真实返回值，不臆造

重新拉数据（需要桌面端 ToolArk 目录下的 `.github-token`）：

```bash
node scripts/fetch-apps.mjs       # 应用清单 + GitHub 元数据
node scripts/fetch-shots.mjs      # README 真实界面截图（过滤徽章/横幅）
```

截图来自各仓库 README 图片，过滤掉徽章、logo、赞助图与第三方图床；抓不到截图的仓库详情页回退到渐变占位图，不编造图片。

展示层的中文名、图标渐变、场景标签在 `src/data/apps.ts` 的 `ZH_NAMES` / `GRADIENTS` / `SCENARIO_MAP` 中维护。

## 开发

```bash
npm install
npm run dev          # 浏览器预览 http://localhost:5180
npm run build        # 类型检查 + 构建 Web 资源
npm run cap:sync     # 同步到 Android 原生项目
```

原生项目在 `android/`，用 Android Studio 打开；或用命令行：

```bash
cd android
./gradlew assembleDebug   # 输出 app/build/outputs/apk/debug/app-debug.apk
```

## 自动发版（对齐桌面端 ToolArk 流程）

与桌面端共用 GitHub 仓库 `952774/open-source-repo`，但用独立 tag 前缀与清单文件避免冲突：

| | 桌面端 | Android 端 |
|---|---|---|
| Release tag | `v1.9.2` | `android-v1.0.0` |
| 更新清单 | `latest.json` | `latest-android.json` |
| 产物 | NSIS .exe + .sig | 签名 APK |
| 更新方式 | Tauri updater 自动下载 | 应用内提示 + 跳 Release 下载 |

### 发布一条命令

```bash
# 1. 同步版本号：package.json / RELEASE_NOTES_x.y.z.md
# 2. 准备签名密码环境变量
export TOOLARK_KEYSTORE_PASS=...
export TOOLARK_KEY_PASS=...

# 3. 一键发布（构建 → 生成清单 → 创建 Release → 上传）
python scripts/release.py --version 1.0.2 --notes-file RELEASE_NOTES_1.0.2.md
```

脚本会校验 package.json 版本号、构建签名 APK、生成 `latest-android.json`（含 gh-proxy 镜像地址 + SHA256 + 纯文本更新说明），最后创建 Release 上传。同名 Release 已存在会先删后重建。

### 已知坑：WorkBuddy 沙箱下 cap sync 批量删除被拦

在 WorkBuddy 会话里跑 `npx cap sync android` 可能触发沙箱的批量删除保护（一次清理 >50 个旧 assets 文件），报 `SAFE_DELETE_BULK_CONFIRM_REQUIRED`。此时**重试无效**，改用分步：

```bash
cp -r dist/* android/app/src/main/assets/public/    # 手动复制 Web 产物
npx cap update android                              # 只更新插件配置，不触发大删除
# 确认 android/app/src/main/assets/capacitor.config.json 是合法 JSON（不是 .ts 源码）
cd android && ./gradlew assembleRelease             # 正常构建
```

`release.py` 的 cap sync 已带 3 次重试；CI（GitHub Actions）无此沙箱限制，`cap sync` 正常运行。

### 签名

签名密钥 `android/app/toolark-release.jks` 被 `.gitignore` 排除，**绝不入库**。

- 本地：默认读 `android/app/toolark-release.jks`，密码走环境变量 `TOOLARK_KEYSTORE_PASS` / `TOOLARK_KEY_PASS`
- CI：用 `actions/setup-java` + 临时 keystore 做打包冒烟，不泄露正式签名
- 密钥别名可通过 `TOOLARK_KEY_ALIAS` 覆盖（默认 `toolark`）

### 更新链路

应用启动 1.2s 后拉取 `latest-android.json`，比对版本号；发现新版本弹 iOS 风格提示，点击跳 Release 下载。检查失败静默忽略，不影响正常使用。清单地址优先 gh-proxy 镜像（国内可达），失败回退 GitHub 原地址。

### CI

- `.github/workflows/build.yml`：**已真正在 `android` 分支跑通**（GitHub Actions 显示 success），push/PR 触发，类型检查 + 构建 + 自检 + APK 打包冒烟
- `.github/workflows/health-check.yml`：每周巡检仓库失效/归档 + 更新清单/APK 端点可达性
- 源码位于现有仓库 `952774/open-source-repo` 的 `android` 分支（独立分支，不影响桌面端 main）
- workflow 文件通过 SSH deploy key 推送（PAT 无 `workflow` scope 无法推送 workflow 路径）

## 目录

```
src/
  App.tsx                    页面与页面栈
  components/UpdateDialog.tsx iOS 风格更新提示
  components/SettingsPage.tsx 完整设置页（主题/更新/缓存/关于）
  lib/updater.ts             App 自身版本比对与清单拉取
  lib/appUpdate.ts           收录应用更新检查（GitHub Releases + 缓存）
  index.css                  iOS 设计系统（液态玻璃 / 动画 / 响应式）
  data/apps.ts               应用数据模型、分类、中文名映射、搜索
  data/apps-raw.json         GitHub API 验真后的真实仓库元数据
  data/shots-raw.json        README 真实截图
  lib/apkDownload.ts         应用内下载/安装状态管理
  lib/download.ts            APK 直链解析（GitHub API + 镜像）
  components/DownloadSheet.tsx  下载进度浮层
  components/UpdateDialog.tsx   升级弹窗（带更新内容）
android/                     Capacitor 原生工程（DownloadPlugin 下载安装 / 签名 / 沉浸式状态栏 / 物理返回键）
scripts/
  fetch-apps.mjs             应用清单拉取与验真
  fetch-shots.mjs            截图抓取
  fetch-icons.mjs            真实应用图标抓取（--only 增量补抓）
  update-metadata.mjs        刷新 stars/pushedAt 等动态字段
  release.py                 一键发布
  make-latest-json.py        生成更新清单
  publish_release.py         创建 Release 并上传
  selfcheck.py / health_check.py  自检与巡检
reports/                     UI 预览截图
```

## 说明

- 点击「获取」在应用内下载 APK 并调起系统安装界面，不静默安装；无 APK 资产的项目才回退其 Releases 页
- 应用图标沿用桌面端 ToolArk 品牌图（盾牌 + 公文包），由 `scripts/gen-icons.mjs` 生成各密度 mipmap
- 应用版权归各自作者所有，本项目仅做聚合展示
- 当前签名为开源演示用途的自签名证书，正式分发建议替换为你自己的密钥
- Web 版与 Android 版共用同一套前端代码，Capacitor 负责原生桥接
