/** Provided by build/painters.ts from the reviewed drawing code in learn/k100. */
declare module 'virtual:painters' {
  import type { Motion } from './words';
  type Story = (time: number) => void;
  interface Painters {
    images: Record<string, HTMLImageElement>;
    plan: Record<string, Motion | undefined>;
    sheetOf: Record<string, string | undefined>;
    stories: Record<string, Story | undefined>;
    paintScene: (story: Story, time: number, mode: 'story') => void;
    pen: CanvasRenderingContext2D | null;
  }
  /** Plans that arrive with the private deck join the ones built into the app. */
  export function painters(canvas: HTMLCanvasElement, added?: Record<string, Motion>): Painters;
}
