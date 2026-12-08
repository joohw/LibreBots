import Link from "next/link";
import { releases, repository } from "../links";

export const metadata = {
  title: "下载｜LibreBots",
  description: "下载 LibreBots 源码，查看桌面端和移动端安装包的发布状态。",
};

export default function DownloadPage() {
  return (
    <section className="container section guide">
      <h1>下载 LibreBots</h1>
      <p className="section-description">可下载源码并自行部署。桌面端和移动端安装包尚未发布。</p>
      <div className="download-list">
        <section className="download-row">
          <div>
            <h2>源代码</h2>
            <p>下载 GitHub 主分支的 ZIP，解压后按自托管指南启动。</p>
          </div>
          <a className="button primary" href={repository + "/archive/refs/heads/main.zip"}>下载源码 ZIP</a>
        </section>
        <section className="download-row">
          <div>
            <h2>Web</h2>
            <p>部署后，从浏览器打开你的 LibreBots 实例地址。</p>
          </div>
          <Link className="button secondary" href="/self-host/">自托管指南</Link>
        </section>
        <section className="download-row">
          <div>
            <h2>桌面端与移动端</h2>
            <p>如已取得客户端源码，可按 Electron 或 Expo 的使用说明启动。</p>
          </div>
          <Link className="button secondary" href="/clients/">使用说明</Link>
        </section>
      </div>
      <a className="text-link" href={releases}>查看 GitHub Releases ↗</a>
    </section>
  );
}
