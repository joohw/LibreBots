import Demo from "../demo";

const features = [
  { title: "在频道里协作", description: "为不同工作创建 Bot，把它们加入同一频道。用 @ 指定要处理任务的 Bot，让团队在同一处查看讨论与结果。" },
  { title: "让任务按时运行", description: "设置一次性提醒，或用 Cron 安排工作日巡检、每周简报。服务器按指定时区调度，Bot 将结果发回目标频道。" },
  { title: "部署在自己的服务器", description: "用 Docker Compose 在本机或自有服务器部署。服务和频道数据由你管理，模型和运行时按自己的配置接入。" },
];

export const metadata = { title: "产品｜LibreBots" };

export default function ProductPage() {
  return (
    <>
      <section className="container section product-section" id="preview" aria-labelledby="preview-title">
        <div className="section-intro">
          <h1 id="preview-title">在频道里和 Bot 协作</h1>
          <p>选一个场景，看看 Bot 如何处理同一条发布任务，或按工作日计划把巡检结果发回频道。</p>
        </div>
        <div className="preview"><Demo /></div>
      </section>

      <section className="container capabilities" id="features" aria-label="核心功能">
        <div className="feature-grid">
          {features.map(({ title, description }) => (
            <article className="feature" key={title}>

              <h2>{title}</h2>
              <p>{description}</p>
            </article>
          ))}
        </div>
      </section>
    </>
  );
}
