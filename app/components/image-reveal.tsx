"use client";

import { useState, type AnimationEvent, type CSSProperties } from "react";
import type { ImageLoaderVariant } from "@mamaspace/generative-loaders";

// The mosaic reveals hand each cell its own slice of the result: each holds a
// frame-sized layer, cover-cropped exactly as the delivered <img> is, shifted so the
// cell's own slice shows through. Sizing the image against the frame rather than the
// cell is what keeps it from being stretched to the grid's shape.
function mosaic(columns: number, rows: number) {
  const centerX = (columns - 1) / 2;
  const centerY = (rows - 1) / 2;
  const cells = Array.from({ length: columns * rows }, (_, index) => {
    const x = index % columns;
    const y = Math.floor(index / columns);
    return { index, x, y, distance: Math.abs(x - centerX) + Math.abs(y - centerY) };
  });
  // Rings count outward from whichever cell sits closest to the centre, which is a
  // half step out on even-sided grids and dead centre on odd ones.
  const nearest = Math.min(...cells.map((cell) => cell.distance));
  return cells.map((cell) => ({ ...cell, ring: cell.distance - nearest }));
}

// Bands and raster resolve as full-width bars rather than tiles, so they divide one
// axis only and carry no cell shape to keep square. Both hold their total stagger
// fixed as the count grows, so a fine reveal keeps the pace of a coarse one.
function barCells(count: number, stagger: number) {
  return Array.from({ length: count }, (_, index) => ({
    index,
    // A hair of overlap keeps seams from showing between bars.
    height: `${100 / count + .001}%`,
    top: `${index * 100 / count}%`,
    position: count > 1 ? `${index / (count - 1) * 100}%` : "0%",
    scale: `${count * 100}%`,
    delay: `${count > 1 ? index / (count - 1) * stagger : 0}s`,
    offset: index % 2 === 0 ? "-12%" : "12%",
  }));
}

const defaultBands = 3;
const defaultLines = 8;
// Total stagger the original per-index delays produced at the shipped counts.
const bandStagger = .14;
const lineStagger = .126;

// Diffusion has no loader grid to inherit — its loader is measured in particles — so
// it picks its own. Holding a fixed 5 x 5 would stretch each cell to the frame's
// ratio, so the grid is chosen for square cells at roughly the same density.
const diffusionDensity = 25;

function squareGrid(target: number, ratio: number) {
  let best = { columns: 1, rows: 1, score: Infinity };
  for (let columns = 1; columns <= 16; columns += 1) {
    const rows = Math.max(1, Math.round(columns / ratio));
    // Squareness leads; staying near the intended density only breaks ties.
    const score = Math.abs((columns / rows) / ratio - 1) + Math.abs(columns * rows - target) / target * .35;
    if (score < best.score) best = { columns, rows, score };
  }
  return best;
}

// Total stagger the original modular walk produced, kept so the reveal keeps its pace.
const diffusionSpread = .528;
const goldenFraction = .6180339887498949;

// A small seeded generator, so one roll per reveal fixes the whole field. Seeding
// beats calling Math.random per cell: the order then survives re-renders mid-reveal
// instead of jumping to a new arrangement part-way through.
function seededRandom(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = Math.imul(state ^ (state >>> 15), 1 | state);
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function diffusionField(columns: number, rows: number, seed: number) {
  const count = columns * rows;
  // A golden-ratio phase stays spread at every count, where `index * k % count`
  // collapses whenever k and the count share a factor.
  const delays = Array.from({ length: count }, (_, index) => ((index * goldenFraction) % 1) * diffusionSpread);
  // Diffusion reads as noise settling, so which cell lands when is rolled fresh for
  // every reveal. Only the assignment moves — the set of delays stays the spread one
  // above, so the pace holds and the last cell still finishes at `diffusionSpread`,
  // which is what revealDuration promises the caller.
  const random = seededRandom(seed);
  for (let index = count - 1; index > 0; index -= 1) {
    const swap = Math.floor(random() * (index + 1));
    [delays[index], delays[swap]] = [delays[swap], delays[index]];
  }
  return delays.map((delay, index) => ({
    index,
    x: index % columns,
    y: Math.floor(index / columns),
    delay,
  }));
}

/**
 * Marks a cell as landed, the moment its own animation ends.
 *
 * A cell still carrying an animated transform is a composited layer of its own, and
 * the browser rasterises those snapped to whole device pixels. On a frame that does
 * not start on a whole pixel that nudges each cell a fraction out of place, and they
 * all drop back at once when the reveal hands over — the warp. Retiring the animation
 * and stating the final values outright takes the cell off its own layer, so it paints
 * exactly where the delivered image does. Each cell settles as it lands, spread across
 * the reveal rather than all at the handoff, so the re-paint has nothing to show.
 */
function settleField(event: AnimationEvent<HTMLElement>, animationName: string, onComplete?: () => void) {
  if (event.animationName !== animationName || !(event.target instanceof HTMLElement) || event.target.tagName !== "I") return;

  event.target.dataset.settled = "true";
  const field = event.currentTarget;
  const settled = Number(field.dataset.settledCount ?? 0) + 1;
  field.dataset.settledCount = String(settled);
  if (settled === field.childElementCount) {
    field.dataset.settled = "true";
    onComplete?.();
  }
}

function settleDiffusion(event: AnimationEvent<HTMLElement>, onComplete?: () => void) {
  settleField(event, "image-resolve-diffusion", onComplete);
}

function settleTiles(event: AnimationEvent<HTMLElement>, onComplete?: () => void) {
  settleField(event, "image-resolve-tile", onComplete);
}

/** Divisions each reveal makes when nothing is passed, matching what shipped. */
export function revealDefaults(variant: ImageLoaderVariant, ratio = 1) {
  if (variant === "resolution") return { columns: 6, rows: 6 };
  if (variant === "diffusion") return squareGrid(diffusionDensity, ratio);
  if (variant === "bands") return { columns: 1, rows: defaultBands };
  if (variant === "raster") return { columns: 1, rows: defaultLines };
  return { columns: 4, rows: 4 };
}

/** Whether a reveal subdivides at all, and so has a count worth exposing. */
export function revealDivides(variant: ImageLoaderVariant) {
  return ["tiles", "pixel-grid", "resolution", "diffusion", "bands", "raster"].includes(variant);
}

// A cell's own animation runs for this share of the reveal duration. The staggered
// reveals then add a delay on top, so the last cell finishes well after the duration
// the CSS declares.
const cellSpan: Partial<Record<ImageLoaderVariant, number>> = {
  bands: 1, diffusion: .82, "pixel-grid": 1, raster: .65, resolution: .72, tiles: .66,
};

function outermostRing(columns: number, rows: number) {
  const offCentre = (columns % 2 === 0 ? .5 : 0) + (rows % 2 === 0 ? .5 : 0);
  return (columns - 1) / 2 + (rows - 1) / 2 - offCentre;
}

/**
 * How long a reveal actually takes to finish, in seconds.
 *
 * Hold the resolving phase open for at least this long. The declared duration only
 * covers one cell's animation — the outer cells start late, and some staggers are
 * authored as a share of the duration while others are fixed seconds, so the finish
 * has to be worked out rather than assumed. It grows with the tile count.
 */
export function revealDuration(variant: ImageLoaderVariant, { columns, rows, base = 1.05, ratio = 1 }: {
  columns?: number;
  rows?: number;
  base?: number;
  ratio?: number;
} = {}) {
  const shipped = revealDefaults(variant, ratio);
  const gridColumns = columns ?? shipped.columns;
  const gridRows = rows ?? shipped.rows;
  const span = cellSpan[variant] ?? 1;
  const stagger =
    variant === "tiles" ? outermostRing(gridColumns, gridRows) * base * .16
      : variant === "resolution" ? outermostRing(gridColumns, gridRows) * base * .055
        : variant === "pixel-grid" ? (gridColumns - 1 + gridRows - 1) * .045
          : variant === "diffusion" ? diffusionSpread
            : variant === "raster" ? lineStagger
              : variant === "bands" ? bandStagger
                : 0;
  return span * base + stagger;
}

/**
 * The generated result assembling itself in the shape the loader was holding.
 *
 * `columns` and `rows` set the reveal's own subdivisions. For the grid reveals
 * (tiles, pixel-grid, resolution) they default to matching the ImageLoader they hand
 * off from, so the cells that were pulsing become the cells that carry the image.
 * `diffusion` has no loader grid to inherit and picks a square one from the ratio;
 * `bands` and `raster` divide one axis only, and read `rows`.
 */
export function ImageReveal({ variant, columns, rows, ratio = 1, seed, onComplete }: {
  variant: ImageLoaderVariant;
  columns?: number;
  rows?: number;
  /** Frame ratio, used by the reveals that choose their own grid. */
  ratio?: number;
  /**
   * Fixes diffusion's scatter. Left off, each mount rolls its own, so a reveal shown
   * twice never repeats itself; pass one to pin the arrangement, as a test or a
   * recorded capture wants.
   */
  seed?: number;
  /** Called when a sliced reveal has painted its final cell. */
  onComplete?: () => void;
}) {
  // Rolled once per mount rather than per render: the reveal is mid-flight while the
  // parent may still be re-rendering, and a new order would restart the animation.
  const [rolledSeed] = useState(() => Math.floor(Math.random() * 4294967296));
  const shipped = revealDefaults(variant, ratio);
  const gridColumns = columns ?? shipped.columns;
  const gridRows = rows ?? shipped.rows;
  const grid = { "--resolve-columns": gridColumns, "--resolve-rows": gridRows } as CSSProperties;

  if (variant === "skeleton") return <span className="image-resolve-preview" />;
  if (variant === "bands") return <span className="image-resolve-bands" style={grid}>{barCells(gridRows, bandStagger).map(({ index, height, top, delay, offset }) => <i key={index} style={{ "--resolve-y": index, "--resolve-height": height, "--resolve-top": top, "--resolve-delay": delay, "--resolve-offset": offset } as CSSProperties} />)}</span>;
  if (variant === "tiles") return <span className="image-resolve-tiles" style={grid} onAnimationEnd={(event) => settleTiles(event, onComplete)}>{mosaic(gridColumns, gridRows).map(({ index, x, y, ring }) => <i key={index} style={{ "--resolve-x": x, "--resolve-y": y, "--resolve-ring": ring } as CSSProperties} />)}</span>;
  if (variant === "pixel-grid") return <span className="image-resolve-pixel-grid" style={grid}>{mosaic(gridColumns, gridRows).map(({ index, x, y }) => <i key={index} style={{ "--resolve-x": x, "--resolve-y": y, "--resolve-delay": `${(x + y) * .045}s` } as CSSProperties} />)}</span>;
  if (variant === "scan") return <span className="image-resolve-scan"><i /><b /></span>;
  if (variant === "resolution") return <span className="image-resolve-resolution" style={grid}>{mosaic(gridColumns, gridRows).map(({ index, x, y, ring }) => <i key={index} style={{ "--resolve-x": x, "--resolve-y": y, "--resolve-ring": ring } as CSSProperties} />)}</span>;
  if (variant === "coalesce") return <span className="image-resolve-preview" />;
  if (variant === "diffusion") return <span className="image-resolve-diffusion" style={grid} onAnimationEnd={(event) => settleDiffusion(event, onComplete)}>{diffusionField(gridColumns, gridRows, seed ?? rolledSeed).map(({ index, x, y, delay }) => <i key={index} style={{ "--resolve-x": x, "--resolve-y": y, "--resolve-delay": `${delay}s` } as CSSProperties} />)}</span>;
  if (variant === "raster") return <span className="image-resolve-raster" style={grid}>{barCells(gridRows, lineStagger).map(({ index, delay }) => <i key={index} style={{ "--resolve-y": index, "--resolve-delay": delay } as CSSProperties} />)}</span>;
  if (variant === "bloom") return <span className="image-resolve-bloom" />;
  if (variant === "focus") return <span className="image-resolve-focus" />;
  return <span className="image-resolve-shutter" style={{ "--resolve-columns": 2, "--resolve-rows": 1 } as CSSProperties}><i style={{ "--resolve-x": 0 } as CSSProperties} /><i style={{ "--resolve-x": 1 } as CSSProperties} /></span>;
}
