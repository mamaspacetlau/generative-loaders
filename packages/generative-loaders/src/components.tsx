"use client";

import { motion, useReducedMotion } from "framer-motion";
import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from "react";
import type { ImageLoaderProps, ImageLoaderVariant, InlineLoaderProps, TextLoaderProps, TextLoaderVariant } from "./types.js";

const scrambleGlyphs = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789()[]{}:;?/";
const particleOffsets = [[-16, -9], [13, -13], [-9, 12], [17, 7], [1, -18]];
const dissolveParticles = [[30, -11], [21, -6], [36, -1], [16, 4], [28, 9], [12, 13]];
const fragmentOffsets = [[-8, -6], [8, -5], [-7, 7], [7, 6]];
// Keep the beginning of a reveal calm. A very steep ease-out makes the first
// frame of each received word feel like a pop, even when the total duration is
// fairly long.
const cushion = [0.22, 0.65, 0.3, 1] as const;

function classes(...values: Array<string | undefined | false>) {
  return values.filter(Boolean).join(" ");
}

function safeRate(speed: number) {
  return Number.isFinite(speed) && speed > 0 ? speed : 1;
}

function duration(seconds: number, speed: number) {
  return seconds / speed;
}

function charNodes(text: string, render: (char: string, index: number) => ReactNode) {
  let offset = 0;
  return text.split(/(\s+)/).filter(Boolean).map((token) => {
    const start = offset;
    offset += Array.from(token).length;
    if (/^\s+$/.test(token)) return <span className="tl-space" key={`space-${start}`}>{token.split("\n").map((part, index, parts) => <span key={index}>{part}{index < parts.length - 1 && <br />}</span>)}</span>;
    return <span className="tl-word" key={`word-${start}`}>
      {Array.from(token).map((char, index) => render(char, start + index))}
    </span>;
  });
}

function stagger(index: number, start: number, speed: number, amount = .005) {
  return duration(Math.min(.035, Math.max(0, index - start) * amount), speed);
}

function splitAt(text: string, index: number) {
  const characters = Array.from(text);
  return [characters.slice(0, index).join(""), characters.slice(index).join("")] as const;
}

function useIncomingRange(text: string) {
  const [stream, setStream] = useState({ value: text, start: 0, revision: 0 });
  if (stream.value !== text) {
    const next = {
      value: text,
      start: text.startsWith(stream.value) ? Array.from(stream.value).length : 0,
      revision: stream.revision + 1,
    };
    setStream(next);
    return next;
  }
  return stream;
}

interface VisualProps {
  text: string;
  start: number;
  revision: number;
  active: boolean;
  speed: number;
}

function DecodeText({ text, start, active, speed }: VisualProps) {
  return <span className="tl-copy tl-decode">{charNodes(text, (char, index) => {
    const fresh = active && index >= start && char !== " ";
    const glyph = char === " " ? "\u00a0" : char;
    return <span className="tl-decode-char" key={index}>
      <motion.b initial={fresh ? { opacity: .22 } : false} animate={{ opacity: 1 }} transition={{ duration: duration(.26, speed), delay: stagger(index, start, speed), ease: cushion }}>{glyph}</motion.b>
      {fresh && <motion.i initial={{ opacity: .42 }} animate={{ opacity: 0 }} transition={{ duration: duration(.16, speed), delay: stagger(index, start, speed) }}>{scrambleGlyphs[index % scrambleGlyphs.length]}</motion.i>}
    </span>;
  })}</span>;
}

function TypewriterText({ text, start, active, speed }: VisualProps) {
  return <span className="tl-copy tl-typewriter">{charNodes(text, (char, index) => <motion.span
    className="tl-char"
    key={index}
    initial={active && index >= start ? { opacity: 0 } : false}
    animate={{ opacity: 1 }}
    transition={{ duration: duration(.2, speed), delay: stagger(index, start, speed), ease: cushion }}
  >{char === " " ? "\u00a0" : char}</motion.span>)}<motion.i className="tl-cursor" animate={{ opacity: active ? [0, 1, 1, 0] : 1 }} transition={{ repeat: Infinity, duration: duration(.85, speed), times: [0, .1, .58, 1] }} /></span>;
}

function SkeletonText({ text, start, revision, active, speed }: VisualProps) {
  if (!text) return <span className="tl-copy tl-skeleton-wrap"><span className="tl-skeleton"><i /><i /></span></span>;

  const [stable, incoming] = splitAt(text, start);
  return <span className="tl-copy tl-skeleton-stream"><span>{stable}</span>{incoming && <motion.span
    className="tl-skeleton-token"
    key={revision}
    initial={active ? { opacity: 0, y: 2, filter: "blur(2px)" } : false}
    animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
    transition={{ duration: duration(.36, speed), ease: cushion }}
  >{incoming}</motion.span>}</span>;
}

function CascadeText({ text, start, active, speed }: VisualProps) {
  return <span className="tl-copy tl-cascade">{charNodes(text, (char, index) => <motion.span
    className="tl-char"
    key={index}
    initial={active && index >= start ? { opacity: 0, y: 4 } : false}
    animate={{ opacity: 1, y: 0 }}
    transition={{ duration: duration(.28, speed), delay: stagger(index, start, speed), ease: cushion }}
  >{char === " " ? "\u00a0" : char}</motion.span>)}</span>;
}

function FocusText({ text, start, active, speed }: VisualProps) {
  return <span className="tl-copy tl-focus">{charNodes(text, (char, index) => <motion.span
    className="tl-char"
    key={index}
    initial={active && index >= start ? { opacity: .18, filter: "blur(2px)" } : false}
    animate={{ opacity: 1, filter: "blur(0px)" }}
    transition={{ duration: duration(.28, speed), delay: stagger(index, start, speed), ease: cushion }}
  >{char === " " ? "\u00a0" : char}</motion.span>)}</span>;
}

function WipeText({ text, start, revision, active, speed }: VisualProps) {
  const [stable, incoming] = splitAt(text, start);
  return <span className="tl-copy tl-wipe-stream"><span>{stable}</span><motion.span
    key={revision}
    initial={active ? { clipPath: "inset(0 100% 0 0)" } : false}
    animate={{ clipPath: "inset(0 0% 0 0)" }}
    transition={{ duration: duration(.28, speed), ease: cushion }}
  >{incoming}</motion.span></span>;
}

function FlipText({ text, start, active, speed }: VisualProps) {
  return <span className="tl-copy tl-flip">{charNodes(text, (char, index) => <motion.span
    className="tl-char"
    key={index}
    initial={active && index >= start ? { opacity: 0, rotateX: -42, y: 1 } : false}
    animate={{ opacity: 1, rotateX: 0, y: 0 }}
    transition={{ duration: duration(.28, speed), delay: stagger(index, start, speed), ease: cushion }}
  >{char === " " ? "\u00a0" : char}</motion.span>)}</span>;
}

function RedactText({ text, start, revision, active, speed }: VisualProps) {
  const [stable, incoming] = splitAt(text, start);
  return <span className="tl-copy tl-redact"><span>{stable}</span>{incoming && <span className="tl-redact-word" key={revision}><motion.span
    initial={active ? { opacity: .28, filter: "blur(.035em)" } : false}
    animate={{ opacity: 1, filter: "blur(0em)" }}
    transition={{ delay: duration(.08, speed), duration: duration(.42, speed), ease: cushion }}
  >{incoming}</motion.span><motion.i
    initial={active ? { scaleX: 1, opacity: .2 } : false}
    animate={{ scaleX: [1, 1, .18, 0], opacity: [.2, .2, .14, 0] }}
    transition={{ duration: duration(.48, speed), times: [0, .16, .78, 1], ease: cushion }}
  /></span>}</span>;
}

function LineText({ text, start, revision, active, speed }: VisualProps) {
  const [stable, incoming] = splitAt(text, start);
  return <span className="tl-copy tl-line-stream"><span>{stable}</span><motion.span
    key={revision}
    initial={active ? { opacity: 0, x: -3, clipPath: "inset(0 100% 0 0)" } : false}
    animate={{ opacity: 1, x: 0, clipPath: "inset(0 0 0 0)" }}
    transition={{ duration: duration(.3, speed), ease: cushion }}
  >{incoming}</motion.span></span>;
}

function TerminalText({ text, start, revision, active, speed }: VisualProps) {
  const [stable, incoming] = splitAt(text, start);
  return <span className="tl-copy tl-terminal"><b aria-hidden="true">›</b><span>{stable}<motion.span key={revision} initial={active ? { opacity: 0 } : false} animate={{ opacity: 1 }} transition={{ duration: duration(.18, speed), ease: cushion }}>{incoming}</motion.span></span><motion.i className="tl-terminal-cursor" animate={{ opacity: active ? [1, 1, 0, 0] : 1 }} transition={{ repeat: Infinity, duration: duration(.8, speed) }} /></span>;
}

function WaveText({ text, start, active, speed }: VisualProps) {
  return <span className="tl-copy tl-wave">{charNodes(text, (char, index) => <motion.span
    className="tl-char"
    key={index}
    initial={active && index >= start ? { opacity: 0, y: 4, scale: .94 } : false}
    animate={{ opacity: 1, y: 0, scale: 1 }}
    transition={{ duration: duration(.28, speed), delay: stagger(index, start, speed), ease: cushion }}
  >{char === " " ? "\u00a0" : char}</motion.span>)}</span>;
}

function DissolveText({ text, start, active, speed }: VisualProps) {
  return <span className="tl-copy tl-dissolve">{charNodes(text, (char, index) => {
    const fresh = active && index >= start && char !== " ";
    const delay = duration(Math.min(.2, Math.max(0, index - start) * .018), speed);
    return <span className="tl-dissolve-char" key={index}>
      <motion.b
        initial={fresh ? { opacity: .05, filter: "blur(3px)", clipPath: "inset(0 100% 0 0)" } : false}
        animate={{ opacity: 1, filter: "blur(0px)", clipPath: "inset(0 0% 0 0)" }}
        transition={{ duration: duration(.46, speed), delay, ease: cushion }}
      >{char === " " ? "\u00a0" : char}</motion.b>
      {fresh && dissolveParticles.map(([x, y], particle) => <motion.i
        aria-hidden="true"
        key={particle}
        initial={{ opacity: 0, x, y, scale: .35 }}
        animate={{ opacity: [0, .72, 0], x: [x, x * .28, 0], y: [y, y * .3, 0], scale: [.35, 1, .12] }}
        transition={{ duration: duration(.44, speed), delay: delay + duration(particle * .012, speed), ease: cushion, times: [0, .42, 1] }}
      />)}
    </span>;
  })}</span>;
}

function SliceText({ text, start, active, speed }: VisualProps) {
  return <span className="tl-copy tl-slice">{charNodes(text, (char, index) => {
    const fresh = active && index >= start;
    const glyph = char === " " ? "\u00a0" : char;
    return <span className="tl-slice-char" key={index}>{[0, 1, 2].map((part) => <motion.i
      key={part}
      className={`tl-slice-part tl-slice-part-${part + 1}`}
      initial={fresh ? { opacity: 0, x: part === 1 ? 3 : part === 0 ? -3 : 2 } : false}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: duration(.28, speed), ease: cushion, delay: stagger(index, start, speed) + duration(part * .01, speed) }}
    >{glyph}</motion.i>)}</span>;
  })}</span>;
}

function TrackingText({ text, start, active, speed }: VisualProps) {
  return <span className="tl-copy tl-tracking">{charNodes(text, (char, index) => <motion.span
    className="tl-char"
    key={index}
    initial={active && index >= start ? { opacity: 0, x: 4, scaleX: 1.06 } : false}
    animate={{ opacity: 1, x: 0, scaleX: 1 }}
    transition={{ duration: duration(.28, speed), delay: stagger(index, start, speed), ease: cushion }}
  >{char === " " ? "\u00a0" : char}</motion.span>)}</span>;
}

function CoalesceText({ text, start, active, speed }: VisualProps) {
  return <span className="tl-copy tl-coalesce">{charNodes(text, (char, index) => {
    const fresh = active && index >= start && char !== " ";
    return <span className="tl-coalesce-char" key={index}>
      <motion.b initial={fresh ? { opacity: 0, filter: "blur(2px)", scale: .9 } : false} animate={{ opacity: 1, filter: "blur(0px)", scale: 1 }} transition={{ duration: duration(.28, speed), delay: stagger(index, start, speed), ease: cushion }}>{char === " " ? "\u00a0" : char}</motion.b>
      {fresh && particleOffsets.slice(0, 3).map(([x, y], particle) => <motion.i key={particle} initial={{ opacity: .45, x: x * .55, y: y * .55, scale: .5 }} animate={{ opacity: 0, x: 0, y: 0, scale: 0 }} transition={{ duration: duration(.24, speed), delay: stagger(index, start, speed) + duration(particle * .012, speed), ease: cushion }} />)}
    </span>;
  })}</span>;
}

function FragmentsText({ text, start, active, speed }: VisualProps) {
  return <span className="tl-copy tl-fragments">{charNodes(text, (char, index) => {
    const fresh = active && index >= start;
    const glyph = char === " " ? "\u00a0" : char;
    return <span className="tl-fragment-char" key={index}>{fragmentOffsets.map(([x, y], fragment) => <motion.i
      key={fragment}
      className={`tl-fragment tl-fragment-${fragment + 1}`}
      initial={fresh ? { opacity: 0, x, y } : false}
      animate={{ opacity: 1, x: 0, y: 0 }}
      transition={{ duration: duration(.28, speed), delay: stagger(index, start, speed) + duration(fragment * .01, speed), ease: cushion }}
    >{glyph}</motion.i>)}</span>;
  })}</span>;
}

const visuals: Record<TextLoaderVariant, (props: VisualProps) => ReactNode> = {
  decode: DecodeText,
  typewriter: TypewriterText,
  skeleton: SkeletonText,
  cascade: CascadeText,
  focus: FocusText,
  wipe: WipeText,
  flip: FlipText,
  redact: RedactText,
  line: LineText,
  terminal: TerminalText,
  wave: WaveText,
  dissolve: DissolveText,
  slice: SliceText,
  tracking: TrackingText,
  coalesce: CoalesceText,
  fragments: FragmentsText,
};

export function TextLoader({
  text,
  variant,
  speed = 1,
  color = "#111111",
  paused = false,
  className,
  "aria-label": ariaLabel,
}: TextLoaderProps) {
  const reduceMotion = Boolean(useReducedMotion());
  const stream = useIncomingRange(text);
  const safeSpeed = safeRate(speed);
  const Visual = useMemo(() => visuals[variant], [variant]);
  const active = !paused && !reduceMotion;

  return <span
    className={classes("tl-loader", className)}
    data-variant={variant}
    data-speed={safeSpeed}
    data-paused={!active ? "true" : "false"}
    data-received-length={Array.from(text).length}
    role="status"
    aria-live="polite"
    aria-label={ariaLabel ?? text.replace(/\s+/g, " ").trim()}
    style={{ "--tl-color": color } as CSSProperties}
  >
    <span className="tl-visual" aria-hidden="true">{Visual({ text, start: stream.start, revision: stream.revision, active, speed: safeSpeed })}</span>
  </span>;
}

const matrixDots = Array.from({ length: 25 }, (_, index) => {
  const x = index % 5;
  const y = Math.floor(index / 5);
  return { index, distance: Math.abs(x - 2) + Math.abs(y - 2) };
});

const vortexDots = [8, 12, 16].flatMap((count, ring) => Array.from({ length: count }, (_, index) => ({
  id: `${ring}-${index}`,
  x: 50 + Math.sin((index * (360 / count) + ring * 11) * Math.PI / 180) * (18 + ring * 14),
  y: 50 - Math.cos((index * (360 / count) + ring * 11) * Math.PI / 180) * (18 + ring * 14),
  delay: -(ring * .12 + index / count),
  scale: 1 - ring * .12,
})));

function CountUpVisual({ active, speed }: { active: boolean; speed: number }) {
  const [value, setValue] = useState(0);

  useEffect(() => {
    if (!active) return;
    const delay = value === 100 ? 800 : 45;
    const timer = window.setTimeout(() => {
      setValue((current) => current === 100 ? 0 : current + 1);
    }, delay / speed);
    return () => window.clearTimeout(timer);
  }, [active, speed, value]);

  return <span className="il-count-up" data-value={value}>{value}</span>;
}

function InlineVisual({ variant, active, speed }: Pick<InlineLoaderProps, "variant"> & { active: boolean; speed: number }) {
  if (variant === "glyph") return <span className="il-glyph">{Array.from({ length: 9 }, (_, index) => <i key={index} style={{ "--il-i": index, "--il-delay": `${index * -.11}s` } as CSSProperties} />)}</span>;
  if (variant === "matrix") return <span className="il-matrix">{matrixDots.map(({ index, distance }) => <i key={index} style={{ "--il-i": index, "--il-distance": distance, "--il-delay": `${distance * -.13 - index * .008}s` } as CSSProperties} />)}</span>;
  if (variant === "orbit") return <span className="il-orbit"><i /><i /><i /><b /></span>;
  if (variant === "ripple") return <span className="il-ripple"><i /><i /><i /><b /></span>;
  if (variant === "signal") return <span className="il-signal">{Array.from({ length: 5 }, (_, index) => <i key={index} style={{ "--il-i": index, "--il-delay": `${index * -.12}s` } as CSSProperties} />)}</span>;
  if (variant === "spark") return <span className="il-spark"><i /><i /><i /></span>;
  if (variant === "rotor") return <span className="il-rotor"><svg aria-hidden="true" viewBox="0 0 100 100">
    <path className="il-rotor-spokes" d="M50 56 L50 22 M50 56 L79.45 73 M50 56 L20.55 73" />
    <circle className="il-rotor-ring il-rotor-ring-top" cx="50" cy="18" r="13" />
    <circle className="il-rotor-ring il-rotor-ring-right" cx="82.91" cy="75" r="13" />
    <circle className="il-rotor-ring il-rotor-ring-left" cx="17.09" cy="75" r="13" />
    <circle className="il-rotor-hub-glow" cx="50" cy="56" r="12" />
    <circle className="il-rotor-hub" cx="50" cy="56" r="8.5" />
  </svg></span>;
  if (variant === "pixel-drift") return <span className="il-pixel-drift">{Array.from({ length: 16 }, (_, index) => <i key={index} style={{ "--il-i": index, "--il-delay": `${((index % 4) + Math.floor(index / 4)) * -.1}s` } as CSSProperties} />)}</span>;
  if (variant === "chomp") return <span className="il-chomp"><b />{Array.from({ length: 4 }, (_, index) => <i key={index} style={{ "--il-delay": `${index * -.24}s` } as CSSProperties} />)}</span>;
  if (variant === "snake") return <span className="il-snake">{Array.from({ length: 7 }, (_, index) => <i key={index} style={{ "--il-i": index, "--il-scale": 1 - index * .075 } as CSSProperties} />)}<b /></span>;
  if (variant === "fold") return <span className="il-fold">{Array.from({ length: 4 }, (_, index) => <i key={index} style={{ "--il-delay": `${index * -.18}s` } as CSSProperties} />)}</span>;
  if (variant === "gravity") return <span className="il-gravity">{Array.from({ length: 5 }, (_, index) => <i key={index} style={{ "--il-angle": `${index * 72}deg`, "--il-delay": `${index * -.19}s` } as CSSProperties} />)}<b /></span>;
  if (variant === "domino") return <span className="il-domino">{Array.from({ length: 4 }, (_, index) => <i key={index} style={{ "--il-delay": `calc(var(--il-duration) * ${(3 - index) * -.115})` } as CSSProperties} />)}</span>;
  if (variant === "aperture") return <span className="il-aperture">{Array.from({ length: 6 }, (_, index) => <i key={index} style={{ "--il-angle": `${index * 60}deg`, "--il-delay": `${index * -.08}s` } as CSSProperties} />)}<b /></span>;
  if (variant === "dot-pulse") return <span className="il-dot-pulse">{Array.from({ length: 4 }, (_, index) => <i key={index} style={{ "--il-i": 3 - index } as CSSProperties} />)}</span>;
  if (variant === "vortex") return <span className="il-vortex">{vortexDots.map((dot) => <i key={dot.id} style={{ "--il-x": `${dot.x}%`, "--il-y": `${dot.y}%`, "--il-delay": `${dot.delay}s`, "--il-scale": dot.scale } as CSSProperties} />)}<b /></span>;
  if (variant === "halo") return <span className="il-halo">{Array.from({ length: 8 }, (_, index) => <i key={index} style={{ "--il-angle": `${index * 45}deg`, "--il-i": index } as CSSProperties} />)}</span>;
  return <CountUpVisual active={active} speed={speed} />;
}

export function InlineLoader({
  variant,
  size = "1.15em",
  speed = 1,
  color = "currentColor",
  paused = false,
  className,
  label,
}: InlineLoaderProps) {
  const reduceMotion = Boolean(useReducedMotion());
  const active = !paused && !reduceMotion;
  const safeSpeed = safeRate(speed);

  return <span
    className={classes("il-loader", className)}
    data-variant={variant}
    data-speed={safeSpeed}
    data-paused={!active ? "true" : "false"}
    role={label ? "status" : undefined}
    aria-label={label}
    aria-hidden={label ? undefined : "true"}
    style={{
      "--il-color": color,
      "--il-size": typeof size === "number" ? `${size}px` : size,
      "--il-duration": `${1.2 / safeSpeed}s`,
    } as CSSProperties}
  ><InlineVisual variant={variant} active={active} speed={safeSpeed} /></span>;
}

const gridVariants = new Set<ImageLoaderVariant>(["tiles", "pixel-grid", "resolution"]);

// Reveal counts the library shipped with. Every generator reproduces its original
// output at these values, so the new props are additive rather than a re-tuning.
const defaultColumns = { "pixel-grid": 4, resolution: 6, tiles: 4 } as const;
const defaultParticles = { coalesce: 24, diffusion: 28 } as const;
// The scattered fields ship as circles; the grids ship with softened corners.
const defaultCellRadius = { coalesce: "50%", diffusion: "50%", "pixel-grid": "12%", resolution: "16%", tiles: "9%" } as const;

// How much of the frame each field covers as it shipped. The grids are inset by
// padding — 7% a side, 8% for resolution. The scattered fields sit inside a container
// inset 7% a side and, within it, reach 8%-92% (diffusion) or a 49% radius
// (coalesce), which against the frame works out at the products below.
const scatterInset = .86;
const defaultSpread = {
  coalesce: scatterInset * .98,
  diffusion: scatterInset * .84,
  "pixel-grid": .86,
  resolution: .84,
  tiles: .86,
} as const;

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

/**
 * How solid a diffusion particle should paint, from its corner radius.
 *
 * Squaring the corners has nothing to bite on by itself: the shipped dot is a radial
 * gradient that has already faded out before it reaches its box, so the corners it
 * would clip are empty. The fill hardens as the shape squares off instead, which is
 * what makes the particle read as a pixel rather than a dot. Percentages are the
 * natural way to write the shape — 50% is a circle — and any other unit keeps the
 * soft dot rather than guessing at a box the CSS cannot measure here.
 */
function dotHardness(corner: string) {
  const percent = /^([\d.]+)%$/.exec(corner.trim());
  return percent ? clamp(1 - Number(percent[1]) / 50, 0, 1) : 0;
}

// Accepts the same shapes as the CSS aspect-ratio it feeds, so `16/9` reads the way
// an image ratio is usually written.
function safeRatio(ratio: number | string) {
  const [width, height = "1"] = typeof ratio === "number" ? [ratio, "1"] : ratio.split("/");
  const value = Number(width) / Number(height);
  return Number.isFinite(value) && value > 0 ? clamp(value, .2, 5) : 1;
}

function safeCount(count: number | undefined, fallback: number, min: number, max: number) {
  return count !== undefined && Number.isFinite(count) ? clamp(Math.round(count), min, max) : fallback;
}

function safeSpread(spread: number | undefined, fallback: number) {
  return spread !== undefined && Number.isFinite(spread) ? clamp(spread, .1, 1) : fallback;
}

// Rows follow the frame ratio so each cell stays square. At a square frame this
// returns the column count, which keeps the original 4x4 and 6x6 grids intact.
function gridRows(columns: number, ratio: number) {
  return clamp(Math.round(columns / ratio), 1, 16);
}

// Holds a stagger's total range fixed as the grid grows, so a twelve-column reveal
// keeps the rhythm of a four-column one instead of running long.
function staggerStep(spread: number, maxDistance: number) {
  return maxDistance > 0 ? spread / maxDistance : 0;
}

function gridCells(columns: number, rows: number) {
  const centerX = (columns - 1) / 2;
  const centerY = (rows - 1) / 2;
  return Array.from({ length: columns * rows }, (_, index) => {
    const x = index % columns;
    const y = Math.floor(index / columns);
    return { index, x, y, distance: Math.abs(x - centerX) + Math.abs(y - centerY) };
  });
}

// Roberts' R2 low-discrepancy sequence. A modular walk repeats once the count passes
// its period and falls on a visible lattice well before that; R2 stays evenly
// scattered at any count.
const robertsX = .7548776662466927;
const robertsY = .5698402909980532;

// Golden-ratio phases stay spread for every count, where `index * k % count` collapses
// to a handful of distinct values whenever k and the count share a factor.
const goldenFraction = .6180339887498949;

// Fits a field's measured extent to the requested share of the frame. Both a
// low-discrepancy scatter and a polar ring fall short of their theoretical envelope
// at small counts, so the span is measured and rescaled rather than assumed — which
// is what makes `spread` mean the same thing at any particle count.
//
// Positions stay in the inset container's own coordinates, so a field reaching the
// frame's edges runs past 0 and 100.
function fitToSpread(values: number[], spread: number) {
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min;
  const extent = spread * 100 / scatterInset;
  return values.map((value) => 50 + (range > 0 ? (value - min) / range - .5 : 0) * extent);
}

function diffusionField(count: number, spread: number) {
  // Dots shrink as the field fills so its density reads evenly across the range.
  const dotScale = Math.sqrt(defaultParticles.diffusion / count);
  const seeds = Array.from({ length: count }, (_, index) => index + 1);
  const x = fitToSpread(seeds.map((seed) => (.5 + robertsX * seed) % 1), spread);
  const y = fitToSpread(seeds.map((seed) => (.5 + robertsY * seed) % 1), spread);
  return seeds.map((_, index) => ({
    index,
    x: x[index],
    y: y[index],
    size: (1.8 + ((index * 7) % 5) * .7) * dotScale,
    delay: -((index * goldenFraction) % 1),
  }));
}

function coalesceField(count: number, spread: number) {
  const scale = Math.sqrt(defaultParticles.coalesce / count);
  const angles = Array.from({ length: count }, (_, index) => index * 137.508 * Math.PI / 180);
  // Only the starting ring widens; the particles still converge on the centre, so the
  // end points are left where they are. Fitting each axis on its own means a wide
  // frame gets a wide ring rather than a circle with room to spare either side.
  const startX = fitToSpread(angles.map((angle, index) => Math.cos(angle) * (42 + ((index * 7) % 8))), spread);
  const startY = fitToSpread(angles.map((angle, index) => Math.sin(angle) * (38 + ((index * 11) % 10))), spread);
  return angles.map((angle, index) => {
    const bend = ((index % 5) - 2) * 1.8;
    return {
      index,
      startX: startX[index],
      startY: startY[index],
      midX: startX[index] * .46 + 50 * .54 - Math.sin(angle) * bend,
      midY: startY[index] * .46 + 50 * .54 + Math.cos(angle) * bend,
      endX: 50 + Math.cos(angle * 1.7) * (1.2 + index % 3 * .55),
      endY: 50 + Math.sin(angle * 1.7) * (1.2 + index % 3 * .55),
      size: (1.35 + ((index * 7) % 5) * .32) * scale,
      delay: -((index * goldenFraction) % 1),
      opacity: .42 + (index % 4) * .12,
    };
  });
}

interface ImageVisualProps {
  variant: ImageLoaderVariant;
  columns: number;
  rows: number;
  particles: number;
  spread: number;
}

function ImageVisual({ variant, columns, rows, particles, spread }: ImageVisualProps) {
  const cells = useMemo(
    () => (gridVariants.has(variant) ? gridCells(columns, rows) : []),
    [variant, columns, rows],
  );
  const drift = useMemo(
    () => (variant === "diffusion" ? diffusionField(particles, spread) : []),
    [variant, particles, spread],
  );
  const gathering = useMemo(
    () => (variant === "coalesce" ? coalesceField(particles, spread) : []),
    [variant, particles, spread],
  );

  // The furthest a cell sits from the focal point, and the widest diagonal, both
  // grow with the grid. Delays are scaled against them so the reveal keeps its shape.
  const reach = ((columns - 1) + (rows - 1)) / 2;
  const diagonal = (columns - 1) + (rows - 1);

  if (variant === "skeleton") return <span className="iml-skeleton"><i /><b /></span>;
  if (variant === "bands") return <span className="iml-bands"><i /><i /><i /><b /></span>;
  if (variant === "tiles") {
    const step = staggerStep(.36, reach);
    return <span className="iml-tiles">{cells.map(({ index, distance }) => <i key={index} style={{ "--iml-i": index, "--iml-delay": `${(distance - reach - 1) * step}s` } as CSSProperties} />)}</span>;
  }
  if (variant === "scan") return <span className="iml-scan"><i /><b /><em /></span>;
  if (variant === "pixel-grid") {
    const step = staggerStep(.54, diagonal);
    return <span className="iml-pixel-grid">{cells.map(({ index, x, y }) => <i key={index} style={{ "--iml-x": x, "--iml-y": y, "--iml-shift-x": `${(x - (columns - 1) / 2) * 7}%`, "--iml-shift-y": `${(y - (rows - 1) / 2) * 7}%`, "--iml-depth": diagonal > 0 ? (x + y) / diagonal : 0, "--iml-delay": `${(x + y - diagonal) * step}s` } as CSSProperties} />)}</span>;
  }
  if (variant === "resolution") {
    const step = staggerStep(.275, reach);
    return <span className="iml-resolution">{cells.map(({ index, x, y, distance }) => <i key={index} style={{ "--iml-delay": `${(distance - reach - 1) * step}s`, "--iml-tone": `${28 + ((x * 13 + y * 9) % 34)}%` } as CSSProperties} />)}</span>;
  }
  if (variant === "coalesce") return <span className="iml-coalesce">{gathering.map(({ index, startX, startY, midX, midY, endX, endY, size, delay, opacity }) => <i key={index} style={{ "--iml-start-x": `${startX}%`, "--iml-start-y": `${startY}%`, "--iml-mid-x": `${midX}%`, "--iml-mid-y": `${midY}%`, "--iml-end-x": `${endX}%`, "--iml-end-y": `${endY}%`, "--iml-particle-size": `${size}%`, "--iml-delay": `calc(var(--iml-duration) * ${delay})`, "--iml-particle-opacity": opacity } as CSSProperties} />)}<b /></span>;
  if (variant === "diffusion") return <span className="iml-diffusion">{drift.map(({ index, x, y, size, delay }) => <i key={index} style={{ "--iml-x": `${x}%`, "--iml-y": `${y}%`, "--iml-dot-size": `${size}%`, "--iml-delay": `calc(var(--iml-duration) * ${delay})` } as CSSProperties} />)}</span>;
  if (variant === "raster") return <span className="iml-raster">{Array.from({ length: 8 }, (_, index) => <i key={index} style={{ "--iml-i": index, "--iml-delay": `calc(var(--iml-duration) * ${index * -.035})` } as CSSProperties} />)}</span>;
  if (variant === "bloom") return <span className="iml-bloom"><i /><b /><em /></span>;
  if (variant === "focus") return <span className="iml-focus"><i /><i /><i /><b /></span>;
  return <span className="iml-shutter"><i /><i /><b /><em /></span>;
}

export function ImageLoader({
  variant,
  size = "10rem",
  ratio = 1,
  columns,
  particles,
  spread,
  cellRadius,
  speed = 1,
  color = "currentColor",
  radius = "10%",
  paused = false,
  className,
  label = "Generating image",
}: ImageLoaderProps) {
  const reduceMotion = Boolean(useReducedMotion());
  const active = !paused && !reduceMotion;
  const safeSpeed = safeRate(speed);
  const safeFrame = safeRatio(ratio);
  const gridColumns = safeCount(columns, defaultColumns[variant as keyof typeof defaultColumns] ?? 4, 2, 12);
  const rows = gridRows(gridColumns, safeFrame);
  const particleCount = safeCount(particles, defaultParticles[variant as keyof typeof defaultParticles] ?? 28, 4, 120);
  const fieldSpread = safeSpread(spread, defaultSpread[variant as keyof typeof defaultSpread] ?? defaultSpread.diffusion);
  // The grids are inset by padding, so their spread reads out as the margin left over
  // on each side. The scattered fields carry theirs in their positions instead.
  const inset = `${Number(((1 - fieldSpread) / 2 * 100).toFixed(4))}%`;
  const cellCorner = cellRadius === undefined
    ? defaultCellRadius[variant as keyof typeof defaultCellRadius] ?? "0"
    : typeof cellRadius === "number" ? `${cellRadius}px` : cellRadius;

  return <span
    className={classes("iml-loader", className)}
    data-variant={variant}
    data-speed={safeSpeed}
    data-paused={!active ? "true" : "false"}
    role="status"
    aria-label={label}
    style={{
      "--iml-color": color,
      "--iml-size": typeof size === "number" ? `${size}px` : size,
      "--iml-ratio": safeFrame,
      "--iml-columns": gridColumns,
      "--iml-rows": rows,
      "--iml-inset": inset,
      "--iml-cell-radius": cellCorner,
      "--iml-dot-hard": dotHardness(cellCorner),
      "--iml-radius": typeof radius === "number" ? `${radius}px` : radius,
      "--iml-duration": `${2.35 / safeSpeed}s`,
    } as CSSProperties}
  ><span className="iml-visual" aria-hidden="true"><ImageVisual variant={variant} columns={gridColumns} rows={rows} particles={particleCount} spread={fieldSpread} /></span></span>;
}
