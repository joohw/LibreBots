"use client";

import { useState } from "react";
import { ChannelMessages, SendButton } from "./channel-ui";

const schedule = [
  { time: "08:50", event: "关闭客户端" },
  { time: "09:00", event: "服务器启动巡检" },
  { time: "09:01", event: "结果发回频道" },
];

const phoneTasks = [
  { request: "检查 API 和数据库", reply: "API 正常响应，数据库连接正常。" },
  { request: "汇总本周发布进度", reply: "发布说明已完成，回滚步骤待复核。" },
];

function ScheduleDemo() {
  const [step, setStep] = useState(-1);
  const current = schedule[step];

  return (
    <article className="workflow workflow-schedule" aria-labelledby="schedule-demo">
      <h3 id="schedule-demo">24 小时在线</h3>
      <p>服务器保持运行，关闭客户端也能照常巡检。</p>
      <div className="schedule-clock">
        <time className="demo-clock" dateTime={current?.time ?? "08:49"}>{current?.time ?? "08:49"}</time>
        <span className="server-status">服务器在线</span>
      </div>
      <ol className="schedule-events" aria-label="巡检时间线">
        {schedule.map(({ time, event }, index) => (
          <li key={time} data-complete={index <= step}>
            <time dateTime={time}>{time}</time>
            <span>{event}</span>
          </li>
        ))}
      </ol>
      <div className="workflow-footer">
        <p role="status">
          {step === 2 ? "巡检结果：API、数据库均正常" : current?.event ?? "巡检计划：每天 09:00"}
        </p>
        <button className="button workflow-button" type="button" onClick={() => setStep(step === 2 ? -1 : step + 1)}>
          {["关闭客户端", "快进到 09:00", "查看结果", "重播"][step + 1]}
        </button>
      </div>
    </article>
  );
}

function PhoneDemo() {
  const [choice, setChoice] = useState("0");
  const [sent, setSent] = useState(null);

  function sendTask(event) {
    event.preventDefault();
    setSent(phoneTasks[Number(choice)]);
  }

  return (
    <article className="workflow workflow-phone" aria-labelledby="phone-demo">
      <h3 id="phone-demo">手机上就能派任务</h3>
      <p>在频道里 @ Bot，从手机接收任务结果。</p>
      <div className="phone-conversation">
        <h4 className="channel-heading">运维频道</h4>
        <ChannelMessages messages={sent
          ? [{ text: `@巡检助手 ${sent.request}` }, { bot: "巡检助手", text: sent.reply }]
          : [
              { text: "@巡检助手 上次巡检是什么时候？" },
              { bot: "巡检助手", text: "今天 09:00 已完成巡检。你可以用手机再发一条任务。" },
            ]}
        />
        <form className="phone-composer" onSubmit={sendTask}>
          <select aria-label="选择示例任务" value={choice} onChange={(event) => setChoice(event.target.value)}>
            {phoneTasks.map(({ request }, index) => (
              <option value={String(index)} key={request}>@巡检助手 {request}</option>
            ))}
          </select>
          <SendButton />
        </form>
      </div>
    </article>
  );
}

export default function WorkflowDemos() {
  return (
    <section className="container workflows" id="try" aria-labelledby="workflow-title">
      <h2 id="workflow-title">LibreBots 能做什么</h2>
      <div className="workflow-grid">
        <ScheduleDemo />
        <PhoneDemo />
      </div>
    </section>
  );
}
