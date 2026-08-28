"use client";

import { ImageLoader, type ImageLoaderVariant } from "@mamaspace/generative-loaders";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { BrandMark } from "../components/brand-mark";
import { GitHubButton } from "../components/github-button";
import { ImageReveal, revealDefaults, revealDivides, revealDuration } from "../components/image-reveal";

const imageVariants: ImageLoaderVariant[] = [
  "skeleton", "bands", "tiles", "scan", "pixel-grid", "resolution",
  "coalesce", "diffusion", "raster", "bloom", "focus", "shutter",
];

const ratioPresets = [
  { label: "1:1", value: "1/1" },
  { label: "4:3", value: "4/3" },
  { label: "3:2", value: "3/2" },
  { label: "16:9", value: "16/9" },
  { label: "21:9", value: "21/9" },
  { label: "4:5", value: "4/5" },
  { label: "2:3", value: "2/3" },
  { label: "9:16", value: "9/16" },
];

const gridVariants = new Set<ImageLoaderVariant>(["tiles", "pixel-grid", "resolution"]);
const scatterVariants = new Set<ImageLoaderVariant>(["diffusion", "coalesce"]);

type Delivery = "loader" | "cycle" | "image";
type Phase = "loading" | "resolving" | "delivered";

const deliveryModes: Array<{ value: Delivery; label: string }> = [
  { value: "loader", label: "Loading" },
  { value: "cycle", label: "Cycle" },
  { value: "image", label: "Delivered" },
];

const phaseLabels: Record<Phase, string> = {
  loading: "generating",
  resolving: "resolving",
  delivered: "image delivered",
};

// Matches the reveal duration the homepage hands its resolve layer.
const shippedRevealSeconds = 1.05;

// How long the finished image rests before the cycle generates again.
const restMs = 1000;

// Mirrors the clamping inside ImageLoader so the readout reports the geometry that
// actually renders rather than the raw input.
function readRatio(ratio: string) {
  const [width, height = "1"] = ratio.split("/");
  const value = Number(width) / Number(height);
  return Number.isFinite(value) && value > 0 ? Math.min(5, Math.max(.2, value)) : 1;
}

function derivedRows(columns: number, ratio: number) {
  return Math.min(16, Math.max(1, Math.round(columns / ratio)));
}

// How far a cell is from square. The reveal tiles the frame seamlessly, so a cell
// measures (width / columns) by (height / rows) and is square only when the grid's
// own ratio matches the frame's.
function cellError(columns: number, ratio: number) {
  return Math.abs((columns / derivedRows(columns, ratio)) / ratio - 1);
}

// Not every column count can divide a given ratio into squares — 16:9 asks six
// columns for 3.375 rows. Snap to the nearest count that lands within a hair of
// square, falling back to the least-bad one when the ratio is unkind.
function squareColumns(target: number, ratio: number) {
  const candidates = Array.from({ length: 11 }, (_, index) => index + 2)
    .map((columns) => ({ columns, error: cellError(columns, ratio) }));
  const square = candidates.filter((candidate) => candidate.error <= .04);
  const pool = square.length ? square : [candidates.reduce((a, b) => (a.error <= b.error ? a : b))];
  return pool.reduce((a, b) => (Math.abs(a.columns - target) <= Math.abs(b.columns - target) ? a : b)).columns;
}

function shippedColumns(variant: ImageLoaderVariant) {
  return variant === "resolution" ? 6 : 4;
}

function shippedParticles(variant: ImageLoaderVariant) {
  return variant === "coalesce" ? 24 : 28;
}

// How much of the frame each field covers as it shipped: the grids are inset by
// padding, and the scattered fields sit in an inset container reaching 8%-92%
// (diffusion) or a 49% radius (coalesce).
function shippedSpread(variant: ImageLoaderVariant) {
  if (variant === "resolution") return .84;
  if (variant === "tiles" || variant === "pixel-grid") return .86;
  return Number((.86 * (variant === "coalesce" ? .98 : .84)).toFixed(4));
}

// The loader and the delivered image share one absolutely positioned box, so the
// handoff cannot shift layout. That is the whole point of reserving a frame in the
// ratio the result will arrive in, and it is the thing worth checking per ratio.
function ResolveLayer({ variant, columns, rows, ratio, duration }: Pick<React.ComponentProps<typeof ImageReveal>, "variant" | "columns" | "rows" | "ratio"> & { duration: number }) {
  const [complete, setComplete] = useState(false);

  if (complete) return null;
  return <span
    className={`image-resolve-layer image-resolve-layer-${variant}`}
    data-visible="true"
    role="status"
    aria-label="Resolving image"
    style={{ "--resolve-duration": `${duration}s` } as React.CSSProperties}
  ><ImageReveal variant={variant} columns={columns} rows={rows} ratio={ratio} onComplete={variant === "tiles" || variant === "diffusion" ? () => setComplete(true) : undefined} /></span>;
}

function Frame({ width, ratio, radius, phase, variant, columns, rows, duration, children }: {
  width: number;
  ratio: number;
  radius: number;
  phase: Phase;
  variant: ImageLoaderVariant;
  /** The reveal's own subdivisions, which need not match the loader's. */
  columns: number;
  rows: number;
  /** Seconds handed to the reveal's CSS. Its last cell finishes later than this. */
  duration: number;
  children: React.ReactNode;
}) {
  return <div className="pg-frame" style={{ width, aspectRatio: ratio, borderRadius: radius }}>
    <span className="pg-frame-layer" data-visible={phase === "loading" ? "true" : "false"}>{children}</span>
    {/* The same reveal the product ships, handed the loader's own grid so the cells
        that were pulsing are the cells that carry the image. It stays mounted one
        phase past its own — the reveal ends on the delivered image, so fading the
        layer out over the image it already drew is what makes the handoff seamless.
        Unmounting it at `delivered` instead drops the frame back to bare background
        for as long as the image takes to fade up, which reads as a flicker. */}
    {phase === "resolving" && <ResolveLayer variant={variant} columns={columns} rows={rows} ratio={ratio} duration={duration} />}
    {/* A plain img on purpose: the point is to compare the reserved box against the
        delivered pixels, and next/image would add its own wrapper and sizing. */}
    {/* Brought up during the reveal, not after it: the reveal layer is opaque, so the
        image finishes fading in unseen and is already whole when the layer clears. */}
    {/* eslint-disable-next-line @next/next/no-img-element */}
    <img
      className="pg-frame-layer pg-frame-image"
      data-visible={phase === "loading" ? "false" : "true"}
      src="/image-loader-sample.png"
      alt="Generated abstract artwork"
      style={{ borderRadius: radius }}
    />
  </div>;
}

export default function PlaygroundPage() {
  const [variant, setVariant] = useState<ImageLoaderVariant>("tiles");
  const [ratio, setRatio] = useState("16/9");
  const [size, setSize] = useState(320);
  const [columns, setColumns] = useState(6);
  const [squareCells, setSquareCells] = useState(true);
  const [particles, setParticles] = useState(28);
  // Null until the control is moved, so each variant shows its own shipped coverage.
  const [spreadOverride, setSpreadOverride] = useState<number | null>(null);
  const [radius, setRadius] = useState(12);
  // Null until moved, so each grid variant shows its own shipped corner.
  const [cellRadiusOverride, setCellRadiusOverride] = useState<number | null>(null);
  const [color, setColor] = useState("#f4f4f5");
  const [useCurrentColor, setUseCurrentColor] = useState(true);
  const [speed, setSpeed] = useState(1);
  const [paused, setPaused] = useState(false);
  const [label, setLabel] = useState("Generating image");
  const [matchLoader, setMatchLoader] = useState(true);
  // Null until the control is moved, so the reveal tracks each variant's shipped
  // default as the variant changes.
  const [revealDetail, setRevealDetail] = useState<number | null>(null);
  const [delivery, setDelivery] = useState<Delivery>("cycle");
  const [hold, setHold] = useState(2400);
  const [revealSeconds, setRevealSeconds] = useState(shippedRevealSeconds);
  const [cyclePhase, setCyclePhase] = useState<Phase>("loading");
  const [runKey, setRunKey] = useState(0);
  const [copied, setCopied] = useState(false);

  // Only the cycle mode needs state; the other two read straight off the mode.
  const phase: Phase = delivery === "cycle" ? cyclePhase : delivery === "image" ? "delivered" : "loading";

  const isGrid = gridVariants.has(variant);
  const isScatter = scatterVariants.has(variant);
  // Grids carry their spread as padding; the scattered fields carry it in positions.
  const hasSpread = isScatter || isGrid;
  const spread = spreadOverride ?? shippedSpread(variant);
  // The scattered fields ship as circles, so their shipped corner is a full 50%.
  const shippedCellRadius = variant === "resolution" ? 16 : variant === "pixel-grid" ? 12 : isScatter ? 50 : 9;
  const cellRadius = cellRadiusOverride ?? shippedCellRadius;
  const frame = readRatio(ratio);
  // The grid the loader and its reveal both render. The library takes `columns`
  // literally, so whatever the snap picks is what the snippet has to emit.
  const gridColumns = squareCells ? squareColumns(columns, frame) : columns;
  const rows = derivedRows(gridColumns, frame);
  const height = Math.round(size / frame);
  const cellAspect = (size / gridColumns) / (size / frame / rows);

  // The reveal's own subdivisions. Bands and raster divide one axis, so their count
  // is a row count; the mosaics take a column count and derive rows like the loader.
  const dividesReveal = revealDivides(variant);
  const barReveal = variant === "bands" || variant === "raster";
  const shippedReveal = revealDefaults(variant, frame);
  const detail = revealDetail ?? (barReveal ? shippedReveal.rows : shippedReveal.columns);
  const inheritsLoader = matchLoader && isGrid;

  function revealGrid(forFrame: number, loaderColumns: number, loaderRows: number) {
    if (inheritsLoader) return { columns: loaderColumns, rows: loaderRows };
    if (barReveal) return { columns: 1, rows: detail };
    const columns = squareCells ? squareColumns(detail, forFrame) : detail;
    return { columns, rows: derivedRows(columns, forFrame) };
  }

  const reveal = revealGrid(frame, gridColumns, rows);

  // The duration the reveal's CSS is handed, and the point its last cell actually
  // lands. The two are not the same: outer cells start late, so waiting only the
  // declared duration cuts the reveal off part-assembled.
  const revealBase = revealSeconds / speed;
  const revealMs = revealDuration(variant, { columns: reveal.columns, rows: reveal.rows, base: revealBase, ratio: frame }) * 1000;

  // Loading holds, the reveal plays out in full, the result rests, then it generates
  // again — the rhythm a real generation actually has.
  useEffect(() => {
    if (delivery !== "cycle") return;
    const next: Phase = cyclePhase === "loading" ? "resolving" : cyclePhase === "resolving" ? "delivered" : "loading";
    const wait = cyclePhase === "loading" ? hold : cyclePhase === "resolving" ? revealMs : restMs;
    const timer = window.setTimeout(() => setCyclePhase(next), wait);
    return () => window.clearTimeout(timer);
  }, [delivery, cyclePhase, hold, revealMs, runKey]);

  function replay() {
    setDelivery("cycle");
    setCyclePhase("loading");
    setRunKey((current) => current + 1);
  }

  const snippet = useMemo(() => {
    const lines = [`  variant="${variant}"`, `  size={${size}}`];
    if (frame !== 1) lines.push(`  ratio="${ratio}"`);
    if (isGrid && gridColumns !== shippedColumns(variant)) lines.push(`  columns={${gridColumns}}`);
    if ((isGrid || isScatter) && cellRadius !== shippedCellRadius) lines.push(`  cellRadius="${cellRadius}%"`);
    if (isScatter && particles !== shippedParticles(variant)) lines.push(`  particles={${particles}}`);
    if (hasSpread && spread !== shippedSpread(variant)) lines.push(`  spread={${spread}}`);
    if (radius !== 0) lines.push(`  radius={${radius}}`);
    if (!useCurrentColor) lines.push(`  color="${color}"`);
    if (speed !== 1) lines.push(`  speed={${speed}}`);
    if (paused) lines.push("  paused");
    if (label !== "Generating image") lines.push(`  label="${label}"`);
    return `<ImageLoader\n${lines.join("\n")}\n/>`;
  }, [variant, size, frame, ratio, isGrid, gridColumns, cellRadius, shippedCellRadius, isScatter, particles, hasSpread, spread, radius, useCurrentColor, color, speed, paused, label]);

  const shared = {
    variant,
    speed,
    paused,
    label,
    radius,
    color: useCurrentColor ? undefined : color,
    columns: isGrid ? gridColumns : undefined,
    cellRadius: isGrid || isScatter ? `${cellRadius}%` : undefined,
    particles: isScatter ? particles : undefined,
    spread: hasSpread ? spread : undefined,
  };

  async function copySnippet() {
    try {
      await navigator.clipboard.writeText(snippet);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  }

  return <main className="docs-page pg-page" id="top">
    <nav className="nav shell docs-nav">
      <Link className="brand" href="/"><BrandMark />Generative Loaders</Link>
      <div className="nav-links"><Link href="/docs">Docs</Link><a href="#stage">Preview</a><a href="#ratios">Ratios</a></div>
      <div className="nav-actions"><GitHubButton compact /><Link className="nav-install" href="/docs#props">Props <span>↗</span></Link></div>
    </nav>

    <header className="docs-hero shell">
      <h1>Playground <span>ImageLoader</span></h1>
    </header>

    <div className="shell pg-layout">
      <form className="pg-controls" aria-label="Loader options" onSubmit={(event) => event.preventDefault()}>
        <fieldset className="pg-field">
          <legend>Variant</legend>
          <div className="pg-variants">
            {imageVariants.map((option) => <button
              key={option}
              type="button"
              className="pg-chip"
              aria-pressed={option === variant}
              onClick={() => setVariant(option)}
            >{option}</button>)}
          </div>
        </fieldset>

        <fieldset className="pg-field">
          <legend>Ratio</legend>
          <div className="pg-variants">
            {ratioPresets.map((preset) => <button
              key={preset.value}
              type="button"
              className="pg-chip"
              aria-pressed={preset.value === ratio}
              onClick={() => setRatio(preset.value)}
            >{preset.label}</button>)}
          </div>
          <label className="pg-row">
            <span>Custom</span>
            <input
              type="text"
              value={ratio}
              onChange={(event) => setRatio(event.target.value)}
              aria-label="Custom ratio"
              spellCheck={false}
            />
          </label>
          <p className="pg-hint">Accepts <code>16/9</code> or a plain number. Clamped to 0.2–5.</p>
        </fieldset>

        <fieldset className="pg-field">
          <legend>Frame</legend>
          <label className="pg-row">
            <span>Width</span>
            <input type="range" min={96} max={480} step={4} value={size} onChange={(event) => setSize(Number(event.target.value))} />
            <output>{size}px</output>
          </label>
          <label className="pg-row">
            <span>Radius</span>
            <input type="range" min={0} max={48} step={1} value={radius} onChange={(event) => setRadius(Number(event.target.value))} />
            <output>{radius}px</output>
          </label>
        </fieldset>

        <fieldset className="pg-field" data-inactive={!isGrid ? "true" : "false"}>
          <legend>Grid density</legend>
          <label className="pg-row">
            <span>Columns</span>
            <input type="range" min={2} max={12} step={1} value={columns} disabled={!isGrid} onChange={(event) => setColumns(Number(event.target.value))} />
            <output>{gridColumns}</output>
          </label>
          <label className="pg-row pg-row-inline">
            <input type="checkbox" checked={squareCells} disabled={!isGrid} onChange={(event) => setSquareCells(event.target.checked)} />
            <span>Square cells</span>
          </label>
          <label className="pg-row">
            <span>Corners</span>
            <input type="range" min={0} max={50} step={1} value={cellRadius} disabled={!isGrid} onChange={(event) => setCellRadiusOverride(Number(event.target.value))} />
            <output>{cellRadius}%</output>
          </label>
          <p className="pg-hint">
            {isGrid
              ? <>
                Grid is <strong>{gridColumns} × {rows}</strong>, {gridColumns * rows} cells, at <strong>{cellAspect.toFixed(2)}:1</strong> per cell.
                {" "}
                {gridColumns !== columns
                  ? <>Snapped from {columns}, since {columns} columns divides this ratio into {(columns / derivedRows(columns, frame) / frame).toFixed(2)}:1 cells.</>
                  : <>The reveal tiles the frame seamlessly, so cells are square only when the grid&apos;s ratio matches the frame&apos;s.</>}
              </>
              : <><code>{variant}</code> does not use a grid. Try tiles, pixel-grid, or resolution.</>}
          </p>
        </fieldset>

        <fieldset className="pg-field" data-inactive={!isScatter ? "true" : "false"}>
          <legend>Particles</legend>
          <label className="pg-row">
            <span>Count</span>
            <input type="range" min={4} max={120} step={1} value={particles} disabled={!isScatter} onChange={(event) => setParticles(Number(event.target.value))} />
            <output>{particles}</output>
          </label>
          <label className="pg-row">
            <span>Roundness</span>
            <input type="range" min={0} max={50} step={1} value={cellRadius} disabled={!isScatter} onChange={(event) => setCellRadiusOverride(Number(event.target.value))} />
            <output>{cellRadius === 50 ? "circle" : cellRadius === 0 ? "square" : `${cellRadius}%`}</output>
          </label>
          <p className="pg-hint">
            {isScatter
              ? <>Dots shrink as the field fills so density reads evenly. Shipped default is {shippedParticles(variant)} round particles. Roundness is the same <code>cellRadius</code> the grids take{variant === "diffusion" ? ", and diffusion&apos;s soft dot hardens into a flat fill as it squares off" : ""}.</>
              : <><code>{variant}</code> does not use particles. Try diffusion or coalesce.</>}
          </p>
        </fieldset>

        <fieldset className="pg-field" data-inactive={!hasSpread ? "true" : "false"}>
          <legend>Spread</legend>
          <label className="pg-row">
            <span>Coverage</span>
            <input type="range" min={.1} max={1} step={.01} value={spread} disabled={!hasSpread} onChange={(event) => setSpreadOverride(Number(event.target.value))} />
            <output>{Math.round(spread * 100)}%</output>
          </label>
          <div className="pg-variants">
            <button type="button" className="pg-chip" disabled={!hasSpread} onClick={() => setSpreadOverride(1)}>Edge to edge</button>
            <button type="button" className="pg-chip" disabled={!hasSpread} onClick={() => setSpreadOverride(null)}>Default</button>
          </div>
          <p className="pg-hint">
            {!hasSpread
              ? <><code>{variant}</code> already fills its frame, so it has no inset to open up.</>
              : isGrid
                ? <>How much of the frame the grid covers. At 100% the cells run edge to edge with no inset. Shipped default is {Math.round(shippedSpread(variant) * 100)}%.</>
                : <>How much of the frame the particle field covers. At 100% the outermost particles sit on its edges, on both axes and at any count. Shipped default is {Math.round(shippedSpread(variant) * 100)}%.</>}
          </p>
        </fieldset>

        <fieldset className="pg-field">
          <legend>Motion &amp; color</legend>
          <label className="pg-row">
            <span>Speed</span>
            <input type="range" min={.25} max={3} step={.05} value={speed} onChange={(event) => setSpeed(Number(event.target.value))} />
            <output>{speed.toFixed(2)}×</output>
          </label>
          <label className="pg-row pg-row-inline">
            <input type="checkbox" checked={paused} onChange={(event) => setPaused(event.target.checked)} />
            <span>Paused</span>
          </label>
          <label className="pg-row pg-row-inline">
            <input type="checkbox" checked={useCurrentColor} onChange={(event) => setUseCurrentColor(event.target.checked)} />
            <span>Inherit <code>currentColor</code></span>
          </label>
          <label className="pg-row">
            <span>Color</span>
            <input type="color" value={color} disabled={useCurrentColor} onChange={(event) => setColor(event.target.value)} />
            <output>{useCurrentColor ? "currentColor" : color}</output>
          </label>
        </fieldset>

        <fieldset className="pg-field">
          <legend>Delivery</legend>
          <div className="pg-variants">
            {deliveryModes.map((mode) => <button
              key={mode.value}
              type="button"
              className="pg-chip"
              aria-pressed={mode.value === delivery}
              onClick={() => setDelivery(mode.value)}
            >{mode.label}</button>)}
            <button type="button" className="pg-chip" onClick={replay}>Replay ↻</button>
          </div>
          <label className="pg-row">
            <span>Hold</span>
            <input type="range" min={600} max={6000} step={100} value={hold} disabled={delivery !== "cycle"} onChange={(event) => setHold(Number(event.target.value))} />
            <output>{(hold / 1000).toFixed(1)}s</output>
          </label>
          <label className="pg-row">
            <span>Reveal</span>
            <input type="range" min={.3} max={4} step={.05} value={revealSeconds} onChange={(event) => setRevealSeconds(Number(event.target.value))} />
            <output>{revealSeconds.toFixed(2)}s</output>
          </label>
          <p className="pg-hint">
            Cycle plays the real handoff the product ships: the loader, then <code>{variant}</code>&apos;s own reveal, then the result, sharing one box so nothing shifts.
            {" "}
            <strong>Reveal</strong> is the duration each cell is given; the outer ones start later, so this run finishes at <strong>{(revealMs / 1000).toFixed(2)}s</strong>. The cycle waits for that, then rests {restMs / 1000}s before generating again.
          </p>
        </fieldset>

        <fieldset className="pg-field" data-inactive={!dividesReveal ? "true" : "false"}>
          <legend>Reveal tiles</legend>
          <label className="pg-row pg-row-inline">
            <input type="checkbox" checked={inheritsLoader} disabled={!isGrid} onChange={(event) => setMatchLoader(event.target.checked)} />
            <span>Match loader grid</span>
          </label>
          <label className="pg-row">
            <span>{barReveal ? "Lines" : "Columns"}</span>
            <input
              type="range"
              min={2}
              max={barReveal ? 20 : 12}
              step={1}
              value={detail}
              disabled={!dividesReveal || inheritsLoader}
              onChange={(event) => setRevealDetail(Number(event.target.value))}
            />
            <output>{barReveal ? reveal.rows : reveal.columns}</output>
          </label>
          <div className="pg-variants">
            <button type="button" className="pg-chip" disabled={!dividesReveal || inheritsLoader} onClick={() => setRevealDetail(null)}>Default</button>
          </div>
          <p className="pg-hint">
            {!dividesReveal
              ? <><code>{variant}</code> resolves in one piece rather than subdividing, so it has no tiles to count.</>
              : inheritsLoader
                ? <>Following the loader at <strong>{reveal.columns} × {reveal.rows}</strong>, so the cells that were pulsing carry the image. Untick to size the reveal on its own.</>
                : barReveal
                  ? <>The reveal splits into <strong>{reveal.rows}</strong> {variant === "bands" ? "bands" : "scanlines"} across the frame. Shipped default is {shippedReveal.rows}.</>
                  : <>The reveal builds a <strong>{reveal.columns} × {reveal.rows}</strong> mosaic, {reveal.columns * reveal.rows} tiles. Shipped default is {shippedReveal.columns} × {shippedReveal.rows}.</>}
          </p>
        </fieldset>

        <fieldset className="pg-field">
          <legend>Accessibility</legend>
          <label className="pg-row">
            <span>Label</span>
            <input type="text" value={label} onChange={(event) => setLabel(event.target.value)} aria-label="Accessible status label" />
          </label>
          <p className="pg-hint">Announced by screen readers. Motion also stops automatically under <code>prefers-reduced-motion</code>.</p>
        </fieldset>
      </form>

      <div className="pg-output">
        <section className="pg-stage" id="stage" aria-label="Loader preview">
          <div className="pg-stage-frame">
            <Frame width={size} ratio={frame} radius={radius} phase={phase} variant={variant} columns={reveal.columns} rows={reveal.rows} duration={revealBase}>
              <ImageLoader {...shared} size={size} ratio={ratio} />
            </Frame>
          </div>
          <p className="pg-readout">
            <span>{size} × {height} px</span>
            <span>{ratio.includes("/") ? ratio.replace("/", ":") : ratio}</span>
            {isGrid && <span>{gridColumns} × {rows} cells</span>}
            {isScatter && <span>{particles} particles</span>}
            {hasSpread && <span>{Math.round(spread * 100)}% spread</span>}
            {dividesReveal && !inheritsLoader && <span>reveal {barReveal ? `${reveal.rows} ${variant === "bands" ? "bands" : "lines"}` : `${reveal.columns} × ${reveal.rows}`}</span>}
            <span data-state={phase}>{phaseLabels[phase]}</span>
          </p>
        </section>

        <section className="pg-snippet" aria-label="Generated code">
          <div className="pg-snippet-head">
            <strong>Code</strong>
            <button type="button" className="copy-button" onClick={copySnippet}>{copied ? "Copied" : "Copy"}</button>
          </div>
          <pre className="docs-code"><code>{snippet}</code></pre>
        </section>

        <section className="pg-ratios" id="ratios" aria-label="The same loader across ratios">
          <h2>Every ratio, side by side</h2>
          <p>The current variant and settings, rendered at each preset, following the same delivery state as the stage above. Grid rows re-derive per ratio so cells stay square.</p>
          <div className="pg-ratio-grid">
            {ratioPresets.map((preset) => {
              const presetFrame = readRatio(preset.value);
              // Each ratio squares up at a different column count, so every preset
              // snaps on its own rather than inheriting the stage's grid.
              const presetColumns = squareCells ? squareColumns(columns, presetFrame) : columns;
              const presetRows = derivedRows(presetColumns, presetFrame);
              const presetReveal = revealGrid(presetFrame, presetColumns, presetRows);
              return <figure key={preset.value} className="pg-ratio-cell">
                <div className="pg-ratio-frame">
                  <Frame width={168} ratio={presetFrame} radius={radius} phase={phase} variant={variant} columns={presetReveal.columns} rows={presetReveal.rows} duration={revealBase}>
                    <ImageLoader {...shared} size={168} ratio={preset.value} columns={isGrid ? presetColumns : undefined} />
                  </Frame>
                </div>
                <figcaption>
                  <strong>{preset.label}</strong>
                  {isGrid && <span>{presetColumns} × {presetRows}</span>}
                </figcaption>
              </figure>;
            })}
          </div>
        </section>
      </div>
    </div>
  </main>;
}
