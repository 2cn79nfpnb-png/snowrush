# 雪境狂飙 SNOWRUSH · iOS 版（未签名 IPA）

《雪境狂飙 SNOWRUSH》iOS 壳工程：全屏 WKWebView 离线加载随包内置的单文件 Three.js 写实版游戏（与网页/安卓版同源的 `dist/index.html`）。

## 特性

- **离线单文件**：`SnowRush/web/index.html`（约 9.0 MB，Three.js r149 内联，v3.10.1 单文件构建）打进 App Bundle 根目录，不联网也能玩
- **横屏全屏**：锁定左右横屏、隐藏状态栏与 Home 指示条、禁止滚动/回弹/双击缩放/长按预览
- **操作手感**：触控按钮 / 摇杆 / 开始按钮点按带轻震动反馈（`UIImpactFeedbackGenerator`）；游戏期间不自动锁屏
- **120Hz 尝试**：Info.plist 写入 `CADisableMinimumFrameDurationOnPhone = true`（ProMotion 机型放开最小帧时长）；实际是否到 120 帧取决于 iOS 版本与机型，游戏内右上角实时 FPS 面板直接可见
- **调试友好**：注入 `window.onerror` / `unhandledrejection` 回传到 Xcode 控制台（`[SnowRush JS ERROR]`），首帧渲染后会打印 DPR 与视口尺寸

## 目录

```
ios/
  project.yml                 XcodeGen 工程描述（bundle id com.snowrush.game，最低 iOS 15.0）
  SnowRush/AppDelegate.swift  窗口 + 不锁屏
  SnowRush/GameViewController.swift  WKWebView 宿主、注入脚本、震动、错误回传
  SnowRush/Assets.xcassets    AppIcon（1024 单尺寸）+ LaunchBg 启动背景色
  SnowRush/web/index.html     内置游戏（由 ../dist/index.html 复制）
.github/workflows/build-ios.yml  macos-15 上 xcodebuild（禁签名）→ 打包 Payload → 未签名 IPA → Release
```

## 云端构建（GitHub Actions）

push 到 `main` 或在 Actions 页面手动 `workflow_dispatch`：

1. `xcodegen generate`
2. `xcodebuild build -project SnowRush.xcodeproj -scheme SnowRush -configuration Release -sdk iphoneos -destination 'generic/platform=iOS' CODE_SIGNING_ALLOWED=NO ...`
3. 取 `SnowRush.app` 装进 `Payload/` 压缩成 `SnowRush-unsigned.ipa`，计算 SHA-256
4. 上传 artifact 并发布到 Release（tag `ios-v1.4.1-build<N>`，v1.4.1 = game v3.10.1）

## 本地构建（有 Mac 时）

```bash
brew install xcodegen
cd ios && xcodegen generate
xcodebuild -project SnowRush.xcodeproj -scheme SnowRush -configuration Release -sdk iphoneos \
  -destination 'generic/platform=iOS' -derivedDataPath build CODE_SIGNING_ALLOWED=NO build
```

## 安装（未签名 IPA）

用 AltStore / SideStore / 爱思助手 / TrollStore 等自签工具安装到 iPhone（免费 Apple ID 自签 7 天有效期）。更新游戏网页只需替换 `ios/SnowRush/web/index.html` 后重新出包。

## 更新游戏本体

```bash
cp ../dist/index.html ios/SnowRush/web/index.html   # 网页/安卓/iOS 三端同一份单文件
```