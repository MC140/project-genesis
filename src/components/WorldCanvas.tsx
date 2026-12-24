import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Maximize2, ZoomIn, ZoomOut } from 'lucide-react';
import { getOverlayLegend, WorldMapRenderer, type CameraState } from '../renderer/WorldRenderer';
import type { MapOverlayMode, SimulationState } from '../sim/types';

interface WorldCanvasProps {
  state: SimulationState;
  overlay: MapOverlayMode;
  onChangeOverlay: (mode: MapOverlayMode) => void;
  isDark: boolean;
  selectedSettlementId: string | null;
  selectedCellIndex: number | null;
  onSelectSettlement: (id: string) => void;
  onSelectCell: (cellIndex: number) => void;
}

const OVERLAY_OPTIONS: { id: MapOverlayMode; label: string }[] = [
  { id: 'living_world', label: 'Living World' },
  { id: 'population', label: 'Population' },
  { id: 'economy', label: 'Economy' },
  { id: 'agriculture', label: 'Agriculture' },
  { id: 'minerals', label: 'Minerals' },
  { id: 'pollution', label: 'Pollution' },
  { id: 'energy', label: 'Energy' },
  { id: 'elevation', label: 'Elevation' },
  { id: 'climate_flood', label: 'Climate & Flood' },
];

export const WorldCanvas: React.FC<WorldCanvasProps> = ({
  state,
  overlay,
  onChangeOverlay,
  isDark,
  selectedSettlementId,
  selectedCellIndex,
  onSelectSettlement,
  onSelectCell,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rendererRef = useRef<WorldMapRenderer | null>(null);

  const [camera, setCamera] = useState<CameraState>({ offsetX: 20, offsetY: 20, zoom: 7 });
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const dragRef = useRef<{ active: boolean; moved: boolean; startX: number; startY: number; origOx: number; origOy: number }>({
    active: false,
    moved: false,
    startX: 0,
    startY: 0,
    origOx: 0,
    origOy: 0,
  });

  const fitIsland = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const pad = 36;
    const zoomX = (rect.width - pad * 2) / state.world.width;
    const zoomY = (rect.height - pad * 2) / state.world.height;
    const z = Math.max(3, Math.min(18, Math.min(zoomX, zoomY)));
    const ox = (rect.width - state.world.width * z) * 0.5;
    const oy = (rect.height - state.world.height * z) * 0.5;
    setCamera({ offsetX: ox, offsetY: oy, zoom: z });
  }, [state.world.width, state.world.height]);

  useEffect(() => {
    fitIsland();
    const onResize = () => fitIsland();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [fitIsland]);

  // Animation loop for smooth map & subtle trade flow pulses
  useEffect(() => {
    if (!rendererRef.current) {
      rendererRef.current = new WorldMapRenderer(state.world.width, state.world.height);
    }

    let rafId = 0;
    const draw = (time: number) => {
      const canvas = canvasRef.current;
      const container = containerRef.current;
      if (canvas && container && rendererRef.current) {
        const dpr = window.devicePixelRatio || 1;
        const rect = container.getBoundingClientRect();
        const cw = Math.max(100, Math.floor(rect.width));
        const ch = Math.max(100, Math.floor(rect.height));
        if (canvas.width !== Math.floor(cw * dpr) || canvas.height !== Math.floor(ch * dpr)) {
          canvas.width = Math.floor(cw * dpr);
          canvas.height = Math.floor(ch * dpr);
        }
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          rendererRef.current.render(
            ctx,
            cw,
            ch,
            state,
            camera,
            overlay,
            isDark,
            selectedSettlementId,
            selectedCellIndex,
            hoveredIdx,
            time
          );
        }
      }
      rafId = requestAnimationFrame(draw);
    };
    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, [state, camera, overlay, isDark, selectedSettlementId, selectedCellIndex, hoveredIdx]);

  const screenToCell = (clientX: number, clientY: number): number | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const gx = Math.floor((clientX - rect.left - camera.offsetX) / camera.zoom);
    const gy = Math.floor((clientY - rect.top - camera.offsetY) / camera.zoom);
    if (gx < 0 || gx >= state.world.width || gy < 0 || gy >= state.world.height) return null;
    return gy * state.world.width + gx;
  };

  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    const factor = e.deltaY < 0 ? 1.18 : 1 / 1.18;
    setCamera((prev) => {
      const nextZoom = Math.max(3, Math.min(34, prev.zoom * factor));
      const worldX = (mx - prev.offsetX) / prev.zoom;
      const worldY = (my - prev.offsetY) / prev.zoom;
      return {
        zoom: nextZoom,
        offsetX: mx - worldX * nextZoom,
        offsetY: my - worldY * nextZoom,
      };
    });
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    dragRef.current = {
      active: true,
      moved: false,
      startX: e.clientX,
      startY: e.clientY,
      origOx: camera.offsetX,
      origOy: camera.offsetY,
    };
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (dragRef.current.active) {
      const dx = e.clientX - dragRef.current.startX;
      const dy = e.clientY - dragRef.current.startY;
      if (Math.abs(dx) > 3 || Math.abs(dy) > 3) dragRef.current.moved = true;
      setCamera((prev) => ({
        ...prev,
        offsetX: dragRef.current.origOx + dx,
        offsetY: dragRef.current.origOy + dy,
      }));
    } else {
      setHoveredIdx(screenToCell(e.clientX, e.clientY));
    }
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    const wasClick = dragRef.current.active && !dragRef.current.moved;
    dragRef.current.active = false;
    if (!wasClick) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;

    // Check settlement hit test in screen space first
    let hitSettlement: string | null = null;
    let bestD = 18;
    for (const s of state.settlements) {
      const sx = camera.offsetX + (s.x + 0.5) * camera.zoom;
      const sy = camera.offsetY + (s.y + 0.5) * camera.zoom;
      const d = Math.hypot(mx - sx, my - sy);
      if (d < bestD) {
        bestD = d;
        hitSettlement = s.id;
      }
    }

    if (hitSettlement) {
      onSelectSettlement(hitSettlement);
      return;
    }

    const idx = screenToCell(e.clientX, e.clientY);
    if (idx !== null) onSelectCell(idx);
  };

  const adjustZoom = (mult: number) => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.width * 0.5;
    const cy = rect.height * 0.5;
    setCamera((prev) => {
      const nextZoom = Math.max(3, Math.min(34, prev.zoom * mult));
      const wx = (cx - prev.offsetX) / prev.zoom;
      const wy = (cy - prev.offsetY) / prev.zoom;
      return { zoom: nextZoom, offsetX: cx - wx * nextZoom, offsetY: cy - wy * nextZoom };
    });
  };

  const hoveredCell = hoveredIdx !== null ? state.world.cells[hoveredIdx] : null;
  const legend = getOverlayLegend(overlay);

  return (
    <div ref={containerRef} className="map-stage">
      <canvas
        ref={canvasRef}
        id="genesis-world-canvas"
        style={{ width: '100%', height: '100%', display: 'block', cursor: dragRef.current.active ? 'grabbing' : 'crosshair' }}
        onWheel={handleWheel}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={() => setHoveredIdx(null)}
      />

      {/* Top Overlay Controls & Zoom */}
      <div className="map-toolbar-top">
        <div className="overlay-strip" role="toolbar" aria-label="Geographic Overlays">
          {OVERLAY_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              id={`overlay-${opt.id}`}
              className={`overlay-btn ${overlay === opt.id ? 'active' : ''}`}
              onClick={() => onChangeOverlay(opt.id)}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div className="map-zoom-cluster">
          <button id="map-zoom-in" className="btn btn-icon" title="Zoom In" onClick={() => adjustZoom(1.3)}>
            <ZoomIn size={14} />
          </button>
          <button id="map-zoom-out" className="btn btn-icon" title="Zoom Out" onClick={() => adjustZoom(1 / 1.3)}>
            <ZoomOut size={14} />
          </button>
          <button id="map-fit-island" className="btn btn-icon" title="Fit Island" onClick={fitIsland}>
            <Maximize2 size={14} />
          </button>
        </div>
      </div>

      {/* Live Cell Hover Telemetry */}
      {hoveredCell && (
        <div className="map-hover-bar">
          {hoveredCell.isLand
            ? `(${(hoveredCell.x * state.world.cellSizeKm).toFixed(0)}km, ${(hoveredCell.y * state.world.cellSizeKm).toFixed(0)}km) · ${Math.round(hoveredCell.elevation)}m · ${hoveredCell.biome.replace(/_/g, ' ')} · Soil ${Math.round(hoveredCell.soilFertility * 100)}% · Forest ${Math.round(hoveredCell.forestCover * 100)}%${hoveredCell.facility ? ` · [${hoveredCell.facility.replace(/_/g, ' ')}]` : ''}${hoveredCell.isHarbour ? ' · Natural Harbour' : ''}`
            : `Ocean (${Math.round(hoveredCell.elevation)}m depth)`}
        </div>
      )}

      {/* Overlay Color Legend */}
      <div className="map-legend">
        <div className="map-legend-title">{legend.title}</div>
        <div className="map-legend-stops">
          {legend.stops.map((st) => (
            <span key={st.label} className="legend-stop">
              <span className="legend-swatch" style={{ background: st.color }} />
              {st.label}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
};
