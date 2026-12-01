/** No imports: safe to load from the cinematic engine and from Enhanced chunks. */
const LOGICAL_W = 390;
const LOGICAL_H = 844;
const HEIGHT_VH = 70;

/**
 * Where c6's phone screen sits (STORY-CONTRACT.md, c5 to c6): a 390x844 logical screen scaled to
 * 70% of the viewport height, centred. At c6 progress 0.15 the cinematic phone's screen rectangle
 * should match it; from there the DOM phone takes over. The CSS lengths are what the product build
 * uses (`left` is relative to the full-width stage, so it ignores a classic scrollbar); `rect()`
 * gives the same rectangle in pixels for a stage of the given size (use the stage's clientWidth
 * and the viewport height the canvas uses).
 */
export const PHONE_FRAME = {
  logicalWidth: LOGICAL_W,
  logicalHeight: LOGICAL_H,
  heightVh: HEIGHT_VH,
  left: `calc(50% - ${HEIGHT_VH / 2}vh * ${LOGICAL_W} / ${LOGICAL_H})`,
  top: `${(100 - HEIGHT_VH) / 2}vh`,
  width: `calc(${HEIGHT_VH}vh * ${LOGICAL_W} / ${LOGICAL_H})`,
  height: `${HEIGHT_VH}vh`,
  rect(stageWidth: number, viewportHeight: number) {
    const height = (viewportHeight * HEIGHT_VH) / 100;
    const width = (height * LOGICAL_W) / LOGICAL_H;
    return {
      left: (stageWidth - width) / 2,
      top: (viewportHeight - height) / 2,
      width,
      height,
    };
  },
} as const;
