import React from "react";
import { Composition } from "remotion";
import { Master } from "./Master";
import { DUR, FPS, H, W } from "./theme";

export const RemotionRoot: React.FC = () => {
  return (
    <>
      <Composition
        id="WarmthIntro"
        component={Master}
        durationInFrames={DUR * FPS}
        fps={FPS}
        width={W}
        height={H}
      />
      {/* 草稿：30fps，用來快速檢查節奏 */}
      <Composition
        id="WarmthIntroDraft"
        component={Master}
        durationInFrames={DUR * 30}
        fps={30}
        width={W}
        height={H}
      />
    </>
  );
};
