import React, { useEffect, useRef } from 'react';
import { SeededRNG } from '../sim/prng';
import type { DevelopmentEra, Settlement, SimulationState } from '../sim/types';

interface CityViewCanvasProps {
  settlement: Settlement;
  state: SimulationState;
  isDark: boolean;
}

/**
 * Procedural Detailed City View Canvas.
 * Renders a live urban district plan strictly derived from the settlement's
 * current population, era, housing coverage/quality, coastal/river geography,
 * pollution, energy mix, and built facilities.
 */
export const CityViewCanvas: React.FC<CityViewCanvasProps> = ({ settlement, state, isDark }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const w = 440;
    const h = 230;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const rng = new SeededRNG(settlement.cellIndex * 7919 + state.seed);
    const centerCell = state.world.cells[settlement.cellIndex];
    const era: DevelopmentEra = state.era;
    const isAbandoned = settlement.tier === 'abandoned';
    const crowding = settlement.population / Math.max(1, settlement.housingCapacity);

    // 1. Sky / Horizon backdrop tinted by actual local air pollution & era
    const smog = Math.min(1, settlement.localPollution / 75);
    const skyGrad = ctx.createLinearGradient(0, 0, 0, h * 0.62);
    if (isDark) {
      skyGrad.addColorStop(0, smog > 0.45 ? '#2b241f' : '#0f1f30');
      skyGrad.addColorStop(1, smog > 0.45 ? '#4c3a2d' : '#1b354b');
    } else {
      skyGrad.addColorStop(0, smog > 0.45 ? '#9c8c78' : '#7eb0cf');
      skyGrad.addColorStop(1, smog > 0.45 ? '#c7b299' : '#d5e6f0');
    }
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, w, h);

    // 2. Distant hills reflecting actual elevation
    const hillHeight = Math.min(58, 16 + centerCell.elevation * 0.05);
    ctx.fillStyle = isDark ? '#1a2d34' : '#7b9987';
    ctx.beginPath();
    ctx.moveTo(0, h * 0.58);
    for (let x = 0; x <= w; x += 22) {
      const y = h * 0.58 - Math.sin(x * 0.015 + settlement.x) * hillHeight * 0.5 - hillHeight * 0.35;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fill();

    // 3. Ground plane (fertile farmland outskirts vs urban concrete)
    ctx.fillStyle = isDark ? '#1e2c24' : '#8aa67a';
    ctx.fillRect(0, h * 0.56, w, h * 0.44);

    // Waterfront if settlement is coastal or on a river
    if (settlement.isPort || centerCell.isRiver) {
      ctx.fillStyle = isDark ? '#16425b' : '#4d8cb0';
      ctx.fillRect(0, h * 0.80, w, h * 0.20);
      ctx.fillStyle = 'rgba(255,255,255,0.14)';
      for (let i = 0; i < 8; i++) {
        ctx.fillRect(20 + i * 54, h * 0.86 + (i % 2) * 8, 28, 1.5);
      }
    }

    // 4. Procedural Skyline & Urban Districts based on real population & era
    const buildingCount = isAbandoned
      ? 14
      : Math.min(56, Math.max(10, Math.floor(Math.log10(Math.max(500, settlement.population)) * 9.5)));
    const maxStories =
      isAbandoned
        ? 3
        : era === 'post_scarcity'
        ? 26
        : era === 'autonomous'
        ? 20
        : era === 'information'
        ? 14
        : era === 'industrial'
        ? 8
        : 4;

    const buildings: { x: number; w: number; h: number; kind: 'res' | 'ind' | 'arcology' | 'shanty' }[] = [];
    for (let i = 0; i < buildingCount; i++) {
      const distFromCenter = Math.abs(i / buildingCount - 0.5) * 2; // 0 center .. 1 edge
      const bx = 22 + (i / buildingCount) * (w - 58) + rng.range(-5, 5);
      const bw = rng.range(9, 20);
      const densityScale = Math.max(0.22, 1 - distFromCenter * 0.72);
      const stories = Math.max(1, Math.round(maxStories * densityScale * rng.range(0.55, 1.15)));
      const bh = stories * 3.8 + 8;

      let kind: 'res' | 'ind' | 'arcology' | 'shanty' = 'res';
      if (distFromCenter > 0.68 && settlement.industrialOutput > 15 && i % 2 === 0) kind = 'ind';
      else if (crowding > 1.08 && distFromCenter > 0.65 && i % 2 === 1) kind = 'shanty';
      else if (era === 'post_scarcity' && distFromCenter < 0.4) kind = 'arcology';

      buildings.push({ x: bx, w: bw, h: bh, kind });
    }

    // Sort back-to-front
    buildings.sort((a, b) => b.h - a.h);
    const baselineY = settlement.isPort || centerCell.isRiver ? h * 0.80 : h * 0.88;

    for (const b of buildings) {
      const topY = baselineY - b.h;
      if (b.kind === 'arcology') {
        ctx.fillStyle = isDark ? '#325d69' : '#d7eaec';
        ctx.beginPath();
        ctx.moveTo(b.x, baselineY);
        ctx.lineTo(b.x + b.w * 0.18, topY);
        ctx.lineTo(b.x + b.w * 0.82, topY);
        ctx.lineTo(b.x + b.w, baselineY);
        ctx.closePath();
        ctx.fill();
        // Vertical green biosphere terraces
        ctx.fillStyle = '#48bb78';
        for (let ty = topY + 8; ty < baselineY - 6; ty += 14) {
          ctx.fillRect(b.x + 2, ty, b.w - 4, 2.2);
        }
      } else if (b.kind === 'ind') {
        ctx.fillStyle = isDark ? '#4a4742' : '#736d66';
        ctx.fillRect(b.x, baselineY - Math.min(b.h, 32), b.w + 4, Math.min(b.h, 32));
        // Smokestack
        ctx.fillRect(b.x + b.w - 2, baselineY - Math.min(b.h, 32) - 16, 4, 16);
        if (settlement.localPollution > 15 && !isAbandoned) {
          ctx.fillStyle = 'rgba(180,175,165,0.35)';
          ctx.beginPath();
          ctx.arc(b.x + b.w + 2, baselineY - Math.min(b.h, 32) - 21, 5, 0, Math.PI * 2);
          ctx.arc(b.x + b.w + 8, baselineY - Math.min(b.h, 32) - 25, 7, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (b.kind === 'shanty') {
        ctx.fillStyle = isDark ? '#665344' : '#967c65';
        ctx.fillRect(b.x, baselineY - 12, b.w * 0.85, 12);
      } else {
        ctx.fillStyle = isAbandoned
          ? '#524f4a'
          : era === 'pioneer'
          ? isDark
            ? '#7d6e5a'
            : '#c7b59a'
          : era === 'information' || era === 'autonomous'
          ? isDark
            ? '#2b4257'
            : '#94adc2'
          : isDark
          ? '#3b4856'
          : '#a8b0b8';
        ctx.fillRect(b.x, topY, b.w, b.h);
        ctx.strokeStyle = isDark ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.14)';
        ctx.lineWidth = 0.8;
        ctx.strokeRect(b.x, topY, b.w, b.h);

        // Lit windows (dimmed during energy blackouts or abandonment!)
        if (!isAbandoned && state.energy.shortageRatio < 0.35) {
          ctx.fillStyle =
            era === 'autonomous' || era === 'post_scarcity'
              ? 'rgba(126, 249, 255, 0.55)'
              : 'rgba(252, 211, 117, 0.58)';
          for (let wy = topY + 4; wy < baselineY - 5; wy += 6) {
            for (let wx = b.x + 2.5; wx < b.x + b.w - 3; wx += 4.5) {
              if (rng.next() > 0.32 + state.energy.shortageRatio) {
                ctx.fillRect(wx, wy, 2.2, 2.5);
              }
            }
          }
        }
      }
    }

    // 5. Greenbelt trees reflecting real forestCover
    const treeCount = Math.round(centerCell.forestCover * 18);
    ctx.fillStyle = isDark ? '#2d6a4f' : '#3d8259';
    for (let t = 0; t < treeCount; t++) {
      const tx = 14 + rng.range(0, w - 28);
      ctx.beginPath();
      ctx.arc(tx, baselineY - 4, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // 6. Electrified transit viaduct if unlocked
    if (state.tech.some((t) => t.id === 'electrified_transit' && t.unlocked) && !isAbandoned) {
      ctx.strokeStyle = '#56e39f';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, baselineY - 12);
      ctx.lineTo(w, baselineY - 12);
      ctx.stroke();
    }

    // 7. Smog overlay if polluted
    if (smog > 0.15) {
      ctx.fillStyle = `rgba(145, 128, 102, ${smog * 0.36})`;
      ctx.fillRect(0, 0, w, h);
    }

    // Caption bar
    ctx.fillStyle = 'rgba(9, 16, 24, 0.68)';
    ctx.fillRect(0, 0, w, 24);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '600 11px "IBM Plex Mono", monospace';
    ctx.fillText(
      `${settlement.name.toUpperCase()} · ${settlement.tier.toUpperCase()} · ERA: ${era.replace(/_/g, ' ').toUpperCase()}`,
      10,
      15
    );
  }, [settlement, state, isDark]);

  return (
    <canvas
      ref={canvasRef}
      style={{
        width: '100%',
        height: 'auto',
        aspectRatio: '440 / 230',
        borderRadius: '6px',
        display: 'block',
        border: '1px solid var(--border-subtle)',
      }}
    />
  );
};
