/** Provided by build/painters.ts from the reviewed drawing code in learn/k100. */
declare module 'virtual:painters' {
  type Story = (time: number) => void;
  interface Painters {
    images: Record<string, HTMLImageElement>;
    /** By sense: the story name, its length in milliseconds and a spoken description. */
    plan: Record<
      string,
      [story: string, duration: number, label: string, ...unknown[]] | undefined
    >;
    sheetOf: Record<string, string | undefined>;
    stories: Record<string, Story | undefined>;
    paintScene: (story: Story, time: number, mode: 'story') => void;
    pen: CanvasRenderingContext2D | null;
  }
  export function painters(canvas: HTMLCanvasElement): Painters;
}
