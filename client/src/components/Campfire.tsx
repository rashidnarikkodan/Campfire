"use client";

import { useCallback, useMemo, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";

type CampfireProps = {
  intensity?: number;
  size?: "hero" | "room" | "compact";
  onStoke?: () => void;
  fullScreen?: boolean;
};

interface EmberSpec {
  id: number;
  xOffset: number;
  driftX: number;
  size: number;
  duration: number;
  delay: number;
}

const EMBER_SPECS: EmberSpec[] = Array.from({ length: 18 }, (_, i) => ({
  id: i,
  xOffset: ((i * 37) % 100) - 50,
  driftX: ((i * 53) % 70) - 35,
  size: 2.5 + (i % 4) * 1.2,
  duration: 2.4 + (i % 5) * 0.55,
  delay: (i % 7) * 0.35,
}));

const SIZE_CLASSES: Record<NonNullable<CampfireProps["size"]>, string> = {
  hero: "w-48 h-48 sm:w-64 sm:h-64 md:w-72 md:h-72",
  room: "w-44 h-44 sm:w-60 sm:h-60 md:w-72 md:h-72",
  compact: "w-28 h-28 sm:w-36 sm:h-36",
};

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

export default function Campfire({
  intensity = 0.5,
  size = "room",
  onStoke,
  fullScreen = false,
}: CampfireProps) {
  const prefersReducedMotion = useReducedMotion();
  const [burstKey, setBurstKey] = useState(0);
  const [isStoking, setIsStoking] = useState(false);

  const level = clamp(intensity + (isStoking ? 0.35 : 0), 0.25, 2.0);
  const flameScale = 0.85 + (level - 0.5) * 0.28;
  const glowOpacity = clamp(0.28 + level * 0.22, 0.2, 0.75);
  const animSpeed = prefersReducedMotion ? 6 : clamp(2.1 - level * 0.45, 0.9, 2.2);

  const burstSparks = useMemo(
    () =>
      Array.from({ length: 10 }, (_, i) => ({
        id: `${burstKey}-${i}`,
        angle: -150 + i * (120 / 9),
        distance: 55 + (i % 3) * 28,
        size: 3 + (i % 3) * 1.5,
      })),
    [burstKey]
  );

  const handleStoke = useCallback(() => {
    setBurstKey((prev) => prev + 1);
    setIsStoking(true);
    setTimeout(() => setIsStoking(false), 650);
    onStoke?.();
  }, [onStoke]);

  const fireCore = (
    <motion.div
      role="button"
      tabIndex={0}
      aria-label="Stoke the campfire"
      onClick={handleStoke}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          handleStoke();
        }
      }}
      whileHover={!prefersReducedMotion ? { scale: 1.04 } : undefined}
      whileTap={!prefersReducedMotion ? { scale: 0.94 } : undefined}
      transition={{ type: "spring", stiffness: 320, damping: 20 }}
      className={`relative flex items-center justify-center select-none pointer-events-auto cursor-pointer touch-manipulation ${SIZE_CLASSES[size]}`}
    >
      {/* Ambient radial heat aura */}
      <motion.div
        aria-hidden="true"
        animate={
          prefersReducedMotion
            ? { opacity: glowOpacity }
            : {
                scale: [1, 1.08 + level * 0.05, 0.98, 1],
                opacity: [glowOpacity * 0.85, glowOpacity, glowOpacity * 0.9, glowOpacity * 0.85],
              }
        }
        transition={{ duration: animSpeed * 1.6, repeat: Infinity, ease: "easeInOut" }}
        className="absolute inset-[-25%] rounded-full bg-[radial-gradient(circle,rgba(255,140,45,0.48)_0%,rgba(234,88,12,0.18)_45%,transparent_72%)] blur-2xl"
      />

      {/* Rising ambient embers */}
      {!prefersReducedMotion && (
        <div aria-hidden="true" className="absolute inset-0 overflow-visible pointer-events-none">
          {EMBER_SPECS.map((ember) => (
            <motion.span
              key={ember.id}
              initial={{ opacity: 0, y: 20, x: ember.xOffset, scale: 0.6 }}
              animate={{
                opacity: [0, 0.9, 0.7, 0],
                y: [24, -40 * level, -110 * level, -165 * level],
                x: [ember.xOffset, ember.xOffset + ember.driftX * 0.5, ember.xOffset + ember.driftX],
                scale: [0.5, 1, 0.75, 0.2],
              }}
              transition={{
                duration: ember.duration / (0.75 + level * 0.25),
                delay: ember.delay,
                repeat: Infinity,
                ease: "easeOut",
              }}
              style={{
                width: ember.size,
                height: ember.size,
                left: "50%",
                top: "52%",
              }}
              className="absolute rounded-full bg-amber-300 shadow-[0_0_8px_rgba(251,191,36,0.9)]"
            />
          ))}
        </div>
      )}

      {/* Interactive stoke burst sparks */}
      <AnimatePresence>
        {burstKey > 0 && !prefersReducedMotion && (
          <div key={burstKey} aria-hidden="true" className="absolute inset-0 pointer-events-none">
            {burstSparks.map((spark) => {
              const rad = (spark.angle * Math.PI) / 180;
              const tx = Math.cos(rad) * spark.distance;
              const ty = Math.sin(rad) * spark.distance - 24;
              return (
                <motion.span
                  key={spark.id}
                  initial={{ opacity: 1, x: 0, y: 0, scale: 1.2 }}
                  animate={{ opacity: 0, x: tx, y: ty, scale: 0.2 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.65, ease: "easeOut" }}
                  style={{
                    width: spark.size,
                    height: spark.size,
                    left: "50%",
                    top: "52%",
                  }}
                  className="absolute rounded-full bg-yellow-200 shadow-[0_0_10px_rgba(253,224,71,0.95)]"
                />
              );
            })}
          </div>
        )}
      </AnimatePresence>

      {/* Multi-layered SVG flame & charred logs */}
      <motion.svg
        viewBox="0 0 200 200"
        className="relative z-10 h-full w-full overflow-visible drop-shadow-[0_0_24px_rgba(255,120,30,0.45)]"
        animate={{ scale: flameScale }}
        transition={{ type: "spring", stiffness: 160, damping: 18 }}
      >
        <defs>
          <radialGradient id="coalGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#ffedd5" />
            <stop offset="40%" stopColor="#fb923c" />
            <stop offset="100%" stopColor="#7c2d12" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="outerFlame" x1="50%" y1="100%" x2="50%" y2="0%">
            <stop offset="0%" stopColor="#dc2626" />
            <stop offset="50%" stopColor="#f97316" />
            <stop offset="100%" stopColor="#fbbf24" stopOpacity="0.85" />
          </linearGradient>
          <linearGradient id="midFlame" x1="50%" y1="100%" x2="50%" y2="0%">
            <stop offset="0%" stopColor="#ea580c" />
            <stop offset="55%" stopColor="#fb923c" />
            <stop offset="100%" stopColor="#fde047" />
          </linearGradient>
          <linearGradient id="innerFlame" x1="50%" y1="100%" x2="50%" y2="0%">
            <stop offset="0%" stopColor="#fde047" />
            <stop offset="100%" stopColor="#fffbeb" />
          </linearGradient>
        </defs>

        {/* Ground ember bed */}
        <motion.ellipse
          cx="100"
          cy="154"
          rx="54"
          ry="14"
          fill="url(#coalGlow)"
          animate={
            prefersReducedMotion
              ? undefined
              : { rx: [52, 58, 53], opacity: [0.75, 0.95, 0.75] }
          }
          transition={{ duration: animSpeed * 1.4, repeat: Infinity, ease: "easeInOut" }}
        />

        {/* Crossed charred logs */}
        <g>
          <rect
            x="48"
            y="144"
            width="104"
            height="14"
            rx="7"
            transform="rotate(-14 100 151)"
            fill="#29170f"
            stroke="#432315"
            strokeWidth="1.5"
          />
          <rect
            x="48"
            y="144"
            width="104"
            height="14"
            rx="7"
            transform="rotate(14 100 151)"
            fill="#1f110b"
            stroke="#3a1e12"
            strokeWidth="1.5"
          />
          <ellipse cx="100" cy="152" rx="22" ry="6" fill="#f97316" opacity="0.55" />
        </g>

        {/* Outer flame tongue */}
        <motion.path
          d="M100 32 C122 66, 146 92, 138 128 C132 148, 116 154, 100 154 C84 154, 68 148, 62 128 C54 92, 78 66, 100 32 Z"
          fill="url(#outerFlame)"
          style={{ originX: "100px", originY: "152px" }}
          animate={
            prefersReducedMotion
              ? undefined
              : {
                  scaleX: [1, 1.05, 0.96, 1.03, 1],
                  scaleY: [1, 1.09, 0.95, 1.06, 1],
                  skewX: [0, -3, 3.5, -2, 0],
                }
          }
          transition={{ duration: animSpeed, repeat: Infinity, ease: "easeInOut" }}
        />

        {/* Secondary side licks */}
        <motion.path
          d="M78 76 C90 94, 92 120, 82 142 C72 142, 62 128, 66 108 C68 94, 72 86, 78 76 Z"
          fill="url(#outerFlame)"
          opacity="0.78"
          style={{ originX: "78px", originY: "142px" }}
          animate={
            prefersReducedMotion
              ? undefined
              : { scaleY: [0.95, 1.12, 0.9, 1.06, 0.95], skewX: [2, -4, 3, 2] }
          }
          transition={{ duration: animSpeed * 0.85, repeat: Infinity, ease: "easeInOut" }}
        />
        <motion.path
          d="M122 76 C128 86, 132 94, 134 108 C138 128, 128 142, 118 142 C108 120, 110 94, 122 76 Z"
          fill="url(#outerFlame)"
          opacity="0.78"
          style={{ originX: "122px", originY: "142px" }}
          animate={
            prefersReducedMotion
              ? undefined
              : { scaleY: [1.05, 0.92, 1.14, 0.96, 1.05], skewX: [-2, 4, -3, -2] }
          }
          transition={{ duration: animSpeed * 0.9, repeat: Infinity, ease: "easeInOut" }}
        />

        {/* Mid amber flame */}
        <motion.path
          d="M100 58 C116 84, 130 104, 124 132 C120 146, 110 152, 100 152 C90 152, 80 146, 76 132 C70 104, 84 84, 100 58 Z"
          fill="url(#midFlame)"
          style={{ originX: "100px", originY: "152px" }}
          animate={
            prefersReducedMotion
              ? undefined
              : {
                  scaleX: [1, 0.94, 1.06, 0.97, 1],
                  scaleY: [1, 1.12, 0.93, 1.07, 1],
                  skewX: [0, 3.5, -3, 2, 0],
                }
          }
          transition={{ duration: animSpeed * 0.82, repeat: Infinity, ease: "easeInOut" }}
        />

        {/* Inner white-gold core */}
        <motion.path
          d="M100 92 C110 108, 116 122, 112 138 C109 147, 104 150, 100 150 C96 150, 91 147, 88 138 C84 122, 90 108, 100 92 Z"
          fill="url(#innerFlame)"
          style={{ originX: "100px", originY: "150px" }}
          animate={
            prefersReducedMotion
              ? undefined
              : {
                  scaleX: [1, 1.08, 0.94, 1],
                  scaleY: [1, 1.14, 0.92, 1],
                }
          }
          transition={{ duration: animSpeed * 0.7, repeat: Infinity, ease: "easeInOut" }}
        />
      </motion.svg>
    </motion.div>
  );

  if (fullScreen) {
    return (
      <div className="relative flex h-full w-full items-center justify-center overflow-hidden pointer-events-none">
        <div className="translate-y-[8vh] sm:translate-y-[4vh]">{fireCore}</div>
      </div>
    );
  }

  return fireCore;
}
