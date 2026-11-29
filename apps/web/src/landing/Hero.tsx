// The hero canvas and the only place the vendored engine is loaded.
//
// The engine is a separate async chunk. It is requested after first paint, so
// the headline and buttons are usable while it loads, and it is destroyed on
// unmount so it cannot keep running behind another route. jsdom has no canvas,
// so tests inject a labelled MOCK loader through `engineLoader`.
//
// The cast is upstream's seven-shark hero (`pages/light.ts`, pinned in
// VENDORED.md): the sharks are kept inside the canvas and the cursor is a
// predator. The stage is dark, because Step 12b moved the landing to the same
// navy as the product shell and no light panel is allowed on this route. Only
// `still` is ours, so the pause control and reduced motion keep meaning what
// they say.

import type { OceanOptions, SharkSpec } from "@loanshark/ascii-sharks";
import { useEffect, useRef, useState } from "react";
import { Wordmark } from "../Wordmark.js";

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

// The cast from upstream pages/query.ts HERO_SHARKS. Sizes sit under the haj
// values so seven sharks fit where four did.
const CAST: readonly SharkSpec[] = [
  { kind: "whale", size: 1.05 },
  { kind: "greathammer", size: 0.95 },
  { kind: "whale", size: 0.88 },
  { kind: "thresher", size: 0.85 },
  { kind: "hammerhead", size: 0.85 },
  { kind: "tiger", size: 0.78 },
  { kind: "hammerhead", size: 0.76 },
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
          engine = new module.OceanEngine(canvas, [...CAST], {
            theme: "dark",
            contain: true,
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
      <div className="hero-pool" aria-hidden="true" />

      <header className="hero-nav">
        <Wordmark className="hero-wordmark" />
        <nav className="hero-nav-links" aria-label="Landing sections">
          <a href="#how-it-works">protocol</a>
          <a href="#privacy">privacy</a>
          <a href="#status">status</a>
          <a href="#faq">faq</a>
        </nav>
        <a className="hero-nav-cta" href="#/loans">
          launch app
        </a>
      </header>

      <div className="hero-copy">
        <span className="hero-badge">
          <span className="hero-badge-dot" aria-hidden="true" />
          DIANA TESTNET
        </span>
        <h1 className="hero-title" id="landing-title">
          loanshark
        </h1>
        <p className="hero-tagline">private one-to-one loans on QoreChain</p>
        <p className="hero-small">
          sealed offers, signed terms, test-token settlement. testnet demo, no real funds.
        </p>
        <div className="hero-actions">
          <a className="button hero-button primary" href="#/loans">
            open the app
          </a>
          <a className="button hero-button" href="#how-it-works">
            how it works
          </a>
        </div>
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
