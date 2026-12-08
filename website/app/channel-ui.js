import Image from "next/image";

const avatars = {
  代码审阅: "review",
  发布文档: "docs",
  巡检助手: "ops",
};

export function BotAvatar({ name }) {
  return (
    <Image className="channel-avatar" src={`/preview/${avatars[name]}.svg`} alt="" width={28} height={28} unoptimized />
  );
}

export function ChannelMessages({ messages }) {
  return (
    <ol className="channel-messages" aria-live="polite">
      {messages.map(({ bot, text }, index) => (
        <li className={bot ? "channel-message bot-message" : "channel-message own-message"} key={index}>
          {bot && <BotAvatar name={bot} />}
          <div className="message-bubble">
            <p>{text}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}

export function SendButton({ disabled = false }) {
  return (
    <button className="demo-send" type="submit" aria-label="发送" disabled={disabled}>
      <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M12 19V5m-7 7 7-7 7 7" />
      </svg>
    </button>
  );
}
