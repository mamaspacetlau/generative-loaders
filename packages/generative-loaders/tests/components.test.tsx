import { act, cleanup, render, screen } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ImageLoader, InlineLoader, TextLoader, type ImageLoaderVariant, type InlineLoaderVariant, type TextLoaderVariant } from "../src/index.js";

let reducedMotion = false;

vi.mock("framer-motion", async (importOriginal) => {
  const actual = await importOriginal<typeof import("framer-motion")>();
  return { ...actual, useReducedMotion: () => reducedMotion };
});

afterEach(() => {
  cleanup();
  reducedMotion = false;
});

const variants: TextLoaderVariant[] = [
  "decode", "typewriter", "skeleton", "cascade", "focus", "wipe",
  "flip", "redact", "line", "terminal", "wave", "dissolve",
  "slice", "tracking", "coalesce", "fragments",
];

const inlineVariants: InlineLoaderVariant[] = [
  "glyph", "matrix", "orbit", "ripple", "signal", "spark", "rotor",
  "pixel-drift", "chomp", "snake", "fold", "gravity", "domino", "aperture",
  "dot-pulse", "vortex", "halo", "count-up",
];

const imageVariants: ImageLoaderVariant[] = [
  "skeleton", "bands", "tiles", "scan", "pixel-grid", "resolution", "coalesce",
  "diffusion", "raster", "bloom", "focus", "shutter",
];

describe("ImageLoader", () => {
  it("renders every image variant on the server", () => {
    for (const variant of imageVariants) {
      const html = renderToString(<ImageLoader variant={variant} />);
      expect(html).toContain(`data-variant="${variant}"`);
      expect(html).toContain('aria-label="Generating image"');
    }
  });

  it("normalizes presentation props and exposes a custom status", () => {
    render(<ImageLoader variant="bands" size={144} radius={12} speed={0} color="#123456" paused className="example" label="Rendering preview" />);
    const loader = screen.getByRole("status", { name: "Rendering preview" });
    expect(loader).toHaveAttribute("data-speed", "1");
    expect(loader).toHaveAttribute("data-paused", "true");
    expect(loader).toHaveClass("iml-loader", "example");
    expect(loader).toHaveStyle("--iml-size: 144px");
    expect(loader).toHaveStyle("--iml-radius: 12px");
    expect(loader).toHaveStyle("--iml-color: #123456");
  });

  it("stops motion when reduced motion is requested", () => {
    reducedMotion = true;
    render(<ImageLoader variant="scan" />);
    expect(screen.getByRole("status")).toHaveAttribute("data-paused", "true");
  });

  it("sequences image cells in the direction their result resolves", () => {
    const { container, rerender } = render(<ImageLoader variant="tiles" />);
    const tileDelays = Array.from(container.querySelectorAll<HTMLElement>(".iml-tiles i"), (cell) => parseFloat(cell.style.getPropertyValue("--iml-delay")));
    expect(tileDelays[5]).toBeLessThan(tileDelays[0]);

    rerender(<ImageLoader variant="pixel-grid" />);
    const pixelDelays = Array.from(container.querySelectorAll<HTMLElement>(".iml-pixel-grid i"), (cell) => parseFloat(cell.style.getPropertyValue("--iml-delay")));
    expect(pixelDelays[0]).toBeLessThan(pixelDelays.at(-1)!);

    rerender(<ImageLoader variant="resolution" />);
    const resolutionDelays = Array.from(container.querySelectorAll<HTMLElement>(".iml-resolution i"), (cell) => parseFloat(cell.style.getPropertyValue("--iml-delay")));
    expect(resolutionDelays[14]).toBeLessThan(resolutionDelays[0]);
  });

  it("gathers coalesce from independently positioned particles", () => {
    const { container } = render(<ImageLoader variant="coalesce" />);
    const particles = container.querySelectorAll<HTMLElement>(".iml-coalesce i");

    expect(particles).toHaveLength(24);
    expect(particles[0].style.getPropertyValue("--iml-start-x")).not.toBe(particles[1].style.getPropertyValue("--iml-start-x"));
    expect(particles[0].style.getPropertyValue("--iml-particle-size")).not.toBe(particles[1].style.getPropertyValue("--iml-particle-size"));
    expect(particles[0].style.getPropertyValue("--iml-mid-x")).toContain("%");
  });

  it("reserves a frame in the ratio the generated image will arrive in", () => {
    const { rerender } = render(<ImageLoader variant="tiles" ratio="16/9" />);
    const loader = screen.getByRole("status");
    expect(parseFloat(loader.style.getPropertyValue("--iml-ratio"))).toBeCloseTo(16 / 9, 5);

    rerender(<ImageLoader variant="tiles" ratio={1.5} />);
    expect(parseFloat(loader.style.getPropertyValue("--iml-ratio"))).toBeCloseTo(1.5, 5);

    rerender(<ImageLoader variant="tiles" ratio="3 / 2" />);
    expect(parseFloat(loader.style.getPropertyValue("--iml-ratio"))).toBeCloseTo(1.5, 5);
  });

  it("falls back to a square when the ratio cannot be read", () => {
    for (const ratio of ["banana", 0, -2, Number.NaN, Number.POSITIVE_INFINITY] as const) {
      cleanup();
      render(<ImageLoader variant="tiles" ratio={ratio} />);
      expect(screen.getByRole("status").style.getPropertyValue("--iml-ratio")).toBe("1");
    }
  });

  it("derives rows from the ratio so reveal cells stay square", () => {
    const { container, rerender } = render(<ImageLoader variant="tiles" columns={6} />);
    expect(screen.getByRole("status")).toHaveStyle("--iml-rows: 6");
    expect(container.querySelectorAll(".iml-tiles i")).toHaveLength(36);

    rerender(<ImageLoader variant="tiles" columns={6} ratio="16/9" />);
    expect(screen.getByRole("status")).toHaveStyle("--iml-rows: 3");
    expect(container.querySelectorAll(".iml-tiles i")).toHaveLength(18);

    rerender(<ImageLoader variant="tiles" columns={4} ratio="9/16" />);
    expect(screen.getByRole("status")).toHaveStyle("--iml-rows: 7");
    expect(container.querySelectorAll(".iml-tiles i")).toHaveLength(28);
  });

  it("keeps the default grids untouched and clamps out-of-range column counts", () => {
    const { container, rerender } = render(<ImageLoader variant="resolution" />);
    expect(screen.getByRole("status")).toHaveStyle("--iml-columns: 6");
    expect(container.querySelectorAll(".iml-resolution i")).toHaveLength(36);

    rerender(<ImageLoader variant="pixel-grid" />);
    expect(screen.getByRole("status")).toHaveStyle("--iml-columns: 4");
    expect(container.querySelectorAll(".iml-pixel-grid i")).toHaveLength(16);

    rerender(<ImageLoader variant="tiles" columns={400} />);
    expect(screen.getByRole("status")).toHaveStyle("--iml-columns: 12");

    rerender(<ImageLoader variant="tiles" columns={Number.NaN} />);
    expect(screen.getByRole("status")).toHaveStyle("--iml-columns: 4");
  });

  const delaysOf = (container: HTMLElement, selector: string) =>
    Array.from(container.querySelectorAll<HTMLElement>(selector), (cell) => parseFloat(cell.style.getPropertyValue("--iml-delay")));

  it("reproduces the original stagger at the default grids", () => {
    const { container, rerender } = render(<ImageLoader variant="tiles" />);
    // (|x - 1.5| + |y - 1.5| - 4) * .12 over distances of 1, 2, and 3.
    expect(delaysOf(container, ".iml-tiles i").map((delay) => Number(delay.toFixed(5))).sort())
      .toEqual([-.36, -.24, -.24, -.24, -.24, -.12, -.12, -.12, -.12, -.36, -.36, -.36, -.24, -.24, -.24, -.24].sort());

    rerender(<ImageLoader variant="pixel-grid" />);
    // (x + y - 6) * .09, so the first cell leads by .54 and the last by nothing.
    const pixels = delaysOf(container, ".iml-pixel-grid i");
    expect(pixels[0]).toBeCloseTo(-.54, 5);
    expect(pixels.at(-1)).toBeCloseTo(0, 5);

    rerender(<ImageLoader variant="resolution" />);
    // (distance - 6) * .055 over distances of 1 through 5.
    const resolution = delaysOf(container, ".iml-resolution i");
    expect(Math.min(...resolution)).toBeCloseTo(-.275, 5);
    expect(Math.max(...resolution)).toBeCloseTo(-.055, 5);
  });

  it("holds the reveal stagger to the same range as the grid grows", () => {
    const spread = (container: HTMLElement, selector: string) => {
      const delays = delaysOf(container, selector);
      return Math.max(...delays) - Math.min(...delays);
    };

    const { container, rerender } = render(<ImageLoader variant="tiles" />);
    const base = spread(container, ".iml-tiles i");

    // Tripling the columns adds nine times the cells. The stagger must not scale
    // with them, or a dense reveal runs long past the animation it belongs to.
    rerender(<ImageLoader variant="tiles" columns={12} />);
    expect(spread(container, ".iml-tiles i")).toBeLessThan(base * 1.5);
    expect(spread(container, ".iml-tiles i")).toBeGreaterThan(base);

    rerender(<ImageLoader variant="pixel-grid" columns={12} />);
    expect(spread(container, ".iml-pixel-grid i")).toBeCloseTo(.54, 5);

    rerender(<ImageLoader variant="resolution" columns={12} />);
    expect(spread(container, ".iml-resolution i")).toBeLessThan(.3);
  });

  it("scatters particles without repeating a position or collapsing their phases", () => {
    const { container, rerender } = render(<ImageLoader variant="diffusion" particles={120} />);
    const dots = Array.from(container.querySelectorAll<HTMLElement>(".iml-diffusion i"));
    expect(dots).toHaveLength(120);
    expect(new Set(dots.map((dot) => dot.style.getPropertyValue("--iml-x"))).size).toBe(120);
    expect(new Set(dots.map((dot) => dot.style.getPropertyValue("--iml-delay"))).size).toBe(120);

    // 26 and 22 share a factor with the multipliers the phases used to rely on,
    // which collapsed the whole field onto a couple of delays.
    rerender(<ImageLoader variant="diffusion" particles={26} />);
    expect(new Set(Array.from(container.querySelectorAll<HTMLElement>(".iml-diffusion i"), (dot) => dot.style.getPropertyValue("--iml-delay"))).size).toBe(26);

    rerender(<ImageLoader variant="coalesce" particles={22} />);
    expect(new Set(Array.from(container.querySelectorAll<HTMLElement>(".iml-coalesce i"), (dot) => dot.style.getPropertyValue("--iml-delay"))).size).toBe(22);
  });

  it("shapes the scattered particles, hardening the diffusion dot as it squares off", () => {
    // Round by default, so the shipped particle is unchanged.
    const { container, rerender } = render(<ImageLoader variant="diffusion" particles={12} />);
    const loader = container.querySelector<HTMLElement>(".iml-loader")!;
    expect(loader.style.getPropertyValue("--iml-cell-radius")).toBe("50%");
    expect(loader.style.getPropertyValue("--iml-dot-hard")).toBe("0");

    // Squaring the corners has to harden the fill too: the dot fades out before it
    // reaches its box, so a radius alone would clip nothing anyone can see.
    rerender(<ImageLoader variant="diffusion" particles={12} cellRadius="0%" />);
    expect(loader.style.getPropertyValue("--iml-cell-radius")).toBe("0%");
    expect(loader.style.getPropertyValue("--iml-dot-hard")).toBe("1");

    rerender(<ImageLoader variant="diffusion" particles={12} cellRadius="25%" />);
    expect(loader.style.getPropertyValue("--iml-dot-hard")).toBe("0.5");

    // Coalesce paints a flat particle already, so its shape needs no such help.
    rerender(<ImageLoader variant="coalesce" particles={12} cellRadius={0} />);
    expect(loader.style.getPropertyValue("--iml-cell-radius")).toBe("0px");
  });

  it("keeps every diffusion dot inside the frame", () => {
    const { container } = render(<ImageLoader variant="diffusion" particles={120} />);
    for (const dot of container.querySelectorAll<HTMLElement>(".iml-diffusion i")) {
      for (const axis of ["--iml-x", "--iml-y"] as const) {
        const position = parseFloat(dot.style.getPropertyValue(axis));
        expect(position).toBeGreaterThanOrEqual(8);
        expect(position).toBeLessThanOrEqual(92);
      }
    }
  });

  // The scattered fields live in a container inset 7% a side, so a container
  // coordinate maps onto the frame at 7 + 0.86 * position.
  const toFrame = (containerPercent: number) => 7 + .86 * containerPercent;

  const fieldExtent = (container: HTMLElement, selector: string, axis: string) => {
    const positions = Array.from(container.querySelectorAll<HTMLElement>(selector), (dot) => toFrame(parseFloat(dot.style.getPropertyValue(axis))));
    return { min: Math.min(...positions), max: Math.max(...positions) };
  };

  it("spreads the scattered fields to the frame edges at full spread", () => {
    const { container, rerender } = render(<ImageLoader variant="diffusion" spread={1} />);
    const drift = fieldExtent(container, ".iml-diffusion i", "--iml-x");
    expect(drift.min).toBeCloseTo(0, 1);
    expect(drift.max).toBeCloseTo(100, 1);

    const vertical = fieldExtent(container, ".iml-diffusion i", "--iml-y");
    expect(vertical.min).toBeCloseTo(0, 1);
    expect(vertical.max).toBeCloseTo(100, 1);

    rerender(<ImageLoader variant="coalesce" spread={1} />);
    const gathering = fieldExtent(container, ".iml-coalesce i", "--iml-start-x");
    expect(gathering.min).toBeCloseTo(0, 1);
    expect(gathering.max).toBeCloseTo(100, 1);
  });

  it("leaves the shipped fields untouched when spread is omitted", () => {
    const { container, rerender } = render(<ImageLoader variant="diffusion" />);
    const drift = fieldExtent(container, ".iml-diffusion i", "--iml-x");
    // 8%-92% of the inset container is 13.88%-86.12% of the frame.
    expect(drift.min).toBeCloseTo(13.88, 1);
    expect(drift.max).toBeCloseTo(86.12, 1);

    rerender(<ImageLoader variant="coalesce" />);
    const gathering = fieldExtent(container, ".iml-coalesce i", "--iml-start-x");
    expect(gathering.min).toBeGreaterThan(7);
    expect(gathering.max).toBeLessThan(93);
  });

  it("narrows the field and clamps spread to a usable range", () => {
    const { container, rerender } = render(<ImageLoader variant="diffusion" spread={0.4} />);
    const narrow = fieldExtent(container, ".iml-diffusion i", "--iml-x");
    expect(narrow.max - narrow.min).toBeCloseTo(40, 0);

    rerender(<ImageLoader variant="diffusion" spread={9} />);
    const clampedHigh = fieldExtent(container, ".iml-diffusion i", "--iml-x");
    expect(clampedHigh.max - clampedHigh.min).toBeCloseTo(100, 0);

    rerender(<ImageLoader variant="diffusion" spread={Number.NaN} />);
    const fallback = fieldExtent(container, ".iml-diffusion i", "--iml-x");
    expect(fallback.max - fallback.min).toBeCloseTo(72.24, 1);
  });

  it("keeps coalesce converging on the centre however wide it starts", () => {
    const { container } = render(<ImageLoader variant="coalesce" spread={1} />);
    for (const particle of container.querySelectorAll<HTMLElement>(".iml-coalesce i")) {
      const endX = parseFloat(particle.style.getPropertyValue("--iml-end-x"));
      const endY = parseFloat(particle.style.getPropertyValue("--iml-end-y"));
      expect(Math.abs(endX - 50)).toBeLessThan(3);
      expect(Math.abs(endY - 50)).toBeLessThan(3);
    }
  });

  it("opens the grid insets edge to edge at full spread", () => {
    const { rerender } = render(<ImageLoader variant="tiles" spread={1} />);
    // The inset is the margin left over each side, so full spread leaves none.
    expect(screen.getByRole("status")).toHaveStyle("--iml-inset: 0%");

    rerender(<ImageLoader variant="tiles" spread={0.5} />);
    expect(screen.getByRole("status")).toHaveStyle("--iml-inset: 25%");
  });

  it("keeps the shipped grid insets when spread is omitted", () => {
    const { rerender } = render(<ImageLoader variant="tiles" />);
    expect(screen.getByRole("status")).toHaveStyle("--iml-inset: 7%");

    rerender(<ImageLoader variant="pixel-grid" />);
    expect(screen.getByRole("status")).toHaveStyle("--iml-inset: 7%");

    rerender(<ImageLoader variant="resolution" />);
    expect(screen.getByRole("status")).toHaveStyle("--iml-inset: 8%");
  });

  it("clamps particle counts to a range that stays animatable", () => {
    const { container, rerender } = render(<ImageLoader variant="diffusion" particles={5000} />);
    expect(container.querySelectorAll(".iml-diffusion i")).toHaveLength(120);

    rerender(<ImageLoader variant="coalesce" particles={1} />);
    expect(container.querySelectorAll(".iml-coalesce i")).toHaveLength(4);
  });

  it("gives the extended image studies distinct visual structures", () => {
    const { container, rerender } = render(<ImageLoader variant="diffusion" />);
    expect(container.querySelectorAll(".iml-diffusion i")).toHaveLength(28);

    rerender(<ImageLoader variant="raster" />);
    expect(container.querySelectorAll(".iml-raster i")).toHaveLength(8);

    rerender(<ImageLoader variant="bloom" />);
    expect(container.querySelector(".iml-bloom em")).toBeInTheDocument();
  });

});

describe("InlineLoader", () => {
  it("renders every inline variant on the server", () => {
    for (const variant of inlineVariants) {
      const html = renderToString(<InlineLoader variant={variant} />);
      expect(html).toContain(`data-variant="${variant}"`);
      expect(html).toContain('aria-hidden="true"');
    }
  });

  it("supports an accessible standalone status", () => {
    render(<InlineLoader variant="matrix" label="Thinking" />);
    expect(screen.getByRole("status", { name: "Thinking" })).toBeInTheDocument();
  });

  it("gives spark and aperture distinct visual structures", () => {
    const { container, rerender } = render(<InlineLoader variant="spark" />);
    expect(container.querySelectorAll(".il-spark i")).toHaveLength(3);
    expect(container.querySelector(".il-spark b")).not.toBeInTheDocument();

    rerender(<InlineLoader variant="aperture" />);
    expect(container.querySelectorAll(".il-aperture i")).toHaveLength(6);
    expect(container.querySelector(".il-aperture b")).toBeInTheDocument();
  });

  it("draws the rotor with three precise rings and a centered hub", () => {
    const { container } = render(<InlineLoader variant="rotor" />);
    expect(container.querySelectorAll(".il-rotor-ring")).toHaveLength(3);
    expect(container.querySelector(".il-rotor-spokes")).toBeInTheDocument();
    expect(container.querySelector(".il-rotor-hub")).toBeInTheDocument();
  });

  it("renders the dot studies with distinct compositions", () => {
    const { container, rerender } = render(<InlineLoader variant="dot-pulse" />);
    const pulseDots = container.querySelectorAll<HTMLElement>(".il-dot-pulse i");
    expect(pulseDots).toHaveLength(4);
    expect(pulseDots[0].style.getPropertyValue("--il-i")).toBe("3");
    expect(pulseDots[3].style.getPropertyValue("--il-i")).toBe("0");

    rerender(<InlineLoader variant="vortex" />);
    expect(container.querySelectorAll(".il-vortex i")).toHaveLength(36);
    expect(container.querySelector(".il-vortex b")).toBeInTheDocument();

    rerender(<InlineLoader variant="halo" />);
    expect(container.querySelectorAll(".il-halo i")).toHaveLength(8);
  });

  it("counts through every integer from zero to one hundred", () => {
    vi.useFakeTimers();
    const { container } = render(<InlineLoader variant="count-up" />);
    const counter = container.querySelector(".il-count-up");

    expect(counter).toHaveTextContent("0");
    for (let value = 1; value <= 100; value += 1) {
      act(() => vi.advanceTimersByTime(45));
      expect(counter).toHaveTextContent(String(value));
    }
    vi.useRealTimers();
  });

  it("normalizes sizing, speed, color, pause, and classes", () => {
    render(<InlineLoader variant="signal" size={28} speed={0} color="#123456" paused className="example" label="Loading" />);
    const loader = screen.getByRole("status");
    expect(loader).toHaveAttribute("data-speed", "1");
    expect(loader).toHaveAttribute("data-paused", "true");
    expect(loader).toHaveClass("il-loader", "example");
    expect(loader).toHaveStyle("--il-size: 28px");
    expect(loader).toHaveStyle("--il-color: #123456");
  });

  it("stops motion when reduced motion is requested", () => {
    reducedMotion = true;
    render(<InlineLoader variant="glyph" label="Working" />);
    expect(screen.getByRole("status")).toHaveAttribute("data-paused", "true");
  });
});

describe("TextLoader", () => {
  it("renders every variant on the server without browser globals", () => {
    for (const variant of variants) {
      const html = renderToString(<TextLoader text="Streaming text" variant={variant} />);
      expect(html).toContain(`data-variant="${variant}"`);
      expect(html).toContain("role=\"status\"");
    }
  });

  it("exposes the currently received text to assistive technology", () => {
    render(<TextLoader text={"Ideas arrive\nwith rhythm."} variant="decode" />);
    expect(screen.getByRole("status", { name: "Ideas arrive with rhythm." })).toBeInTheDocument();
  });

  it("allows an explicit accessible label override", () => {
    render(<TextLoader text="Visible text" variant="focus" aria-label="Generating response" />);
    expect(screen.getByRole("status", { name: "Generating response" })).toBeInTheDocument();
  });

  it("applies color, speed, pause, and custom classes", () => {
    render(<TextLoader text="Hello" variant="wave" color="#123456" speed={1.5} paused className="example" />);
    const loader = screen.getByRole("status");
    expect(loader).toHaveAttribute("data-speed", "1.5");
    expect(loader).toHaveAttribute("data-paused", "true");
    expect(loader).toHaveClass("tl-loader", "example");
    expect(loader).toHaveStyle("--tl-color: #123456");
  });

  it("normalizes invalid speeds to the default", () => {
    render(<TextLoader text="Hello" variant="terminal" speed={0} />);
    expect(screen.getByRole("status")).toHaveAttribute("data-speed", "1");
  });

  it("renders only the text that has actually arrived", () => {
    const { container, rerender } = render(<TextLoader text="" variant="typewriter" />);
    expect(container.querySelector(".tl-typewriter")).toHaveTextContent("");
    expect(screen.getByRole("status")).toHaveAttribute("data-received-length", "0");

    rerender(<TextLoader text="Hello" variant="typewriter" />);
    expect(container.querySelector(".tl-typewriter")).toHaveTextContent("Hello");
    expect(container.querySelector(".tl-typewriter")).not.toHaveTextContent("world");
    expect(screen.getByRole("status")).toHaveAttribute("data-received-length", "5");
  });

  it("preserves existing character nodes when a new chunk is appended", () => {
    const { container, rerender } = render(<TextLoader text="Hello" variant="typewriter" />);
    const firstCharacter = container.querySelector(".tl-typewriter .tl-char");

    rerender(<TextLoader text="Hello world" variant="typewriter" />);
    expect(container.querySelector(".tl-typewriter")).toHaveTextContent("Hello world");
    expect(container.querySelector(".tl-typewriter .tl-char")).toBe(firstCharacter);
  });

  it("shows received text without an entrance animation while paused", () => {
    const { container } = render(<TextLoader text="Hello" variant="typewriter" paused />);
    expect(container.querySelector(".tl-typewriter")).toHaveTextContent("Hello");
  });

  it("shimmers while skeleton text is pending, then reveals the received passage", () => {
    const { container, rerender } = render(<TextLoader text="" variant="skeleton" />);
    expect(container.querySelectorAll(".tl-skeleton i")).toHaveLength(2);
    expect(container.querySelector(".tl-skeleton-stream")).not.toBeInTheDocument();

    rerender(<TextLoader text="Loading words" variant="skeleton" />);
    expect(container.querySelector(".tl-skeleton")).not.toBeInTheDocument();
    expect(container.querySelector(".tl-skeleton-stream")).toHaveTextContent("Loading words");
  });

  it("assembles dissolve glyphs from a rightward particle cloud", () => {
    const { container } = render(<TextLoader text="Dust" variant="dissolve" />);
    const glyphs = container.querySelectorAll(".tl-dissolve-char");
    const particles = glyphs[0]?.querySelectorAll("i") ?? [];

    expect(glyphs).toHaveLength(4);
    expect(particles).toHaveLength(6);
    expect(particles[0]).toHaveStyle("transform: translateX(30px) translateY(-11px) scale(0.35)");
  });

  it("immediately renders received text when reduced motion is requested", () => {
    reducedMotion = true;
    const { container } = render(<TextLoader text="Finished sentence" variant="typewriter" />);
    expect(container.querySelector(".tl-typewriter")).toHaveTextContent("Finished sentence");
    expect(screen.getByRole("status")).toHaveAttribute("data-paused", "true");
  });
});
