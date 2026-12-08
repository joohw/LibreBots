# LibreBots Expo 客户端

频道列表和聊天由 React Native 渲染，通过 `/api` 直接访问 LibreBots。频道、消息、Bot 和已读状态由服务器处理。移动端可以连接独立运行的 API，也可以连接同源转发 `/api` 的 Web 服务。

原生连接界面的样式参考见 [Expo 界面约定](DESIGN.md)。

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
