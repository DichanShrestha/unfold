"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  motion,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform,
  type MotionValue,
} from "motion/react";
import { SpotlightMascot, MavcueMark } from "./brand";
import { demoUrl } from "./config";

/* ------------------------------------------------------------------ copy */

type Token =
  | { kind: "word"; text: string }
  | { kind: "slot"; index: number };

/**
 * The hero sentence. Slots are holes in the sentence that a character flies
 * into as its word arrives — the same mechanic the reference site uses.
 */
const SENTENCE: Token[] = [
  { kind: "slot", index: 0 },
  { kind: "word", text: "Guide" },
  { kind: "word", text: "users" },
  { kind: "word", text: "past" },
  { kind: "word", text: "signup." },
  { kind: "slot", index: 1 },
  { kind: "word", text: "Help" },
  { kind: "word", text: "them" },
  { kind: "word", text: "discover" },
  { kind: "word", text: "features," },
  { kind: "slot", index: 2 },
  { kind: "word", text: "finish" },
  { kind: "word", text: "real" },
  { kind: "word", text: "workflows," },
  { kind: "slot", index: 3 },
  { kind: "word", text: "and" },
  { kind: "word", text: "get" },
  { kind: "word", text: "more" },
  { kind: "word", text: "value" },
  { kind: "word", text: "from" },
  { kind: "word", text: "your" },
  { kind: "word", text: "product," },
  { kind: "slot", index: 4 },
  { kind: "word", text: "right" },
  { kind: "word", text: "inside" },
  { kind: "word", text: "your" },
  { kind: "word", text: "app." },
];

const CARD_ITEMS = [
  {
    variant: "indigo",
    name: "Spotlight",
    role: "Placed on the real element",
  },
  {
    variant: "emerald",
    name: "Click",
    role: "Ends on the real action",
  },
  {
    variant: "amber",
    name: "Event",
    role: "Waits for what your app knows",
  },
  {
    variant: "rose",
    name: "Route",
    role: "Follows the page change",
  },
  {
    variant: "slate",
    name: "Version",
    role: "Publish or roll it back",
  },
] as const;

const WORD_COUNT = SENTENCE.filter((token) => token.kind === "word").length;
const WORD_INDEX: number[] = [];
{
  let wordIndex = 0;
  SENTENCE.forEach((token, index) => {
    if (token.kind === "word") {
      WORD_INDEX[index] = wordIndex;
      wordIndex += 1;
    }
  });
}

const SPRING = { stiffness: 140, damping: 30, mass: 0.35 };

/** When each slot character starts flying in, derived from its word position. */
const SLOT_START: number[] = [];
{
  let wordIndex = 0;
  for (const token of SENTENCE) {
    if (token.kind === "slot") {
      SLOT_START[token.index] = Math.max(
        0.12,
        0.1 + (wordIndex / WORD_COUNT) * 0.56 - 0.09,
      );
    } else {
      wordIndex += 1;
    }
  }
}

const clamp = (value: number) => Math.min(1, Math.max(0, value));
const lerp = (from: number, to: number, t: number) => from + (to - from) * t;
const easeInOutCubic = (t: number) =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

type Rect = { x: number; y: number; w: number; h: number };

type Geometry = {
  blockTop: number;
  pin: number;
  vh: number;
  start: Rect[];
  slot: Rect[];
  card: Rect[];
};

/* ---------------------------------------------------------------- pieces */

function SentenceWord({
  progress,
  index,
  text,
}: {
  progress: MotionValue<number>;
  index: number;
  text: string;
}) {
  const at = 0.12 + (index / WORD_COUNT) * 0.6;
  const opacity = useTransform(progress, [at, at + 0.08], [0, 1]);
  const y = useTransform(progress, [at, at + 0.08], [10, 0]);

  return (
    <>
      <motion.span className="mk-word" style={{ opacity, y }}>
        {text}
      </motion.span>{" "}
    </>
  );
}

function FlyingMascot({
  index,
  progress,
  settle,
  geometry,
  cardOpacity,
}: {
  index: number;
  progress: MotionValue<number>;
  settle: MotionValue<number>;
  geometry: Geometry;
  cardOpacity: MotionValue<number>;
}) {
  const start = geometry.start[index]!;
  const slot = geometry.slot[index]!;
  const card = geometry.card[index]!;

  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const scale = useMotionValue(1);
  const rotate = useMotionValue(0);
  const opacity = useMotionValue(1);

  const land = SLOT_START[index] ?? 0.072;

  useEffect(() => {
    const update = () => {
      const p = progress.get();
      const m = settle.get();

      // 1. the character flies from the hidden row into its hole in the sentence
      const arrive = easeInOutCubic(clamp((p - land) / 0.16));

      let centerX = lerp(start.x + start.w / 2, slot.x + slot.w / 2, arrive);
      let centerY =
        lerp(start.y + start.h / 2, slot.y + slot.h / 2, arrive) -
        Math.sin(arrive * Math.PI) * start.h * 0.06;
      let width = lerp(start.w, slot.w, arrive);

      // 2. after the pin, it flies on into the dark card below the fold
      const landed = easeInOutCubic(clamp((m - index * 0.07) / 0.6));

      centerX = lerp(centerX, card.x + card.w / 2, landed);
      centerY =
        lerp(
          centerY,
          card.y + card.h / 2 - geometry.pin,
          landed,
        ) - Math.sin(landed * Math.PI) * card.h * 0.2;
      width = lerp(width, card.w, landed);

      x.set(centerX - start.w / 2);
      y.set(centerY - start.h / 2);
      scale.set(width / start.w);
      rotate.set(Math.sin(landed * Math.PI) * (index % 2 ? 8 : -8));
      opacity.set(landed >= 0.999 ? 0 : 1);
      cardOpacity.set(landed >= 0.999 ? 1 : 0);
    };

    update();
    const stops = [
      progress.on("change", update),
      settle.on("change", update),
    ];
    return () => stops.forEach((stop) => stop());
  }, [
    progress,
    settle,
    land,
    index,
    start,
    slot,
    card,
    geometry.pin,
    x,
    y,
    scale,
    rotate,
    opacity,
    cardOpacity,
  ]);

  return (
    <motion.div
      className="mk-flying"
      style={{
        x,
        y,
        scale,
        rotate,
        opacity,
        width: start.w,
        height: start.h,
      }}
      aria-hidden
    >
      <SpotlightMascot variant={CARD_ITEMS[index]!.variant} />
    </motion.div>
  );
}

/* ------------------------------------------------------------------- hero */

export function Hero() {
  const reduced = useReducedMotion();

  const blockRef = useRef<HTMLDivElement>(null);
  const sectionRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const rowRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const slotRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const cardRefs = useRef<Array<HTMLElement | null>>([]);

  const [geometry, setGeometry] = useState<Geometry | null>(null);
  const [narrow, setNarrow] = useState(false);

  const progress = useMotionValue(0);
  const afterPin = useMotionValue(0);
  const smoothProgress = useSpring(progress, SPRING);
  const smoothSettle = useSpring(afterPin, SPRING);

  const introOpacity = useTransform(smoothProgress, [0, 0.12], [1, 0]);
  const introY = useTransform(smoothProgress, [0, 0.12], [0, -70]);
  const sentenceOpacity = useTransform(smoothSettle, [0, 0.5], [1, 0.3]);
  const cardOpacity = [
    useMotionValue(0),
    useMotionValue(0),
    useMotionValue(0),
    useMotionValue(0),
    useMotionValue(0),
  ];

  const isStatic = Boolean(reduced) || narrow;

  // Narrow screens get the settled layout instead of a 320vh pin.
  useEffect(() => {
    const query = window.matchMedia("(max-width: 760px)");
    const sync = () => setNarrow(query.matches);
    sync();
    query.addEventListener("change", sync);
    return () => query.removeEventListener("change", sync);
  }, []);

  // Measure once the fonts and layout are stable; re-measure on resize.
  useEffect(() => {
    if (isStatic) return;

    const measure = () => {
      const block = blockRef.current;
      const section = sectionRef.current;
      const stage = stageRef.current;
      if (!block || !section || !stage) return;

      const blockRect = block.getBoundingClientRect();
      const stageRect = stage.getBoundingClientRect();
      const sectionRect = section.getBoundingClientRect();

      // The row and sentence holes live inside the sticky stage, so measuring
      // them against the stage keeps the result independent of the current
      // scroll position. The card is in normal flow, so it is measured against
      // the section instead.
      const inStage = (element: Element | null): Rect | null => {
        if (!element) return null;
        const box = element.getBoundingClientRect();
        return {
          x: box.left - stageRect.left,
          y: box.top - stageRect.top,
          w: box.width,
          h: box.height,
        };
      };

      const inSection = (element: Element | null): Rect | null => {
        if (!element) return null;
        const box = element.getBoundingClientRect();
        return {
          x: box.left - sectionRect.left,
          y: box.top - sectionRect.top,
          w: box.width,
          h: box.height,
        };
      };

      const start = rowRefs.current.map(inStage);
      const slot = slotRefs.current.map(inStage);
      const card = cardRefs.current.map(inSection);

      if (
        start.length < CARD_ITEMS.length ||
        slot.length < CARD_ITEMS.length ||
        card.length < CARD_ITEMS.length ||
        [...start, ...slot, ...card].some((item) => item === null)
      ) {
        return;
      }

      setGeometry({
        blockTop: blockRect.top + window.scrollY,
        pin: Math.max(1, section.offsetHeight - stage.offsetHeight),
        vh: window.innerHeight,
        start: start as Rect[],
        slot: slot as Rect[],
        card: card as Rect[],
      });
    };

    measure();
    document.fonts?.ready.then(measure).catch(() => { });

    const observer = new ResizeObserver(measure);
    if (blockRef.current) observer.observe(blockRef.current);
    if (stageRef.current) observer.observe(stageRef.current);
    window.addEventListener("resize", measure);

    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [isStatic]);

  // One scroll listener drives both phases: the pin, then the hand-off.
  useEffect(() => {
    if (isStatic || !geometry) return;

    const update = () => {
      const scrolled = window.scrollY;
      progress.set(clamp((scrolled - geometry.blockTop) / geometry.pin));
      afterPin.set(
        clamp(
          (scrolled - geometry.blockTop - geometry.pin) /
          (geometry.vh * 0.75),
        ),
      );
    };

    update();
    window.addEventListener("scroll", update, { passive: true });
    return () => window.removeEventListener("scroll", update);
  }, [geometry, isStatic, progress, afterPin]);

  return (
    <div
      className={`mk-hero-block${isStatic ? " is-static" : ""}`}
      ref={blockRef}
    >
      <section className="mk-hero" ref={sectionRef} aria-labelledby="mk-hero-title">
        <div className="mk-hero-stage" ref={stageRef}>
          <motion.div
            className="mk-hero-copy"
            style={isStatic ? undefined : { opacity: introOpacity, y: introY }}
          >
            <div className="mk-pills">
              <a href="#how" className="mk-pill">
                <span className="mk-pill-tag">New</span>
                In-app Help launcher
                <span className="mk-pill-arrow" aria-hidden>
                  →
                </span>
              </a>
              <a href="#why" className="mk-pill">
                <span className="mk-pill-tag">SDK-only</span>
                No browser extension
              </a>
            </div>

            <h1 id="mk-hero-title">
              <span className="mk-hero-line">
                Most onboarding{" "}
                <span className="mk-tile" aria-hidden>
                  <MavcueMark />
                </span>{" "}
                <span className="mk-nowrap">is a slideshow.</span>
              </span>
              <span className="mk-hero-line mk-dim">
                So we made every step{" "}
                <span className="mk-tile" aria-hidden>
                  <SpotlightMascot variant="indigo" />
                </span>{" "}
                <span className="mk-accent">earn its place.</span>
              </span>
            </h1>

            <p className="mk-hero-sub">
              Mavcue turns your real product into a guided tour. Pick any
              element in your app, choose what finishing looks like — a click, an
              app event, or a route — and publish versioned guides your users can
              run automatically or from an in-app Help button.
            </p>

            <div className="mk-hero-tags">
              <span className="mk-tag">
                <span className="mk-tag-ico" aria-hidden>
                  ◉
                </span>
                One lightweight SDK
              </span>
              <span className="mk-tag">
                <span className="mk-tag-ico" aria-hidden>
                  ⌁
                </span>
                Click, event or route completion
              </span>
              <span className="mk-tag">
                <span className="mk-tag-ico" aria-hidden>
                  ⌘
                </span>
                Help launcher + route suggestions
              </span>
              <span className="mk-tag">
                <span className="mk-tag-ico" aria-hidden>
                  ↺
                </span>
                Versioned publish + rollback
              </span>
            </div>

            <div className="mk-hero-cta">
              <Link href="/login" className="mk-btn mk-btn-dark">
                Start free
                <span aria-hidden>→</span>
              </Link>
              {demoUrl ? (
                <a
                  href={demoUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="mk-btn mk-btn-light"
                >
                  Try the live demo
                </a>
              ) : null}
              <a href="#how" className="mk-btn mk-btn-ghost">
                See how it works
              </a>
            </div>
          </motion.div>

          <motion.p
            className="mk-sentence"
            style={isStatic ? undefined : { opacity: sentenceOpacity }}
            aria-label="Guide users past signup. Help them discover features, finish real workflows, and get more value from your product, right inside your app."
          >
            {SENTENCE.map((token, index) =>
              token.kind === "word" ? (
                <SentenceWord
                  key={`${token.text}-${index}`}
                  progress={smoothProgress}
                  index={WORD_INDEX[index]!}
                  text={token.text}
                />
              ) : (
                <span
                  key={`slot-${token.index}`}
                  className="mk-slot"
                  ref={(element) => {
                    slotRefs.current[token.index] = element;
                  }}
                  aria-hidden
                >
                  {isStatic ? (
                    <SpotlightMascot
                      variant={CARD_ITEMS[token.index]!.variant}
                    />
                  ) : null}
                </span>
              ),
            )}
          </motion.p>

          <div className="mk-mascot-row" aria-hidden>
            {CARD_ITEMS.map((item, index) => (
              <span
                key={item.variant}
                ref={(element) => {
                  rowRefs.current[index] = element;
                }}
              />
            ))}
          </div>

          {!isStatic && geometry
            ? CARD_ITEMS.map((item, index) => (
              <FlyingMascot
                key={item.variant}
                index={index}
                progress={smoothProgress}
                settle={smoothSettle}
                geometry={geometry}
                cardOpacity={cardOpacity[index]!}
              />
            ))
            : null}
        </div>
      </section>

      <div className="mk-wrap mk-five">
        <div className="mk-dark">
          <div className="mk-dark-top">
            <span className="mk-dark-icon" aria-hidden>
              <MavcueMark />
            </span>
            <span>One pick gives you five moves.</span>
            <span className="mk-dark-pill">
              <i />5 moves
            </span>
          </div>

          <div className="mk-dark-row">
            {CARD_ITEMS.map((item, index) => (
              <motion.figure
                key={item.variant}
                className="mk-dark-figure"
                tabIndex={0}
                ref={(element) => {
                  cardRefs.current[index] = element;
                }}
                style={isStatic ? undefined : { opacity: cardOpacity[index] }}
              >
                <SpotlightMascot variant={item.variant} />
                <figcaption>
                  <b>{item.name}</b>
                  <span>{item.role}</span>
                </figcaption>
              </motion.figure>
            ))}
          </div>

          <div className="mk-dark-bar">
            Pick once. Choose one rule per step. Ship every change as a version.
          </div>
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------- nav */

/** Sticky nav that gains a surface once the page has moved. */
export function MarketingNav() {
  const [scrolled, setScrolled] = useState(false);
  const menuRef = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <header className={`mk-nav${scrolled ? " is-scrolled" : ""}`}>
      <div className="mk-wrap mk-nav-inner">
        <Link href="/" aria-label="Mavcue home" className="mk-nav-brand">
          <span className="mk-brand">
            <MavcueMark className="mk-brand-mark" />
            <span>Mavcue</span>
          </span>
        </Link>

        <nav className="mk-nav-links" aria-label="Primary">
          <Link href="/#blocks">Features</Link>
          <Link href="/#how">How it works</Link>
          <Link href="/#why">Why Mavcue</Link>
          <Link href="/pricing">Pricing</Link>
          <Link href="/login" className="mk-nav-login">
            Log in
          </Link>
          <Link href="/login" className="mk-nav-cta">
            Start free
          </Link>
        </nav>

        <div className="mk-nav-mobile">
          <Link href="/login" className="mk-nav-cta">
            Start free
          </Link>
          <details className="mk-nav-menu" ref={menuRef}>
            <summary aria-label="Open menu">
              <span aria-hidden>☰</span> Menu
            </summary>
            <nav
              className="mk-nav-menu-panel"
              aria-label="Sections"
              onClick={(event) => {
                if ((event.target as HTMLElement).closest("a")) {
                  menuRef.current?.removeAttribute("open");
                }
              }}
            >
              <Link href="/#blocks">Features</Link>
              <Link href="/#how">How it works</Link>
              <Link href="/#why">Why Mavcue</Link>
              <Link href="/pricing">Pricing</Link>
              <Link href="/login">Log in</Link>
            </nav>
          </details>
        </div>
      </div>
    </header>
  );
}
