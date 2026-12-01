import type { FC } from "react";
import type { ChapterProps } from "./contract";

/**
 * The bridge to the product build's chapters (STORY-CONTRACT.md, Registration). While
 * `motion/chapters-product/index.ts` does not exist yet, every product chapter shows a placeholder.
 * When it lands, replace the object below with:
 *   export { productChapters } from "../chapters-product";
 */
export type ProductId = "c6" | "c7" | "c8" | "c9" | "c10";
export type ProductChapters = Partial<
  Record<ProductId, { Static: FC; Enhanced: FC<ChapterProps> }>
>;

export const productChapters: ProductChapters = {};
