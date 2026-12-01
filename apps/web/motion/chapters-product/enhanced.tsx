"use client";

import dynamic from "next/dynamic";
import type { ChapterProps } from "../story/contract";

/*
 * Each chapter's motion is its own chunk, loaded on the client only when the cinematic build mounts
 * it. The wrappers are plain function components so they fit `FC<ChapterProps>`.
 */
const C6 = dynamic(() => import("./c6/Enhanced"), { ssr: false });
const C7 = dynamic(() => import("./c7/Enhanced"), { ssr: false });
const C8 = dynamic(() => import("./c8/Enhanced"), { ssr: false });
const C9 = dynamic(() => import("./c9/Enhanced"), { ssr: false });
const C10 = dynamic(() => import("./c10/Enhanced"), { ssr: false });

export function C6Enhanced(props: ChapterProps) {
  return <C6 {...props} />;
}
export function C7Enhanced(props: ChapterProps) {
  return <C7 {...props} />;
}
export function C8Enhanced(props: ChapterProps) {
  return <C8 {...props} />;
}
export function C9Enhanced(props: ChapterProps) {
  return <C9 {...props} />;
}
export function C10Enhanced(props: ChapterProps) {
  return <C10 {...props} />;
}
