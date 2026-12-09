# LibreBots Expo 客户端

频道列表和聊天由 React Native 渲染，通过 `/api` 直接访问 LibreBots。频道、消息、Bot 和已读状态由服务器处理。移动端可以连接独立运行的 API，也可以连接同源转发 `/api` 的 Web 服务。

原生连接界面的样式参考见 [Expo 界面约定](DESIGN.md)。

## 与 Web 的功能对齐

- 首次连接时检查服务器配置；支持 Codex/Claude/Gemini 订阅授权、自定义 API、OpenRouter、OpenCode Go 和火山方舟接入。账号配置保存在服务器，API Key 不保存在手机上。
- 设置页和新建 Bot 使用完整模型目录，选择模型时自动创建绑定；Bot 详情可切换模型，后续回复生效。
- 聊天支持 Markdown/GFM 表格、列表、代码块和提及；失败回复显示具体原因，并按服务器返回的重试权限操作。
- 文字、每张图片和文件按原顺序拆成气泡。图片保持原比例，限制最大尺寸，不显示文件名；支持全屏预览及打开原图下载。
- 聊天顶栏可打开共享 Agent 桌面，默认只读，可接管并交还控制权。退出桌面或应用进入后台会断开连接并释放控制权。桌面客户端由 `/api/desktop/viewer` 提供，因此直连 API 也能使用，不依赖第三方 CDN。
- Web 与 Expo 复用 `packages/shared/src` 中的中英文文案、消息拆分和回复错误映射。原生端继续使用独立 React 19 依赖树。

新增了 `react-native-webview`，已有开发客户端需要重新构建后才能使用。图标更新后运行 `npm run sync-vendors` 同步 Web 的提供方素材。

验证：`npm run typecheck`；`npx expo export --platform android`。导出的构建产物不提交 Git。

## 本地启动

Android 本地构建使用 Android Studio 和 Android SDK。如果 Windows 上的 JDK 25 在 CMake 阶段报本地访问错误，可将 `JAVA_HOME` 指向 JDK 17。在仓库根目录运行：

```sh
cd expo
npm ci
npx expo prebuild --platform android --template expo-template-bare-minimum@sdk-56
npm run android
```

开发构建安装后，只改 JavaScript 或 TypeScript 时启动 Metro，再按 `a` 打开模拟器上的 LibreBots。

```sh
npm start
```

新增原生依赖后重新运行 Android 构建命令。iOS 开发构建需要在已安装 Xcode 的 macOS 上运行 `npm --prefix expo run ios`。

首次打开客户端时输入服务器地址。应用会记住该地址，可在「设置 → 服务器地址」中修改。开发时也可以在 `expo/.env.local` 设置 `EXPO_PUBLIC_LIBREBOTS_URL` 作为初始地址。

桌面头像素材更新后，可在仓库根目录运行 `npm --prefix expo run sync-avatars` 更新原生端素材。

| 环境 | 地址示例 |
| --- | --- |
| Android 模拟器 | `http://10.0.2.2:3000` |
| iOS 模拟器 | `http://127.0.0.1:3000` |
| 局域网真机 | `http://192.168.1.50:5173`，替换成服务器的局域网 IP |
| HTTPS 服务 | `https://librebots.example.com` |

Docker 的 Web 服务默认绑定在本机。局域网真机访问时，在仓库根目录的 `.env` 设置 `WEB_BIND_ADDRESS` 为服务器的局域网 IP，再运行 `docker compose --profile web up -d --build web`。对外访问时，通过带认证的 HTTPS 代理发布 Web 服务。
