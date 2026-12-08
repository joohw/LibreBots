# LibreBots 官网

官网是独立的 Next.js 应用。需要 Node.js 22.12 或更高版本。

```sh
cd website
npm ci
npm run dev -- --hostname 127.0.0.1
```

打开 [http://127.0.0.1:3100](http://127.0.0.1:3100)。

运行 `npm run build` 生成 `out/`。发布时将该目录交给静态站点托管服务，站点根路径指向 `out/`。

首页的产品预览来自仓库内的 Web 客户端。截图分别使用桌面和手机视口，频道、消息和 Bot 使用本地示例数据。截图中的 Bot 头像授权见 `public/preview/avatar-license.txt`。
