import type {
  DevelopmentEra,
  FacilityType,
  MapOverlayMode,
  Settlement,
  SimulationState,
  WorldCell,
  WorldGrid,
} from '../sim/types';

export interface CameraState {
  offsetX: number;
  offsetY: number;
  zoom: number; // pixels per cell (default ~8..12)
}

export interface OverlayLegend {
  title: string;
  stops: { color: string; label: string }[];
}

export function getOverlayLegend(mode: MapOverlayMode): OverlayLegend {
  switch (mode) {
    case 'living_world':
      return {
        title: 'Living World Relief',
        stops: [
          { color: '#1b3b5a', label: 'Ocean' },
          { color: '#2d6a4f', label: 'Forest' },
          { color: '#c4a84f', label: 'Farmland' },
          { color: '#8d99ae', label: 'Highland' },
          { color: '#e6b87d', label: 'Urban' },
        ],
      };
    case 'population':
      return {
        title: 'Population & Urbanization',
        stops: [
          { color: '#1a2332', label: 'Uninhabited' },
          { color: '#2b5972', label: 'Rural' },
          { color: '#3b9b8e', label: 'Town' },
          { color: '#e8b94f', label: 'City' },
          { color: '#e85d3f', label: 'Metropolis' },
        ],
      };
    case 'economy':
      return {
        title: 'Industrial Suitability & Trade',
        stops: [
          { color: '#1c2430', label: 'Low' },
          { color: '#28527a', label: 'Moderate' },
          { color: '#3b8ea5', label: 'Strong' },
          { color: '#e09f3e', label: 'Hub' },
        ],
      };
    case 'agriculture':
      return {
        title: 'Soil Fertility & Cultivation',
        stops: [
          { color: '#5c4b3c', label: 'Poor' },
          { color: '#7d8a4b', label: 'Moderate' },
          { color: '#4f9d5a', label: 'Fertile' },
          { color: '#d4b445', label: 'Cultivated' },
        ],
      };
    case 'minerals':
      return {
        title: 'Geological Deposits',
        stops: [
          { color: '#b55239', label: 'Iron' },
          { color: '#d98c3f', label: 'Copper' },
          { color: '#58b4c4', label: 'Silicon' },
          { color: '#99a8b8', label: 'Aluminium/Lime' },
          { color: '#3a3c42', label: 'Fuels' },
        ],
      };
    case 'pollution':
      return {
        title: 'Air & Water Pollution (AQI)',
        stops: [
          { color: '#276749', label: 'Clean (<10)' },
          { color: '#b59f3b', label: 'Moderate (25)' },
          { color: '#d96b27', label: 'High (55)' },
          { color: '#b92b27', label: 'Severe (80+)' },
        ],
      };
    case 'energy':
      return {
        title: 'Energy & Grid Corridors',
        stops: [
          { color: '#f0b429', label: 'Solar' },
          { color: '#4dc0b5', label: 'Wind/Hydro' },
          { color: '#e05d44', label: 'Thermal' },
          { color: '#38bdf8', label: 'Nuclear/Fusion' },
        ],
      };
    case 'elevation':
      return {
        title: 'Topography (m ASL)',
        stops: [
          { color: '#14314a', label: '-300m' },
          { color: '#4d7c5c', label: '50m' },
          { color: '#a89f68', label: '500m' },
          { color: '#8f6b53', label: '1200m' },
          { color: '#e6ecef', label: '2000m+' },
        ],
      };
    case 'climate_flood':
      return {
        title: 'Climate Zones & Flood Risk',
        stops: [
          { color: '#d48c46', label: 'Semi-Arid' },
          { color: '#4d8b55', label: 'Temperate' },
          { color: '#2e6f73', label: 'Subtropical' },
          { color: '#5a708c', label: 'Boreal/Alpine' },
          { color: '#d9383a', label: 'High Flood Risk' },
        ],
      };
  }
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function mixRgb(a: [number, number, number], b: [number, number, number], t: number): [number, number, number] {
  const k = clamp(t, 0, 1);
  return [
    Math.round(lerp(a[0], b[0], k)),
    Math.round(lerp(a[1], b[1], k)),
    Math.round(lerp(a[2], b[2], k)),
  ];
}

function computeHillshade(world: WorldGrid): Float32Array {
  const { width, height, cells } = world;
  const shade = new Float32Array(cells.length);
  // NW illumination vector normalized
  const lx = -0.62;
  const ly = -0.62;
  const lz = 0.48;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      const c = cells[idx];
      if (!c.isLand) {
        shade[idx] = 1.0;
        continue;
      }
      const x0 = Math.max(0, x - 1);
      const x1 = Math.min(width - 1, x + 1);
      const y0 = Math.max(0, y - 1);
      const y1 = Math.min(height - 1, y + 1);
      const dzdx = (cells[y * width + x1].elevation - cells[y * width + x0].elevation) / 650;
      const dzdy = (cells[y1 * width + x].elevation - cells[y0 * width + x].elevation) / 650;
      const nx = -dzdx;
      const ny = -dzdy;
      const nz = 1.0;
      const invLen = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz);
      const dot = (nx * lx + ny * ly + nz * lz) * invLen;
      shade[idx] = clamp(0.68 + dot * 0.56, 0.52, 1.24);
    }
  }
  return shade;
}

function eraUrbanColor(era: DevelopmentEra, isDark: boolean): [number, number, number] {
  switch (era) {
    case 'pioneer':
      return [214, 168, 108];
    case 'industrial':
      return [178, 156, 134];
    case 'information':
      return isDark ? [146, 205, 224] : [82, 138, 168];
    case 'autonomous':
      return isDark ? [124, 224, 206] : [54, 152, 140];
    case 'post_scarcity':
      return isDark ? [168, 240, 204] : [58, 168, 128];
    case 'collapse':
      return [138, 118, 102];
  }
}

export class WorldMapRenderer {
  private offscreen: HTMLCanvasElement;
  private offCtx: CanvasRenderingContext2D;
  private imageData: ImageData;
  private hillshade: Float32Array | null = null;
  private cachedSeed = -1;
  private lastRasterTick = -1;
  private lastOverlay: MapOverlayMode | null = null;
  private lastThemeDark: boolean | null = null;

  constructor(width: number, height: number) {
    this.offscreen = document.createElement('canvas');
    this.offscreen.width = width;
    this.offscreen.height = height;
    const ctx = this.offscreen.getContext('2d');
    if (!ctx) throw new Error('Unable to create offscreen 2D context');
    this.offCtx = ctx;
    this.imageData = ctx.createImageData(width, height);
  }

  private ensureRaster(state: SimulationState, overlay: MapOverlayMode, isDark: boolean): void {
    const { world } = state;
    if (this.cachedSeed !== state.seed || !this.hillshade || this.hillshade.length !== world.cells.length) {
      this.hillshade = computeHillshade(world);
      this.cachedSeed = state.seed;
      this.lastRasterTick = -1;
    }

    if (this.lastRasterTick === state.tick && this.lastOverlay === overlay && this.lastThemeDark === isDark) {
      return;
    }

    const data = this.imageData.data;
    const cells = world.cells;
    const shade = this.hillshade;
    const urbanRgb = eraUrbanColor(state.era, isDark);

    for (let i = 0; i < cells.length; i++) {
      const c = cells[i];
      const sh = shade[i];
      let rgb: [number, number, number];

      if (!c.isLand) {
        const depthNorm = clamp(-c.elevation / 340, 0, 1);
        const deepBg: [number, number, number] = isDark ? [9, 19, 29] : [45, 92, 130];
        if (isDark) {
          rgb = mixRgb([26, 66, 94], deepBg, Math.pow(depthNorm, 0.65));
        } else {
          rgb = mixRgb([122, 174, 204], deepBg, Math.pow(depthNorm, 0.68));
        }
        // Subtle bathymetric contour bands near continental shelf
        if (depthNorm < 0.72 && Math.abs(c.elevation % 75) < 4) {
          rgb = [clamp(rgb[0] + 7, 0, 255), clamp(rgb[1] + 9, 0, 255), clamp(rgb[2] + 11, 0, 255)];
        }
        // Smooth 10-cell outer ocean feathering to eliminate any raster perimeter seam
        const edgeDist = Math.min(c.x, world.width - 1 - c.x, c.y, world.height - 1 - c.y);
        if (edgeDist < 10) {
          rgb = mixRgb(deepBg, rgb, edgeDist / 10);
        }
      } else if (c.isLake) {
        rgb = isDark ? [34, 102, 138] : [76, 152, 192];
      } else {
        rgb = this.colorLandCell(c, overlay, urbanRgb, isDark);
        // Apply crisp hillshading
        const shadeStrength = overlay === 'living_world' || overlay === 'elevation' ? 1.0 : 0.45;
        const factor = 1 + (sh - 1) * shadeStrength;
        rgb = [
          clamp(Math.round(rgb[0] * factor), 0, 255),
          clamp(Math.round(rgb[1] * factor), 0, 255),
          clamp(Math.round(rgb[2] * factor), 0, 255),
        ];
        // Subtle coastal rim highlight
        if (c.isCoast) {
          rgb = mixRgb(rgb, isDark ? [190, 186, 155] : [225, 218, 192], 0.2);
        }
      }

      const p = i * 4;
      data[p] = rgb[0];
      data[p + 1] = rgb[1];
      data[p + 2] = rgb[2];
      data[p + 3] = 255;
    }

    this.offCtx.putImageData(this.imageData, 0, 0);
    this.lastRasterTick = state.tick;
    this.lastOverlay = overlay;
    this.lastThemeDark = isDark;
  }

  private colorLandCell(
    c: WorldCell,
    overlay: MapOverlayMode,
    urbanRgb: [number, number, number],
    isDark: boolean
  ): [number, number, number] {
    switch (overlay) {
      case 'living_world': {
        let base: [number, number, number];
        if (c.elevation > 1650) {
          base = [224, 232, 238]; // alpine snow/rock
        } else if (c.elevation > 1120) {
          base = mixRgb([124, 118, 112], [192, 198, 202], (c.elevation - 1120) / 550);
        } else if (c.biome === 'wetland') {
          base = [64, 106, 86];
        } else if (c.biome === 'beach_harbour') {
          base = [174, 162, 126];
        } else if (c.climateZone === 'semi_arid') {
          base = [154, 140, 98];
        } else {
          base = mixRgb([118, 134, 86], [82, 122, 74], c.soilFertility);
        }

        // Dynamic Forest Cover
        if (c.forestCover > 0.08) {
          const forestTint: [number, number, number] =
            c.climateZone === 'boreal_highland'
              ? [38, 76, 62]
              : c.climateZone === 'subtropical_coast'
              ? [36, 98, 66]
              : [42, 92, 58];
          base = mixRgb(base, forestTint, clamp(c.forestCover * 0.92, 0, 0.92));
        }

        // Dynamic Cultivated Farmland mosaic
        if (c.farmland > 0.06) {
          const checker = ((c.x * 3 + c.y * 5) & 3) * 0.06;
          const farmColor: [number, number, number] = mixRgb([152, 148, 74], [196, 174, 84], c.soilFertility + checker);
          base = mixRgb(base, farmColor, clamp(c.farmland * 0.88, 0, 0.88));
        }

        // Dynamic Urbanization
        if (c.urbanization > 0.05) {
          base = mixRgb(base, urbanRgb, clamp(c.urbanization * 0.92, 0.15, 0.94));
        }

        // Visible environmental pollution / smog haze
        if (c.airPollution > 18) {
          base = mixRgb(base, [132, 118, 100], clamp((c.airPollution - 18) / 110, 0, 0.55));
        }
        return base;
      }

      case 'population': {
        const bg: [number, number, number] = isDark ? [26, 36, 48] : [215, 224, 232];
        if (c.urbanization > 0.03) {
          const t = clamp(c.urbanization, 0, 1);
          if (t < 0.45) return mixRgb([44, 108, 128], [232, 185, 79], t / 0.45);
          return mixRgb([232, 185, 79], [235, 86, 62], (t - 0.45) / 0.55);
        }
        if (c.farmland > 0.08) return mixRgb(bg, [58, 126, 134], c.farmland * 0.7);
        return bg;
      }

      case 'economy': {
        const bg: [number, number, number] = isDark ? [26, 34, 46] : [218, 224, 232];
        const suit = mixRgb(bg, [56, 136, 164], c.industrialSuitability);
        return c.urbanization > 0.05 ? mixRgb(suit, [232, 165, 62], clamp(c.urbanization * 1.1, 0, 1)) : suit;
      }

      case 'agriculture': {
        const soil = mixRgb([104, 84, 68], [62, 148, 84], c.soilFertility);
        return c.farmland > 0.05 ? mixRgb(soil, [218, 188, 72], clamp(c.farmland * 0.9, 0, 0.9)) : soil;
      }

      case 'minerals': {
        const bg: [number, number, number] = isDark ? [34, 40, 48] : [206, 210, 216];
        const m = c.minerals;
        if (m.uranium > 5) return [116, 232, 152];
        if (m.copper > 20) return [218, 140, 62];
        if (m.iron > 40) return [184, 82, 58];
        if (m.silicon > 25) return [84, 182, 198];
        if (m.aluminium > 20) return [168, 182, 198];
        if (m.fuels > 120) return [64, 68, 78];
        if (m.limestone > 45) return [176, 174, 156];
        return bg;
      }

      case 'pollution': {
        const p = clamp(Math.max(c.airPollution, c.waterPollution * 0.9) / 85, 0, 1);
        if (p < 0.35) return mixRgb([44, 114, 82], [186, 162, 62], p / 0.35);
        if (p < 0.7) return mixRgb([186, 162, 62], [218, 108, 42], (p - 0.35) / 0.35);
        return mixRgb([218, 108, 42], [186, 42, 42], (p - 0.7) / 0.3);
      }

      case 'energy': {
        const bg: [number, number, number] = isDark ? [24, 34, 46] : [214, 222, 230];
        if (c.isRiver && c.riverFlow > 6 && c.slope > 0.04) return [64, 178, 196];
        if (c.minerals.fuels > 140) return [132, 86, 64];
        if (c.urbanization > 0.06) return mixRgb(bg, [240, 192, 68], c.urbanization);
        return bg;
      }

      case 'elevation': {
        const e = clamp(c.elevation / 2200, 0, 1);
        if (e < 0.12) return mixRgb([68, 124, 88], [136, 154, 96], e / 0.12);
        if (e < 0.35) return mixRgb([136, 154, 96], [176, 156, 102], (e - 0.12) / 0.23);
        if (e < 0.65) return mixRgb([176, 156, 102], [142, 106, 84], (e - 0.35) / 0.30);
        return mixRgb([142, 106, 84], [234, 240, 244], (e - 0.65) / 0.35);
      }

      case 'climate_flood': {
        let base: [number, number, number];
        switch (c.climateZone) {
          case 'semi_arid': base = [204, 146, 78]; break;
          case 'subtropical_coast': base = [52, 134, 118]; break;
          case 'boreal_highland': base = [88, 118, 142]; break;
          case 'alpine': base = [184, 196, 208]; break;
          default: base = [78, 140, 92];
        }
        if (c.floodRisk > 0.32) {
          return mixRgb(base, [224, 62, 62], clamp((c.floodRisk - 0.25) * 1.25, 0, 0.92));
        }
        return base;
      }
    }
  }

  public render(
    ctx: CanvasRenderingContext2D,
    canvasW: number,
    canvasH: number,
    state: SimulationState,
    camera: CameraState,
    overlay: MapOverlayMode,
    isDark: boolean,
    selectedSettlementId: string | null,
    selectedCellIndex: number | null,
    hoveredCellIndex: number | null,
    animTimeMs: number
  ): void {
    this.ensureRaster(state, overlay, isDark);

    // Background deep sea (matches raster outer ocean RGB seamlessly)
    ctx.fillStyle = isDark ? '#09131d' : '#2d5c82';
    ctx.fillRect(0, 0, canvasW, canvasH);

    const { world } = state;
    const z = camera.zoom;

    ctx.save();
    ctx.translate(camera.offsetX, camera.offsetY);
    ctx.scale(z, z);

    // Draw rasterized terrain with gentle smoothing
    ctx.imageSmoothingEnabled = z < 14;
    ctx.drawImage(this.offscreen, 0, 0);

    // Draw smooth hydrological rivers
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const path of world.riverPaths) {
      if (path.length < 2) continue;
      ctx.beginPath();
      for (let i = 0; i < path.length; i++) {
        const cell = world.cells[path[i]];
        const px = cell.x + 0.5;
        const py = cell.y + 0.5;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      const mouthCell = world.cells[path[path.length - 2]];
      const width = clamp(0.14 + Math.log1p(mouthCell.riverFlow) * 0.08, 0.15, 0.55);
      const polluted = mouthCell.waterPollution > 35;
      ctx.strokeStyle = polluted
        ? 'rgba(138, 146, 108, 0.78)'
        : isDark
        ? 'rgba(72, 168, 212, 0.78)'
        : 'rgba(54, 140, 196, 0.85)';
      ctx.lineWidth = width;
      ctx.stroke();
    }

    // Draw dynamic transport network edges + subtle animated trade pulses
    const pulsePhase = (animTimeMs % 4500) / 4500;
    for (const edge of state.transportEdges) {
      if (edge.path.length < 2) continue;
      ctx.beginPath();
      for (let i = 0; i < edge.path.length; i++) {
        const cell = world.cells[edge.path[i]];
        const px = cell.x + 0.5;
        const py = cell.y + 0.5;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }

      if (edge.type === 'sea_lane') {
        ctx.setLineDash([0.6, 0.65]);
        ctx.strokeStyle = isDark ? 'rgba(130, 205, 232, 0.45)' : 'rgba(230, 245, 255, 0.65)';
        ctx.lineWidth = 0.24;
      } else if (edge.type === 'electric_rail') {
        ctx.setLineDash([]);
        ctx.strokeStyle = isDark ? 'rgba(92, 225, 230, 0.82)' : 'rgba(18, 128, 152, 0.88)';
        ctx.lineWidth = 0.34;
      } else if (edge.type === 'paved_highway') {
        ctx.setLineDash([]);
        ctx.strokeStyle = isDark ? 'rgba(228, 202, 154, 0.72)' : 'rgba(74, 72, 68, 0.74)';
        ctx.lineWidth = 0.28;
      } else {
        ctx.setLineDash([0.45, 0.35]);
        ctx.strokeStyle = isDark ? 'rgba(196, 162, 114, 0.65)' : 'rgba(118, 92, 64, 0.7)';
        ctx.lineWidth = 0.22;
      }
      ctx.stroke();
      ctx.setLineDash([]);

      // Subtle trade packet moving along active routes
      if (edge.tradeVolume > 12 && edge.path.length > 3) {
        const idxPos = Math.floor(((pulsePhase + (edge.lengthKm % 1)) % 1) * (edge.path.length - 1));
        const pCell = world.cells[edge.path[idxPos]];
        ctx.fillStyle = edge.type === 'electric_rail' ? '#7ef9ff' : '#f7d070';
        ctx.beginPath();
        ctx.arc(pCell.x + 0.5, pCell.y + 0.5, clamp(0.28, 1.5 / z, 0.42), 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Draw geographic facilities (mines, power plants, fabs, ports)
    if (z >= 4.5) {
      for (const c of world.cells) {
        if (!c.facility) continue;
        this.drawFacilityMarker(ctx, c, z, isDark);
      }
    }

    // Draw natural harbour subtle ring indicators when zoomed in
    if (z >= 9) {
      ctx.strokeStyle = isDark ? 'rgba(120, 200, 224, 0.35)' : 'rgba(25, 88, 122, 0.35)';
      ctx.lineWidth = 0.12;
      for (const c of world.cells) {
        if (c.isHarbour && !c.facility) {
          ctx.beginPath();
          ctx.arc(c.x + 0.5, c.y + 0.5, 0.38, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
    }

    // Highlight hovered or selected cell
    if (hoveredCellIndex !== null && world.cells[hoveredCellIndex]) {
      const hc = world.cells[hoveredCellIndex];
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.lineWidth = Math.max(0.12, 1.2 / z);
      ctx.strokeRect(hc.x, hc.y, 1, 1);
    }
    if (selectedCellIndex !== null && world.cells[selectedCellIndex]) {
      const sc = world.cells[selectedCellIndex];
      ctx.strokeStyle = '#f5b742';
      ctx.lineWidth = Math.max(0.18, 2.0 / z);
      ctx.strokeRect(sc.x - 0.1, sc.y - 0.1, 1.2, 1.2);
    }

    ctx.restore();

    // Draw crisp screen-space settlement nodes & cartographic labels (always razor-sharp at any zoom)
    for (const s of state.settlements) {
      const sx = camera.offsetX + (s.x + 0.5) * z;
      const sy = camera.offsetY + (s.y + 0.5) * z;
      if (sx < -80 || sx > canvasW + 80 || sy < -60 || sy > canvasH + 60) continue;
      this.drawSettlementOverlay(ctx, s, sx, sy, state.era, isDark, s.id === selectedSettlementId, z);
    }

    // Draw crisp cartographic scale bar (bottom-left)
    this.drawScaleBar(ctx, canvasH, z, world.cellSizeKm, isDark);
  }

  private drawFacilityMarker(ctx: CanvasRenderingContext2D, c: WorldCell, z: number, isDark: boolean): void {
    const f = c.facility as FacilityType;
    const cx = c.x + 0.5;
    const cy = c.y + 0.5;
    const r = clamp(0.42, 3.0 / z, 0.62);

    const styleMap: Record<FacilityType, { fill: string; code: string }> = {
      solar_array: { fill: '#e8b931', code: 'S' },
      wind_farm: { fill: '#57c4b6', code: 'W' },
      hydro_dam: { fill: '#38a3d1', code: 'H' },
      thermal_plant: { fill: '#d46a42', code: 'T' },
      nuclear_plant: { fill: '#38bdf8', code: 'N' },
      fusion_plant: { fill: '#a5f3fc', code: 'F' },
      mine_iron: { fill: '#b85a44', code: 'Fe' },
      mine_copper: { fill: '#d68940', code: 'Cu' },
      mine_aluminium: { fill: '#9aa8b8', code: 'Al' },
      mine_silicon: { fill: '#5bb5c4', code: 'Si' },
      quarry_limestone: { fill: '#b8b498', code: 'Ca' },
      fuel_extractor: { fill: '#474c54', code: 'Fu' },
      water_plant: { fill: '#4ea8de', code: 'Aq' },
      factory_heavy: { fill: '#c4844a', code: 'In' },
      semiconductor_fab: { fill: '#4cc9f0', code: 'Fb' },
      ai_datacenter: { fill: '#56e39f', code: 'AI' },
      port: { fill: '#6da8d6', code: 'P' },
      research_campus: { fill: '#f2c14e', code: 'R' },
    };

    const st = styleMap[f];
    ctx.fillStyle = st.fill;
    ctx.strokeStyle = isDark ? 'rgba(9,18,28,0.88)' : 'rgba(255,255,255,0.9)';
    ctx.lineWidth = Math.max(0.08, 1.0 / z);
    ctx.beginPath();
    ctx.roundRect(cx - r, cy - r, r * 2, r * 2, r * 0.35);
    ctx.fill();
    ctx.stroke();

    if (z >= 10) {
      ctx.fillStyle = '#091119';
      ctx.font = `700 ${Math.max(0.45, 7 / z)}px "IBM Plex Mono", monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(st.code, cx, cy + 0.03);
    }
  }

  private drawSettlementOverlay(
    ctx: CanvasRenderingContext2D,
    s: Settlement,
    sx: number,
    sy: number,
    era: DevelopmentEra,
    isDark: boolean,
    isSelected: boolean,
    zoom: number
  ): void {
    const isAbandoned = s.tier === 'abandoned';
    const baseRadius =
      s.tier === 'arcology'
        ? 10.5
        : s.tier === 'metropolis'
        ? 9
        : s.tier === 'city'
        ? 7.2
        : s.tier === 'town'
        ? 5.5
        : s.tier === 'village'
        ? 4.2
        : 3.4;

    // Outer subtle growth halo
    if (!isAbandoned) {
      ctx.beginPath();
      ctx.arc(sx, sy, baseRadius + 4.5, 0, Math.PI * 2);
      ctx.fillStyle = isSelected
        ? 'rgba(245, 183, 66, 0.28)'
        : era === 'post_scarcity'
        ? 'rgba(86, 227, 159, 0.16)'
        : 'rgba(232, 188, 102, 0.14)';
      ctx.fill();
    }

    // Selection reticle
    if (isSelected) {
      ctx.strokeStyle = '#f5b742';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(sx, sy, baseRadius + 7, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Core marker
    ctx.beginPath();
    ctx.arc(sx, sy, baseRadius, 0, Math.PI * 2);
    ctx.fillStyle = isAbandoned
      ? '#6b655c'
      : s.isCapital
      ? '#f5b742'
      : era === 'post_scarcity' || era === 'autonomous'
      ? '#4fd1c5'
      : '#ece3d0';
    ctx.fill();
    ctx.lineWidth = s.isCapital ? 2 : 1.5;
    ctx.strokeStyle = isDark ? '#0b141e' : '#1b2733';
    ctx.stroke();

    // Inner dot for cities/metropolises
    if (!isAbandoned && (s.tier === 'city' || s.tier === 'metropolis' || s.tier === 'arcology')) {
      ctx.beginPath();
      ctx.arc(sx, sy, baseRadius * 0.42, 0, Math.PI * 2);
      ctx.fillStyle = '#0b141e';
      ctx.fill();
    }

    // Crisp map typography
    if (zoom >= 4.2 || s.isCapital || s.population > 25000 || isSelected) {
      const popLabel =
        isAbandoned
          ? 'Ruins'
          : s.population >= 1_000_000
          ? `${(s.population / 1_000_000).toFixed(2)}M`
          : s.population >= 1000
          ? `${(s.population / 1000).toFixed(0)}k`
          : `${Math.round(s.population)}`;

      const labelY = sy - baseRadius - 8;
      ctx.font = `${s.isCapital || s.tier === 'metropolis' || s.tier === 'arcology' ? '600 12px' : '500 11px'} "IBM Plex Sans", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';

      // Cartographic text halo (no heavy boxed clutter)
      ctx.lineWidth = 3.2;
      ctx.strokeStyle = isDark ? 'rgba(8, 15, 24, 0.88)' : 'rgba(248, 250, 252, 0.92)';
      ctx.strokeText(s.name, sx, labelY);
      ctx.fillStyle = isAbandoned
        ? isDark
          ? '#9aa3ad'
          : '#5a636e'
        : isDark
        ? '#f2f5f8'
        : '#111c27';
      ctx.fillText(s.name, sx, labelY);

      if (zoom >= 6.5 || s.isCapital || isSelected) {
        ctx.font = '500 10px "IBM Plex Mono", monospace';
        ctx.strokeText(popLabel, sx, labelY + 11 + baseRadius * 2 + 2);
        ctx.fillStyle = isDark ? '#cbd5e1' : '#334155';
        ctx.fillText(popLabel, sx, labelY + 11 + baseRadius * 2 + 2);
      }
    }
  }

  private drawScaleBar(
    ctx: CanvasRenderingContext2D,
    canvasH: number,
    zoom: number,
    cellSizeKm: number,
    isDark: boolean
  ): void {
    const pxPerKm = zoom / cellSizeKm;
    const kmChoices = [5, 10, 20, 25, 50];
    let chosenKm = 20;
    for (const km of kmChoices) {
      const px = km * pxPerKm;
      if (px >= 55 && px <= 130) {
        chosenKm = km;
        break;
      }
    }
    const barW = chosenKm * pxPerKm;
    const x = 18;
    const y = canvasH - 22;

    ctx.fillStyle = isDark ? 'rgba(11, 19, 29, 0.72)' : 'rgba(248, 250, 252, 0.82)';
    ctx.beginPath();
    ctx.roundRect(x - 8, y - 20, barW + 16, 28, 4);
    ctx.fill();

    ctx.strokeStyle = isDark ? '#d0dbe6' : '#1e293b';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x, y - 4);
    ctx.lineTo(x, y);
    ctx.lineTo(x + barW, y);
    ctx.lineTo(x + barW, y - 4);
    ctx.stroke();

    ctx.fillStyle = isDark ? '#d0dbe6' : '#1e293b';
    ctx.font = '500 10px "IBM Plex Mono", monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    ctx.fillText(`${chosenKm} km`, x, y - 5);
  }
}
