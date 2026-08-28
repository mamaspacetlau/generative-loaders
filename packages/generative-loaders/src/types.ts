export type TextLoaderVariant =
  | "decode"
  | "typewriter"
  | "skeleton"
  | "cascade"
  | "focus"
  | "wipe"
  | "flip"
  | "redact"
  | "line"
  | "terminal"
  | "wave"
  | "dissolve"
  | "slice"
  | "tracking"
  | "coalesce"
  | "fragments";

export interface TextLoaderProps {
  text: string;
  variant: TextLoaderVariant;
  speed?: number;
  color?: string;
  paused?: boolean;
  className?: string;
  "aria-label"?: string;
}

export type InlineLoaderVariant =
  | "glyph"
  | "matrix"
  | "orbit"
  | "ripple"
  | "signal"
  | "spark"
  | "rotor"
  | "pixel-drift"
  | "chomp"
  | "snake"
  | "fold"
  | "gravity"
  | "domino"
  | "aperture"
  | "dot-pulse"
  | "vortex"
  | "halo"
  | "count-up";

export interface InlineLoaderProps {
  variant: InlineLoaderVariant;
  size?: number | string;
  speed?: number;
  color?: string;
  paused?: boolean;
  className?: string;
  /** Adds an accessible status label. Omit when adjacent text already names the activity. */
  label?: string;
}

export type ImageLoaderVariant =
  | "skeleton"
  | "bands"
  | "tiles"
  | "scan"
  | "pixel-grid"
  | "resolution"
  | "coalesce"
  | "diffusion"
  | "raster"
  | "bloom"
  | "focus"
  | "shutter";

export interface ImageLoaderProps {
  variant: ImageLoaderVariant;
  /** Frame width. Height follows from `ratio`. */
  size?: number | string;
  /** Width-to-height ratio of the frame, as `1.5`, `"3/2"`, or `"3 / 2"`. Defaults to a square. */
  ratio?: number | string;
  /** Columns in the grid reveals (`tiles`, `pixel-grid`, `resolution`). Rows follow from `ratio` so cells stay square. */
  columns?: number;
  /** Particles in the scattered reveals (`diffusion`, `coalesce`). */
  particles?: number;
  /** How much of the frame a field spans, from `0.1` to `1`. At `1` a grid runs edge to edge and the outermost particles reach the frame's edges. */
  spread?: number;
  /** Shape of a field's own units: the cells of the grid reveals, and the particles of `diffusion` and `coalesce`, which ship round at `"50%"`. Set `0` for square. Numbers are pixels. */
  cellRadius?: number | string;
  speed?: number;
  color?: string;
  radius?: number | string;
  paused?: boolean;
  className?: string;
  /** Accessible status text for the image-generation activity. */
  label?: string;
}
