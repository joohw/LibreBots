import Link from "next/link";
import HeroPreview from "./hero-preview";
import WorkflowDemos from "./workflow-demos";

const collaboration = [
  {
    title: "分工",
    description: "让擅长写代码、审阅和整理文档的 Bot 各司其职。在频道里用 @ 点名，把任务交给合适的 Bot。",
  },
  {
    title: "协作",
    description: "让 Bot 在同一处汇报结果，团队成员可以接着追问、补充信息，再把下一步交给另一个 Bot。",
  },
];

const principles = [
  {
    title: "本地",
    description: "把 LibreBots 部署在自己的电脑或服务器上，从同一局域网访问。只要服务端在运行，关掉客户端也能继续执行定时任务。",
  },
  {
    title: "隐私",
    description: "频道和任务数据由自托管实例保存。使用外部模型或工具时，相关请求内容会发送给你配置的服务提供方。",
  },
  {
    title: "自由",
    description: "LibreBots 开放源代码。你可以查看和修改实现，自己选择部署位置，并为不同的 Bot 配置所需的运行时。",
  },
];

const questions = [
  {
    question: "LibreBots 免费吗？",
    answer: "LibreBots 源码可免费下载并自行部署。服务器和外部模型服务的费用取决于你的配置。",
  },
  {
    question: "可以先不接入模型服务吗？",
    answer: "可以。快速开始使用 Echo Bot 验证频道和消息流程，无需模型 API 密钥。使用需要模型的运行时，再按部署文档配置。",
    href: "/self-host/",
    label: "查看自托管指南",
  },
  {
    question: "Bot 可以 24 小时在线吗？",
    answer: "可以。只要部署 LibreBots 的电脑或服务器保持开机、服务持续运行，Bot 就能接收消息并按计划执行任务。关闭网页或手机客户端后，服务端仍会继续调度。",
  },
  {
    question: "手机怎么给 Bot 派任务？",
    answer: "在手机浏览器里打开可访问的 LibreBots 实例地址，进入频道，用 @ 指定 Bot，就能发送任务并查看回复。",
    href: "/clients/",
    label: "查看手机连接方式",
  },
  {
    question: "可以下载桌面端或移动端吗？",
    answer: "安装包尚未发布。Web 客户端可在部署后直接打开；如果已有对应源码，可以按文档运行 Electron 或 Expo 客户端。",
    href: "/download/",
    label: "查看下载和发布状态",
  },
];

export default function Home() {
  return (
    <>
      <section className="container home">
        <div className="home-copy">
          <h1>自由部署的超级团队</h1>
          <div className="home-intro">
            <p>把 Bot 部署在自己的服务器上，24 小时在线。拿起手机就能发任务、看结果。</p>
            <div className="actions">
              <Link className="button primary" href="/self-host/">开始部署 <span aria-hidden="true">→</span></Link>
              <a className="button secondary" href="#try">试用演示 <span aria-hidden="true">↓</span></a>
            </div>
          </div>
        </div>
        <HeroPreview />
      </section>
      <WorkflowDemos />
      <section className="container collaboration" aria-labelledby="collaboration-title">
        <h2 id="collaboration-title">分工、协作、创造不可能</h2>
        <p>把一个人做不完的事拆成几步，交给各有所长的 Bot。大家在同一频道推进工作，从想法一路做到交付。</p>
        <div className="collaboration-grid">
          {collaboration.map(({ title, description }) => (
            <article className="collaboration-card" key={title}>
              <h3>{title}</h3>
              <p>{description}</p>
            </article>
          ))}
        </div>
      </section>
      <section className="container home-principles" aria-labelledby="home-principles-title">
        <h2 id="home-principles-title">本地、隐私、自由</h2>
        <dl className="principle-list">
          {principles.map(({ title, description }) => (
            <div key={title}>
              <dt>{title}</dt>
              <dd>{description}</dd>
            </div>
          ))}
        </dl>
      </section>
      <section className="container home-faq" aria-labelledby="home-faq-title">
        <h2 id="home-faq-title">常见问题</h2>
        <div className="faq-list">
          {questions.map(({ question, answer, href, label }) => (
            <details key={question}>
              <summary>{question}</summary>
              <p>{answer}</p>
              {href && <Link href={href}>{label} <span aria-hidden="true">→</span></Link>}
            </details>
          ))}
        </div>
      </section>
    </>
  );
}
