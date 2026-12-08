"use client";

import { useEffect, useRef, useState } from "react";
import { BotAvatar, ChannelMessages, SendButton } from "./channel-ui";

const channels = [
  {
    name: "版本发布",
    bot: "发布文档",
    messages: [
      { text: "@代码审阅 检查本次改动，@发布文档 把上线步骤整理到这里。" },
      { bot: "代码审阅", text: "登录和文件上传的回归测试已通过。发布前还需要确认数据库迁移的回滚步骤。" },
      { bot: "发布文档", text: "发布清单已整理。先备份数据库，再执行迁移并检查服务状态，回滚步骤也已补齐。" },
    ],
  },
  {
    name: "每日巡检",
    bot: "巡检助手",
    messages: [
      { text: "@巡检助手 工作日上午 9 点汇总服务状态，发回这个频道。" },
      { bot: "巡检助手", text: "已安排工作日 09:00 执行，时区为 Asia/Shanghai。" },
      { bot: "巡检助手", text: "09:00 巡检完成。API、数据库和 Redis 均可访问。" },
    ],
  },
  {
    name: "项目周报",
    bot: "发布文档",
    messages: [
      { text: "@发布文档 给这周的进展整理一份周报。" },
      { bot: "发布文档", text: "本周完成登录回归测试和新版发布说明。下周优先验证数据库迁移与回滚。" },
    ],
  },
];

export default function HeroPreview() {
  const [channel, setChannel] = useState(channels[0]);
  const [draft, setDraft] = useState("");
  const [extraMessages, setExtraMessages] = useState({});
  const history = useRef(null);
  const currentMessages = extraMessages[channel.name];

  useEffect(() => {
    const list = history.current;
    if (list) list.scrollTop = currentMessages?.length ? list.scrollHeight : 0;
  }, [channel, currentMessages]);

  function submitMessage(event) {
    event.preventDefault();
    const text = draft.trim();
    if (!text) return;
    setExtraMessages((previous) => ({
      ...previous,
      [channel.name]: [
        ...(previous[channel.name] ?? []),
        { text },
        { bot: channel.bot, text: "收到。这条消息已添加到演示频道。" },
      ],
    }));
    setDraft("");
  }

  return (
    <section className="hero-preview" aria-label="LibreBots 频道演示">
      <div className="preview-sidebar">
        <strong>LibreBots</strong>
        <div className="preview-channel-list" role="group" aria-label="切换演示频道">
          {channels.map((item) => (
            <button key={item.name} type="button" aria-pressed={item === channel} onClick={() => {
              setChannel(item);
              setDraft("");
            }}>
              <BotAvatar name={item.bot} />
              <span>{item.name}</span>
            </button>
          ))}
        </div>
      </div>
      <div className="preview-conversation">
        <h2 className="channel-heading">{channel.name}</h2>
        <div className="preview-history" ref={history}>
          <ChannelMessages messages={[...channel.messages, ...(currentMessages ?? [])]} />
        </div>
        <form className="preview-composer" onSubmit={submitMessage}>
          <input aria-label="演示消息" placeholder="发送一条演示消息" value={draft} maxLength={300} onChange={(event) => setDraft(event.target.value)} />
          <SendButton disabled={!draft.trim()} />
        </form>
      </div>
    </section>
  );
}
