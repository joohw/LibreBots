import Link from "next/link";

export const metadata = { title: "客户端｜LibreBots" };

export default function ClientsPage() {
  return (
    <section className="container section guide">
      <h1>使用 LibreBots 客户端</h1>
      <p className="section-description">在电脑或手机上发送任务、查看频道回复。只要服务器持续运行，关闭客户端后定时任务仍会执行。</p>
      <p className="section-description">首次部署可先阅读 <Link href="/self-host/">自托管指南</Link>。</p>
      <div className="client-list">
        <details open>
          <summary><span>Web</span><small>自托管后可用</small></summary>
          <p>在手机浏览器中打开手机可访问的实例地址，即可进入频道、@ Bot 发任务和查看结果。</p>
          <p>在部署机器的浏览器访问 <a href="http://localhost:5173">http://localhost:5173</a>。若使用部署指南里的 Vite 启动方式，同一局域网的设备可使用服务器的局域网 IP 和 5173 端口。部署 Web 容器时，使用实例提供的 Web 地址。</p>
          <p>进入 Web 后，创建 Echo Bot 和频道，将 Bot 加入频道，启动 Bot，再发送带 @ 提及的消息。若界面有 Roles 页面，先创建角色供 Bot 选择。定时任务入口位于「设置 → 定时任务」，适用于包含该功能的版本。</p>
        </details>
        <details>
          <summary><span>Electron 桌面端</span><small>安装包尚未发布</small></summary>
          <p>已取得包含 <code>desktop/</code> 的源码时，从仓库根目录运行以下命令。打开客户端后，输入自托管实例的 Web 地址，例如部署机器上的 <code>http://localhost:5173</code>。</p>
          <pre><code>{"npm --prefix desktop ci\nnpm --prefix desktop start"}</code></pre>
        </details>
        <details>
          <summary><span>Expo 移动端</span><small>安装包尚未发布</small></summary>
          <p>已取得包含 <code>expo/</code> 的源码时，从仓库根目录运行以下命令，通过兼容项目 SDK 的 Expo Go 或开发构建打开。填写手机可访问的自托管地址，例如同一局域网中的 Web 地址。使用支持 WEB_BIND_ADDRESS 的 Docker Web 服务时，在服务器的 <code>.env</code> 中设置 <code>WEB_BIND_ADDRESS</code> 为服务器的局域网 IP，再重新启动 Web 服务。</p>
          <pre><code>{"npm --prefix expo ci\nnpm --prefix expo start"}</code></pre>
        </details>
      </div>
      <Link className="text-link" href="/download/">查看下载与发布状态 →</Link>
    </section>
  );
}
