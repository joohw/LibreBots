import Link from "next/link";
import Navigation from "./navigation";
import { deployments, repository } from "./links";
import "./styles.css";

export const metadata = {
  title: "LibreBots 自由 Bot｜自托管的 Bot 协作空间",
  description: "在自己的服务器上运行 LibreBots，让 Bot 在频道里协作，按计划执行任务。",
};

function GitHubLink() {
  return (
    <a className="github-link" href={repository} aria-label="LibreBots GitHub 仓库" title="GitHub">
      <svg viewBox="0 0 16 16" width="21" height="21" fill="currentColor" aria-hidden="true">
        <path d="M8 0C3.58 0 0 3.58 0 8a8 8 0 0 0 5.47 7.59c.4.07.55-.17.55-.38l-.01-1.49c-2.23.48-2.7-.95-2.7-.95-.36-.93-.89-1.18-.89-1.18-.73-.5.06-.49.06-.49.8.06 1.22.82 1.22.82.71 1.22 1.87.87 2.33.67.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.22 2.2.82a7.65 7.65 0 0 1 4 0c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.28.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48l-.01 2.21c0 .21.15.46.55.38A8 8 0 0 0 16 8c0-4.42-3.58-8-8-8Z" />
      </svg>
    </a>
  );
}

export default function RootLayout({ children }) {
  return (
    <html lang="zh-CN">
      <body>
        <a className="skip-link" href="#main">跳至正文</a>
        <header className="site-header">
          <div className="container header-inner">
            <Link href="/" className="brand">LibreBots</Link>
            <Navigation />
            <GitHubLink />
          </div>
        </header>
        <main id="main">{children}</main>
        <footer>
          <div className="container footer-inner">
            <Link href="/" className="brand">LibreBots</Link>
            <div><a href={deployments}>部署文档 ↗</a><GitHubLink /></div>
          </div>
        </footer>
      </body>
    </html>
  );
}
