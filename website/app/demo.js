"use client";

import { useState } from "react";

const scenes = [
  { id: "release", label: "频道协作", description: "在版本发布频道里，代码审阅和发布文档两个 Bot 分别回复同一条任务。" },
  { id: "ops", label: "定时巡检", description: "巡检助手确认工作日的调度时间，并把一次巡检结果发回频道。" },
];

export default function Demo() {
  const [scene, setScene] = useState(scenes[0]);

  return (
    <div className="demo">
      <div className="scene-picker" role="group" aria-label="切换展示场景">
        {scenes.map((option) => (
          <button key={option.id} type="button" aria-pressed={scene.id === option.id} onClick={() => setScene(option)}>
            {option.label}
          </button>
        ))}
      </div>
      <picture className="preview-image">
        <source media="(max-width: 640px)" srcSet={`/preview/${scene.id}-mobile.png`} width="645" height="855" />
        {/* Native picture switches between two distinct captures, not a resized desktop image. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`/preview/${scene.id}-desktop.png`} alt={scene.description} width="1728" height="1080" fetchPriority="high" />
      </picture>
    </div>
  );
}
