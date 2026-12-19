import { CSSProperties, useMemo } from 'react';

interface SnowfallOverlayProps {
  hidden: boolean;
  count?: number;
}

interface SnowflakeSpec {
  id: number;
  size: number;
  left: string;
  duration: string;
  delay: string;
  drift: string;
  opacity: string;
}

export function SnowfallOverlay({ hidden, count = 18 }: SnowfallOverlayProps) {
  const flakes = useMemo<SnowflakeSpec[]>(() => {
    // Deterministic pseudo-random distribution so particles never jump on re-render.
    return Array.from({ length: count }, (_, i) => {
      const seedA = Math.sin((i + 1) * 12.9898) * 43758.5453;
      const randA = seedA - Math.floor(seedA);
      const seedB = Math.sin((i + 1) * 78.233) * 43758.5453;
      const randB = seedB - Math.floor(seedB);
      const seedC = Math.sin((i + 1) * 45.164) * 43758.5453;
      const randC = seedC - Math.floor(seedC);
      const size = 2.5 + randA * 3.5;
      const duration = 7 + randB * 5;
      return {
        id: i,
        size,
        left: `${(randC * 100).toFixed(2)}%`,
        duration: `${duration.toFixed(2)}s`,
        delay: `${(-randA * duration).toFixed(2)}s`,
        drift: `${((randB - 0.5) * 32).toFixed(1)}px`,
        opacity: (0.35 + randC * 0.35).toFixed(2),
      };
    });
  }, [count]);

  if (hidden) return null;

  return (
    <div
      id="app-snowfall"
      className="fixed inset-0 overflow-hidden pointer-events-none z-20"
      aria-hidden="true"
    >
      {flakes.map((f) => (
        <span
          key={f.id}
          className="snowflake-particle"
          style={
            {
              width: `${f.size.toFixed(2)}px`,
              height: `${f.size.toFixed(2)}px`,
              left: f.left,
              '--snow-duration': f.duration,
              '--snow-delay': f.delay,
              '--snow-drift': f.drift,
              '--snow-opacity': f.opacity,
            } as CSSProperties
          }
        />
      ))}
    </div>
  );
}
