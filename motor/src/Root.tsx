import React from "react";
import { Composition } from "remotion";
import { Video } from "./engine/Video";
import { TOTAL, FPS } from "./engine/engine";
export const Root: React.FC = () => (
  <Composition id="Video" component={Video} durationInFrames={TOTAL} fps={FPS} width={1080} height={1920} />
);
