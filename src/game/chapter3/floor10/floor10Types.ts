/** A sprite sheet split into pages of at most 4096 × 4096 (frame order kept: page 1 holds frames 0…n−1, …). */
export type Floor10SheetPage = { src: string; cols: number; rows: number; frames: number };
export type Floor10Sheet = {
  frameW: number;
  frameH: number;
  frames: number;
  fps: number;
  loop: boolean;
  pages: readonly Floor10SheetPage[];
  meta: Record<string, unknown>;
};

/** page + cell of a frame index */
export function locateFrame(sheet: Floor10Sheet, index: number): { page: Floor10SheetPage; col: number; row: number } {
  const total = sheet.pages.reduce((sum, page) => sum + page.frames, 0);
  let i = Math.max(0, Math.min(total - 1, index + Number(sheet.meta.sliceFrom ?? 0)));
  for (const page of sheet.pages) {
    if (i < page.frames) return { page, col: i % page.cols, row: Math.floor(i / page.cols) };
    i -= page.frames;
  }
  const last = sheet.pages[sheet.pages.length - 1];
  return { page: last, col: (last.frames - 1) % last.cols, row: Math.floor((last.frames - 1) / last.cols) };
}

/** 1-based frame numbers in the PixelFX READMEs / JSON → 0-based index */
export const frame1 = (oneBased: number) => Math.max(0, oneBased - 1);
