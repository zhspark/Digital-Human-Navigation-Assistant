# =v= 数字人智能导航助手

基于 **Next.js 16 + React 19 + Leaflet（高德地图）+ DeepSeek AI + Capacitor（Android）** 构建的移动端风格数字人导航助手。

## 功能特性

- **数字人伴随交互（V）**：支持待机、倾听、思考、说话四种动画状态，支持性格切换（Energetic / Gentle / Professional）、外观配色与界面主题切换（Fresh Mint / Warm Cream / Night Mode）。
- **高德地图服务集成**：
  - 地图底图：Leaflet 加载高德地图矢量瓦片（GCJ-02 坐标系）
  - 坐标纠偏：内置 WGS-84 到 GCJ-02 自动转换（`src/lib/coord-transform.ts`），解决浏览器/GPS 定位在国内地图偏移的问题
  - 地点搜索：`/api/places` 对接高德 POI 关键字搜索
  - 路径规划：`/api/route` 对接高德驾车路径规划，返回路线轨迹、距离与预计耗时
  - 位置与天气感知：`/api/assistant` 对接高德逆地理编码、实时天气与周边景点搜索
- **DeepSeek 智能问答**：根据当前位置、实时天气和用户问题给出安全、简练的出行回复（中英文自适应）。
- **语音与定位**：Web 端支持浏览器定位 + Web Speech API；Android 端通过 Capacitor 原生插件实现高精度定位与原生语音识别。

---

## 目录结构

```text
├── android/                         # Capacitor Android 原生工程
│   └── app/src/main/
│       ├── AndroidManifest.xml      # 定位、录音权限及 Android 11+ 语音服务 <queries>
│       └── java/com/sprout/navigation/
│           ├── MainActivity.java
│           └── NativeSpeechPlugin.java  # 原生语音识别插件
├── public/
│   └── favicon.svg
├── scripts/                         # Android SDK 初始化与打包脚本
├── src/
│   ├── app/
│   │   ├── (frontend)/
│   │   │   ├── layout.tsx           # 页面布局与元数据
│   │   │   ├── page.tsx             # 首页入口
│   │   │   ├── navigator-app.tsx    # 数字人主界面与语音/搜索交互
│   │   │   ├── navigator-map.tsx    # 高德地图组件（Leaflet）
│   │   │   └── styles.css           # 全局样式与主题变量
│   │   └── api/
│   │       ├── assistant/route.ts   # DeepSeek 问答 + 高德逆地理/天气/周边接口
│   │       ├── places/route.ts      # 高德地点搜索接口
│   │       └── route/route.ts       # 高德驾车路径规划接口
│   └── lib/
│       ├── coord-transform.ts       # WGS-84 -> GCJ-02 坐标纠偏
│       ├── device-location.ts       # 跨端定位封装（Web / Capacitor）
│       └── device-speech.ts         # 原生语音插件桥接
├── .env.example                     # 环境变量模板
├── capacitor.config.ts              # Capacitor 配置
├── next.config.ts                   # Next.js 配置
└── package.json
```

---

## 快速开始

### 1. 环境准备

- **Node.js** >= 20.9.0
- **pnpm** >= 9（推荐 10+）

### 2. 安装依赖

```bash
pnpm install
```

### 3. 配置环境变量

复制环境变量模板文件：

```bash
cp .env.example .env.local
```

编辑 `.env.local`，填入你的 **DeepSeek API Key** 和 **高德地图 Web 服务 Key**（详细申请方式见下文）。

### 4. 启动开发服务器

```bash
pnpm dev
```

启动后在浏览器访问：<http://localhost:3000>

### 5. 生产构建与启动

```bash
pnpm build
pnpm start
```

---

## 如何配置 DeepSeek API

1. 访问 [DeepSeek 开放平台](https://platform.deepseek.com/api_keys) 并登录账号。
2. 点击「创建 API Key」，复制生成的密钥（形如 `sk-...`）。
3. 打开项目根目录的 `.env.local` 文件，填入配置：

```env
DEEPSEEK_API_KEY=sk-你的真实密钥
# 可选配置（默认值如下，通常无需修改）
DEEPSEEK_BASE_URL=https://api.deepseek.com
DEEPSEEK_MODEL=deepseek-chat
```

4. 保存后**重启 `pnpm dev` 或 `pnpm start`** 使环境变量生效。
5. 验证方式：在首页点击快捷指令（如 `Today's weather and temperature`）或在搜索/语音触发对话，若配置正确，数字人 V 会返回智能回答；若未配置或无效，气泡会明确提示缺少 `DEEPSEEK_API_KEY`。

> **安全说明**：`DEEPSEEK_API_KEY` 仅在服务端接口 `src/app/api/assistant/route.ts` 读取，切勿添加 `NEXT_PUBLIC_` 前缀，以免密钥泄露到浏览器端。

---

## 如何配置高德地图接口

本软件的地图展示、地点搜索、路径规划、逆地理编码与天气接口均已替换为高德地图服务：

| 功能 | 实现位置 | 使用的高德接口 |
| :--- | :--- | :--- |
| 地图底图瓦片 | `src/app/(frontend)/navigator-map.tsx` | 高德矢量瓦片（`webrd0{1-4}.is.autonavi.com`） |
| 地点关键字搜索 | `src/app/api/places/route.ts` | `/v3/place/text` |
| 驾车路径规划 | `src/app/api/route/route.ts` | `/v3/direction/driving` |
| 逆地理编码 / 天气 / 周边 | `src/app/api/assistant/route.ts` | `/v3/geocode/regeo`、`weatherInfo`、`place/around` |

### 申请与配置步骤

1. 登录 [高德开放平台控制台](https://console.amap.com/dev/key/app)。
2. 进入「应用管理 -> 我的应用 -> 创建新应用」。
3. 点击「添加 Key」：
   - **服务平台务必选择「Web服务」**（不要选成「Web端(JS API)」，否则服务端 `restapi.amap.com` 调用会报 `USERKEY_PLAT_NOMATCH` 错误）。
4. 将生成的 Key 填入 `.env.local`：

```env
AMAP_API_KEY=你的高德Web服务Key
```

5. 重启服务后，在顶部搜索框输入地点（如 `故宫`、`东方明珠`）按回车，即可自动跳转到地图页并规划高德驾车路线。

---

## 如何检查语音和定位功能

### 1. 定位功能检查与排查

- **检查方法**：
  1. 打开首页，观察问候语上方状态：
     - `Locating your position…`：正在获取设备定位
     - `Location ready · Light breeze`：定位成功
     - `Location access needed`：定位被拒绝或不可用
  2. 切换到底部 **Map（地图）** 标签页，查看是否出现绿色定位圆点，点击右上角定位图标可手动刷新定位。
- **常见异常排查**：
  1. **必须使用安全上下文**：浏览器要求在 `http://localhost:3000` 或 `https://...` 下才允许调用 `navigator.geolocation`；如果通过局域网 HTTP IP（如 `http://192.168.x.x:3000`）访问，浏览器会直接禁用定位。
  2. **系统与浏览器权限**：
     - macOS 需确认「系统设置 -> 隐私与安全性 -> 定位服务」已开启且勾选了当前浏览器。
     - 浏览器地址栏左侧锁/设置图标中确认「位置信息」为「允许」。
  3. **Android 端**：首次进入会申请 `ACCESS_FINE_LOCATION` / `ACCESS_COARSE_LOCATION` 权限，若拒绝需前往手机「设置 -> 应用权限」开启定位，并确保手机 GPS 开关已打开。

### 2. 语音功能检查与排查

- **检查方法**：
  1. 首页底部麦克风按钮下方提示：
     - 显示 `Keep holding while you speak` 表示当前环境支持语音识别。
     - 长按绿色麦克风按钮说话，松开后按钮下方变为 `Processing what you said…`，识别文字会自动填入搜索框并发送给 V 回答。
  2. 在开发者工具（F12 -> Console / Network）可查看 `/api/assistant` 是否正常发出请求。
- **常见异常排查**：
  1. **权限被拒绝（`not-allowed`）**：确认地址栏已允许麦克风权限；macOS 需在「系统设置 -> 隐私与安全性 -> 麦克风」中允许对应浏览器。
  2. **Chrome 报网络错误（`network`）**：桌面端 Chrome 的 Web Speech API 会将音频发送至 Google 语音服务器，在国内网络环境下常因无法连接 Google 服务而失败（此时界面会给出明确提示）。排查或替代方式：
     - 可尝试 **Safari / Edge** 浏览器，或直接在顶部搜索框输入文字进行搜索和交互；
     - 打包至 Android 真机后，App 会自动切换为本地原生 `NativeSpeechPlugin`，调用 Android 系统内置语音服务。
  3. **Android 原生语音识别检查**：
     - 若界面出现 `Enable microphone` 按钮，点击授权录音权限（`RECORD_AUDIO`）。
     - 确保测试手机已开启系统级语音识别服务（国产安卓机需确认系统语音引擎/语音服务可用；`AndroidManifest.xml` 已内置 Android 11+ `<queries>` 声明）。

---

## Android 端同步与构建（可选）

如果希望打包 Android APK 在真机运行：

```bash
# 指定 Android WebView 加载的服务端地址（真机测试建议填写 HTTPS 线上地址或局域网服务地址）
CAPACITOR_SERVER_URL=https://your-server-url pnpm android:sync

# 构建 Debug APK
pnpm android:build
```

> 若仅在 Android 模拟器联调本地电脑的 `pnpm dev`，默认地址已配置为 `http://10.0.2.2:3000`。
