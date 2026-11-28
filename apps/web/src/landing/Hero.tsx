// The hero canvas and the only place the vendored engine is loaded.
//
// The engine is a separate async chunk. It is requested after first paint, so
// the headline and buttons are usable while it loads, and it is destroyed on
// unmount so it cannot keep running behind another route. jsdom has no canvas,
// so tests inject a labelled MOCK loader through `engineLoader`.

import type { OceanOptions, SharkSpec } from "@loanshark/ascii-sharks";
import { useEffect, useRef, useState } from "react";

export interface SharkEngine {
  destroy(): void;
}

export interface SharkEngineModule {
  readonly OceanEngine: new (
    canvas: HTMLCanvasElement,
    sharks?: SharkSpec[],
    options?: OceanOptions,
  ) => SharkEngine;
}

export type EngineLoader = () => Promise<SharkEngineModule>;

const defaultLoader: EngineLoader = () => import("@loanshark/ascii-sharks");

// A small cast, not a school. The kinds are the ones world.ts declares; sizes
// are relative to the largest. One of each keeps the silhouette readable.
const CAST: readonly SharkSpec[] = [
  { kind: "hammerhead", size: 0.92 },
  { kind: "mako", size: 0.74 },
  { kind: "nurse", size: 0.96 },
  { kind: "classic", size: 0.82 },
];

const prefersReducedMotion = (): boolean =>
  typeof window.matchMedia === "function" &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export function Hero({
  engineLoader = defaultLoader,
}: {
  readonly engineLoader?: EngineLoader | undefined;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  // Reduced motion starts paused. The engine itself also refuses to animate in
  // that mode, so this only makes the control say what is already true.
  const [paused, setPaused] = useState(prefersReducedMotion);
  const [state, setState] = useState<"pending" | "running" | "unavailable">("pending");

  useEffect(() => {
    let cancelled = false;
    let engine: SharkEngine | null = null;
    let timer = 0;
    let idle: number | null = null;

    const start = (): void => {
      if (cancelled) return;
      engineLoader()
        .then((module) => {
          const canvas = canvasRef.current;
          if (cancelled || canvas === null) return;
          const narrow = window.innerWidth < 720;
          engine = new module.OceanEngine(canvas, [...CAST], {
            fish: narrow ? 60 : 200,
            theme: "dark",
            contain: false,
            pointer: true,
            clearCentre: true,
            still: paused,
          });
          setState("running");
        })
        .catch(() => {
          // A failed chunk load leaves the text and buttons intact; the hero is
          // still usable and says nothing false about the animation.
          if (!cancelled) setState("unavailable");
        });
    };

    if (typeof window.requestIdleCallback === "function") {
      idle = window.requestIdleCallback(start, { timeout: 1500 });
    } else {
      timer = window.setTimeout(start, 150);
    }

    return () => {
      cancelled = true;
      if (timer !== 0) window.clearTimeout(timer);
      if (idle !== null) window.cancelIdleCallback(idle);
      engine?.destroy();
    };
  }, [engineLoader, paused]);

  return (
    <div className="hero-scene">
      <div className="hero-canvas" aria-hidden="true">
        <canvas ref={canvasRef} />
      </div>
      <div className="hero-copy">
        <h1 className="hero-title">loanshark</h1>
        <p className="hero-tagline">private one-to-one loans on QoreChain</p>
        <p className="hero-small">
          sealed offers, signed terms, test-token settlement. testnet demo, no real funds.
        </p>
        <div className="hero-actions">
          <a className="button primary" href="#/setup">
            open the app
          </a>
          <a className="button" href="#how-it-works">
            how it works
          </a>
        </div>
        <span className="badge hero-badge">DIANA TESTNET</span>
        <button
          type="button"
          className="hero-toggle"
          aria-pressed={paused}
          onClick={() => setPaused((value) => !value)}
        >
          {paused ? "play animation" : "pause animation"}
        </button>
        <span className="visually-hidden" role="status">
          {state === "unavailable" ? "the animation could not load" : ""}
        </span>
      </div>
    </div>
  );
}
