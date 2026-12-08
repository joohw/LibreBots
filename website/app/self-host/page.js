import Link from "next/link";
import { deployments } from "../links";

export const metadata = { title: "自托管｜LibreBots" };

export default function SelfHostPage() {
  return (
    <article className="container section guide">
      <h1>部署 LibreBots</h1>
      <p className="section-description">需要 Git、Docker Compose 和 Node.js 22（含 npm）。在运行 Docker 的机器上执行以下命令。</p>
      <ol className="guide-steps">
        <li>
          <h2>准备项目与配置</h2>
          <pre><code>{`git clone https://github.com/joohw/LibreBots.git
cd LibreBots
cp .env.example .env`}</code></pre>
          <p>打开 <code>.env</code>，将 <code>MAGPIE_HOST_CONFIG_PATH</code> 设置为本机上可写的 Magpie 配置目录的绝对路径。</p>
        </li>
        <li>
          <h2>构建 Echo 并启动 API</h2>
          <pre><code>{`cd runtimes/echo
npm install --workspaces=false
npm run build --workspaces=false
docker build -t multi-agent/echo-runtime:latest .
cd ../..
docker compose up -d --build api`}</code></pre>
        </li>
        <li>
          <h2>启动 Web 客户端</h2>
          <pre><code>{`npm install
npm run dev --workspace @multi-agent/web`}</code></pre>
          <p>保持终端运行，然后在部署机器上打开 <a href="http://localhost:5173">localhost:5173</a>。</p>
        </li>
      </ol>
      <div className="guide-links">
        <a href={deployments}>完整部署文档 ↗</a>
        <Link href="/clients/">客户端连接说明 →</Link>
      </div>
    </article>
  );
}
