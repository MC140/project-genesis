import { Noise2D, SeededRNG } from './prng';
import type { BiomeType, ClimateZone, WorldCell, WorldGrid } from './types';

export const GRID_WIDTH = 128;
export const GRID_HEIGHT = 96;
export const CELL_SIZE_KM = 1.25; // Each cell = 1.5625 km^2; ~6400 land cells = 10,000 km^2
export const TARGET_LAND_AREA_KM2 = 10000;

const NEIGHBORS_8 = [
  [-1, -1], [0, -1], [1, -1],
  [-1, 0],           [1, 0],
  [-1, 1],  [0, 1],  [1, 1],
] as const;

const NEIGHBORS_4 = [
  [0, -1], [-1, 0], [1, 0], [0, 1],
] as const;

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

/**
 * Generates a geographically coherent ~10,000 km^2 Earth-like island with:
 * - Tectonic mountain spine, valleys, coastal plains, bays & natural harbours
 * - Orographic precipitation & multi-zone climate
 * - D8 watershed hydrology (rivers, lakes, floodplains)
 * - Geologically plausible mineral deposits
 * - Fertile soils, forests, grasslands, and ecosystems
 */
export function generateWorld(seed: number, resourceRichnessMultiplier = 1.0): WorldGrid {
  const rng = new SeededRNG(seed ^ 0x51a7f3);
  const elevNoise = new Noise2D(seed + 11);
  const ridgeNoise = new Noise2D(seed + 37);
  const moistureNoise = new Noise2D(seed + 73);
  const mineralNoise1 = new Noise2D(seed + 131);
  const mineralNoise2 = new Noise2D(seed + 257);
  const detailNoise = new Noise2D(seed + 409);

  const width = GRID_WIDTH;
  const height = GRID_HEIGHT;
  const total = width * height;
  const cellAreaKm2 = CELL_SIZE_KM * CELL_SIZE_KM;
  const targetLandCells = Math.round(TARGET_LAND_AREA_KM2 / cellAreaKm2); // 6400 cells

  // Domain-warped island shape with realistic bays and peninsulas
  const offsetX = rng.range(-40, 40);
  const offsetY = rng.range(-40, 40);
  const spineAngle = rng.range(-0.45, 0.45);
  const cosA = Math.cos(spineAngle);
  const sinA = Math.sin(spineAngle);

  const rawHeight = new Float32Array(total);
  const ridgeField = new Float32Array(total);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      // Normalized coordinates [-1, 1]
      const nx = (x / (width - 1)) * 2 - 1;
      const ny = (y / (height - 1)) * 2 - 1;

      // Subtle domain warp for natural coastline fjords/bays
      const wx = nx + 0.16 * elevNoise.fbm(nx * 2.1 + offsetX, ny * 2.1 + offsetY, 3);
      const wy = ny + 0.16 * elevNoise.fbm(nx * 2.1 + offsetX + 19.3, ny * 2.1 + offsetY - 7.1, 3);

      // Elliptical radial falloff keeping open ocean border around edges
      const rx = wx * 1.04;
      const ry = wy * 1.12;
      const dist = Math.sqrt(rx * rx + ry * ry);
      const edgeMask = clamp(1.0 - Math.pow(dist / 0.96, 2.35), -0.6, 1.0);

      // Rotate coordinates to form an asymmetric tectonic spine
      const tx = nx * cosA - ny * sinA;
      const ty = nx * sinA + ny * cosA;
      const spineMask = Math.exp(-Math.pow((ty + 0.12 * Math.sin(tx * 3.1)) / 0.38, 2));

      const continent = elevNoise.fbm(nx * 2.6 + offsetX, ny * 2.6 + offsetY, 5, 2.05, 0.52);
      const ridges = ridgeNoise.ridged(nx * 3.2 + offsetX * 0.5, ny * 3.2 + offsetY * 0.5, 4);
      ridgeField[idx] = ridges * spineMask;

      rawHeight[idx] = edgeMask * 0.65 + continent * 0.42 + ridges * spineMask * 0.34;
    }
  }

  // Binary search sea-level threshold so total land area is ~10,000 km^2
  let lo = -0.5;
  let hi = 1.2;
  for (let iter = 0; iter < 24; iter++) {
    const mid = (lo + hi) * 0.5;
    let count = 0;
    for (let i = 0; i < total; i++) {
      if (rawHeight[i] > mid) count++;
    }
    if (count > targetLandCells) lo = mid;
    else hi = mid;
  }
  const seaLevel = (lo + hi) * 0.5;

  // Keep only main contiguous island + major nearby islets (remove single-pixel noise in outer sea)
  const isLandArr = new Uint8Array(total);
  for (let y = 2; y < height - 2; y++) {
    for (let x = 2; x < width - 2; x++) {
      const idx = y * width + x;
      if (rawHeight[idx] > seaLevel) isLandArr[idx] = 1;
    }
  }

  // Smooth tiny isolated 1-cell specks and fill tiny 1-cell holes
  const smoothedLand = new Uint8Array(isLandArr);
  for (let y = 2; y < height - 2; y++) {
    for (let x = 2; x < width - 2; x++) {
      const idx = y * width + x;
      let landNeighbors = 0;
      for (const [dx, dy] of NEIGHBORS_8) {
        landNeighbors += isLandArr[(y + dy) * width + (x + dx)];
      }
      if (isLandArr[idx] === 1 && landNeighbors <= 1) smoothedLand[idx] = 0;
      if (isLandArr[idx] === 0 && landNeighbors >= 7) smoothedLand[idx] = 1;
    }
  }

  // Elevation in meters: ocean [-400, 0), land [2, 2450]
  const elevation = new Float32Array(total);
  let maxLandRaw = 0.001;
  for (let i = 0; i < total; i++) {
    if (smoothedLand[i]) {
      const d = rawHeight[i] - seaLevel;
      if (d > maxLandRaw) maxLandRaw = d;
    }
  }

  let landCellCount = 0;
  for (let i = 0; i < total; i++) {
    if (smoothedLand[i]) {
      landCellCount++;
      const norm = clamp((rawHeight[i] - seaLevel) / maxLandRaw, 0, 1);
      // Realistic hypsometric curve: broad coastal plains/valleys + sharper alpine peaks
      elevation[i] = 4 + Math.pow(norm, 1.75) * 2350 + ridgeField[i] * norm * 250;
    } else {
      const depth = clamp((seaLevel - rawHeight[i]) / 0.65, 0.02, 1);
      elevation[i] = -Math.pow(depth, 1.3) * 450;
    }
  }

  // Compute slope (0..1)
  const slope = new Float32Array(total);
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const idx = y * width + x;
      const dzdx = (elevation[idx + 1] - elevation[idx - 1]) / (2 * CELL_SIZE_KM * 1000);
      const dzdy = (elevation[idx + width] - elevation[idx - width]) / (2 * CELL_SIZE_KM * 1000);
      slope[idx] = clamp(Math.sqrt(dzdx * dzdx + dzdy * dzdy) * 3.8, 0, 1);
    }
  }

  // Climate: prevailing westerlies from west (x=0 -> width) create windward rainfall & eastern rain shadow
  const temperature = new Float32Array(total);
  const precipitation = new Float32Array(total);
  const baseLatTemp = rng.range(14.5, 18.5); // temperate-to-subtropical Earth-like latitude

  for (let y = 0; y < height; y++) {
    let airMoisture = 1.05; // westerly moist marine air mass
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      const latFactor = (y / (height - 1) - 0.5) * 6.5; // south warmer, north cooler
      const elevM = Math.max(0, elevation[idx]);
      // Atmospheric lapse rate ~6.5 °C per 1000m
      const tempC = baseLatTemp + latFactor - (elevM / 1000) * 6.5 + detailNoise.sample(x * 0.06, y * 0.06) * 0.8;
      temperature[idx] = tempC;

      if (!smoothedLand[idx]) {
        // Recharges moisture over ocean
        airMoisture = Math.min(1.25, airMoisture + 0.055);
        precipitation[idx] = 1100;
      } else {
        const prevElev = x > 0 ? Math.max(0, elevation[idx - 1]) : 0;
        const uplift = Math.max(0, (elevM - prevElev) / 250);
        const orographicBoost = 1 + uplift * 0.85;
        const localVar = 0.82 + 0.36 * (0.5 + 0.5 * moistureNoise.fbm(x * 0.045, y * 0.045, 3));
        const rain = clamp(950 * airMoisture * orographicBoost * localVar, 280, 2650);
        precipitation[idx] = rain;
        // Rainout depletes air mass downwind -> rain shadow
        airMoisture = Math.max(0.38, airMoisture - (rain / 26000) - uplift * 0.06);
      }
    }
  }

  // D8 Hydrology: Exact Priority-Flood depression filling (Barnes 2014) -> continuous drainage to ocean
  const hydroElev = new Float32Array(elevation);
  const isLake = new Uint8Array(total);
  const visitedPF = new Uint8Array(total);

  // Min-heap prioritized by elevation
  const pfIdx: number[] = [];
  const pfVal: number[] = [];
  const pfPush = (idx: number, val: number) => {
    pfIdx.push(idx);
    pfVal.push(val);
    let i = pfIdx.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (pfVal[p] <= pfVal[i]) break;
      [pfIdx[p], pfIdx[i]] = [pfIdx[i], pfIdx[p]];
      [pfVal[p], pfVal[i]] = [pfVal[i], pfVal[p]];
      i = p;
    }
  };
  const pfPop = (): [number, number] => {
    const idx = pfIdx[0];
    const val = pfVal[0];
    const lastI = pfIdx.pop()!;
    const lastV = pfVal.pop()!;
    if (pfIdx.length > 0) {
      pfIdx[0] = lastI;
      pfVal[0] = lastV;
      let i = 0;
      const n = pfIdx.length;
      while (true) {
        let s = i;
        const l = 2 * i + 1;
        const r = 2 * i + 2;
        if (l < n && pfVal[l] < pfVal[s]) s = l;
        if (r < n && pfVal[r] < pfVal[s]) s = r;
        if (s === i) break;
        [pfIdx[i], pfIdx[s]] = [pfIdx[s], pfIdx[i]];
        [pfVal[i], pfVal[s]] = [pfVal[s], pfVal[i]];
        i = s;
      }
    }
    return [idx, val];
  };

  // Seed all ocean cells bordering land (and map edges)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      if (!smoothedLand[idx]) {
        visitedPF[idx] = 1;
        pfPush(idx, elevation[idx]);
      }
    }
  }

  const drainTarget = new Int32Array(total).fill(-1);
  const landIndices: number[] = [];

  while (pfIdx.length > 0) {
    const [cur, curH] = pfPop();
    const cx = cur % width;
    const cy = Math.floor(cur / width);
    for (const [dx, dy] of NEIGHBORS_8) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue;
      const nIdx = ny * width + nx;
      if (visitedPF[nIdx]) continue;
      visitedPF[nIdx] = 1;
      if (smoothedLand[nIdx]) {
        landIndices.push(nIdx);
        drainTarget[nIdx] = cur; // guaranteed monotonic downhill path to sea
        const nextH = Math.max(elevation[nIdx], curH + 0.05);
        hydroElev[nIdx] = nextH;
        if (elevation[nIdx] > 30 && elevation[nIdx] < 1200 && nextH - elevation[nIdx] > 28) {
          isLake[nIdx] = 1;
        }
        pfPush(nIdx, nextH);
      }
    }
  }

  // Sort land cells highest -> lowest and accumulate runoff (m^3/s)
  landIndices.sort((a, b) => hydroElev[b] - hydroElev[a]);
  const riverFlow = new Float32Array(total);
  for (const idx of landIndices) {
    // Runoff contribution from precipitation on 1.5625 km^2 cell (~38% runoff coeff)
    const runoffM3s = (precipitation[idx] / 1000) * (cellAreaKm2 * 1e6) * 0.38 / (365 * 86400);
    riverFlow[idx] += runoffM3s;
    const target = drainTarget[idx];
    if (target >= 0 && smoothedLand[target]) {
      riverFlow[target] += riverFlow[idx];
    }
  }

  const isRiver = new Uint8Array(total);
  const riverThreshold = 0.48; // m^3/s (~25 cells / ~40 km^2 catchment -> real perennial river)
  for (let i = 0; i < total; i++) {
    if (smoothedLand[i] && riverFlow[i] >= riverThreshold) {
      isRiver[i] = 1;
    }
  }

  // Trace contiguous river paths for crisp vector rendering
  const riverPaths: number[][] = [];
  const visitedRiver = new Uint8Array(total);
  // Start from high-elevation river headwaters
  for (const idx of landIndices) {
    if (!isRiver[idx] || visitedRiver[idx]) continue;
    // Check if an upstream river cell already drains here
    let hasUpstream = false;
    const cx = idx % width;
    const cy = Math.floor(idx / width);
    for (const [dx, dy] of NEIGHBORS_8) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx >= 0 && nx < width && ny >= 0 && ny < height) {
        const nIdx = ny * width + nx;
        if (isRiver[nIdx] && drainTarget[nIdx] === idx) {
          hasUpstream = true;
          break;
        }
      }
    }
    if (hasUpstream) continue;

    const path: number[] = [];
    let cur = idx;
    let guard = 0;
    while (cur >= 0 && guard < 300) {
      path.push(cur);
      visitedRiver[cur] = 1;
      const next = drainTarget[cur];
      if (next < 0) break;
      if (!smoothedLand[next]) {
        path.push(next);
        break;
      }
      cur = next;
      guard++;
    }
    if (path.length >= 4) riverPaths.push(path);
  }

  // Coastlines & Natural Harbours
  const isCoast = new Uint8Array(total);
  const isHarbour = new Uint8Array(total);
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const idx = y * width + x;
      if (!smoothedLand[idx]) continue;
      let oceanAdj4 = 0;
      for (const [dx, dy] of NEIGHBORS_4) {
        if (!smoothedLand[(y + dy) * width + (x + dx)]) oceanAdj4++;
      }
      if (oceanAdj4 > 0) {
        isCoast[idx] = 1;
        // Natural harbour: sheltered bay (land surrounds water on nearby ring), gentle slope, low elevation
        let waterRadius2 = 0;
        let landRadius2 = 0;
        for (let dy = -2; dy <= 2; dy++) {
          for (let dx = -2; dx <= 2; dx++) {
            const nx = x + dx;
            const ny = y + dy;
            if (nx >= 0 && nx < width && ny >= 0 && ny < height) {
              if (smoothedLand[ny * width + nx]) landRadius2++;
              else waterRadius2++;
            }
          }
        }
        if (
          elevation[idx] < 65 &&
          slope[idx] < 0.22 &&
          waterRadius2 >= 6 &&
          waterRadius2 <= 13 &&
          landRadius2 >= 11 &&
          (isRiver[idx] || detailNoise.sample(x * 0.22, y * 0.22) > 0.18)
        ) {
          isHarbour[idx] = 1;
        }
      }
    }
  }

  // Ensure at least 4 well-spaced natural harbours around the island
  let harbourCount = 0;
  for (let i = 0; i < total; i++) if (isHarbour[i]) harbourCount++;
  if (harbourCount < 5) {
    const coastalCandidates: number[] = [];
    for (let i = 0; i < total; i++) {
      if (isCoast[i] && elevation[i] < 90 && slope[i] < 0.28) coastalCandidates.push(i);
    }
    coastalCandidates.sort((a, b) => (riverFlow[b] - slope[b] * 20) - (riverFlow[a] - slope[a] * 20));
    for (const c of coastalCandidates.slice(0, 8)) isHarbour[c] = 1;
  }

  // Distance to freshwater (river/lake) for soil fertility & habitability
  const distToFresh = new Float32Array(total).fill(99);
  const queue: number[] = [];
  for (let i = 0; i < total; i++) {
    if (isRiver[i] || isLake[i]) {
      distToFresh[i] = 0;
      queue.push(i);
    }
  }
  let head = 0;
  while (head < queue.length) {
    const cur = queue[head++];
    const d = distToFresh[cur];
    if (d >= 12) continue;
    const cx = cur % width;
    const cy = Math.floor(cur / width);
    for (const [dx, dy] of NEIGHBORS_4) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx >= 0 && nx < width && ny >= 0 && ny < height) {
        const nIdx = ny * width + nx;
        if (smoothedLand[nIdx] && distToFresh[nIdx] > d + 1) {
          distToFresh[nIdx] = d + 1;
          queue.push(nIdx);
        }
      }
    }
  }

  // Assemble WorldCells with geologically coherent minerals, soils, biomes, and flood risk
  const cells: WorldCell[] = new Array(total);
  const mMult = resourceRichnessMultiplier;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      const land = smoothedLand[idx] === 1;
      const elev = elevation[idx];
      const slp = slope[idx];
      const temp = temperature[idx];
      const rain = precipitation[idx];
      const flow = riverFlow[idx];
      const river = isRiver[idx] === 1;
      const lake = isLake[idx] === 1;
      const coast = isCoast[idx] === 1;
      const harbour = isHarbour[idx] === 1;

      if (!land) {
        const biome: BiomeType = elev > -95 ? 'coastal_water' : 'deep_ocean';
        cells[idx] = {
          index: idx,
          x,
          y,
          isLand: false,
          isCoast: false,
          isLake: false,
          isRiver: false,
          isHarbour: false,
          elevation: elev,
          slope: slp,
          temperature: temp,
          precipitation: rain,
          climateZone: 'ocean',
          biome,
          riverFlow: 0,
          drainTarget: -1,
          floodRisk: 0,
          soilFertility: 0,
          baseSoilFertility: 0,
          forestCover: 0,
          baseForestCover: 0,
          farmland: 0,
          urbanization: 0,
          biodiversity: 0.7,
          airPollution: 0,
          waterPollution: 0,
          industrialSuitability: 0,
          minerals: { iron: 0, copper: 0, aluminium: 0, silicon: 0, limestone: 0, fuels: 0, uranium: 0 },
          settlementId: null,
          facility: null,
          facilityHealth: 1,
        };
        continue;
      }

      // Climate zone classification
      let climateZone: ClimateZone = 'temperate_lowland';
      if (elev > 1350 || temp < 4) climateZone = 'alpine';
      else if (elev > 720 || temp < 9.5) climateZone = 'boreal_highland';
      else if (rain < 620) climateZone = 'semi_arid';
      else if (temp > 17.5 && rain > 950) climateZone = 'subtropical_coast';

      // Flood risk: high along major lowland rivers and flat coastal estuaries
      const riverFlood = river ? clamp(Math.log1p(flow) / 5.5, 0, 1) * clamp(1 - elev / 180, 0, 1) * clamp(1 - slp * 3, 0.1, 1) : 0;
      const coastalSurge = coast && elev < 22 ? clamp(1 - elev / 25, 0, 0.7) : 0;
      const floodRisk = clamp(Math.max(riverFlood, coastalSurge), 0, 1);

      // Soil fertility: alluvial valleys + moderate temperature + adequate rainfall + gentle slope
      const alluvialBoost = clamp(1 - distToFresh[idx] / 7, 0, 1) * 0.35;
      const rainScore = clamp(1 - Math.abs(rain - 1050) / 1100, 0.15, 1);
      const tempScore = clamp(1 - Math.abs(temp - 15) / 15, 0.05, 1);
      const elevPenalty = clamp(1 - elev / 1150, 0, 1);
      const slopePenalty = clamp(1 - slp * 2.1, 0.05, 1);
      const soilFertility = lake
        ? 0
        : clamp((0.22 + alluvialBoost + 0.42 * rainScore * tempScore) * elevPenalty * slopePenalty, 0.03, 0.98);

      // Natural forest cover
      let forestCover = 0;
      if (!lake && elev < 1550 && rain > 520) {
        const fNoise = 0.5 + 0.5 * moistureNoise.fbm(x * 0.09 + 5, y * 0.09 - 3, 3);
        const rawForest = clamp(((rain - 450) / 1150) * clamp(1 - elev / 1650, 0, 1) * (0.65 + 0.55 * fNoise), 0, 1);
        forestCover = rawForest > 0.26 ? clamp(rawForest, 0, 0.96) : rawForest * 0.3;
      }

      // Biome classification
      let biome: BiomeType = 'grassland';
      if (lake) biome = 'lake';
      else if (elev > 1550) biome = 'alpine_peak';
      else if (elev > 1050) biome = 'highland_rock';
      else if (floodRisk > 0.55 && elev < 45) biome = 'wetland';
      else if (harbour || (coast && elev < 18 && forestCover < 0.3)) biome = 'beach_harbour';
      else if (forestCover > 0.52) {
        if (climateZone === 'boreal_highland') biome = 'boreal_forest';
        else if (climateZone === 'subtropical_coast') biome = 'subtropical_forest';
        else biome = 'temperate_forest';
      } else if (climateZone === 'semi_arid') biome = 'shrubland';
      else if (soilFertility > 0.62) biome = 'fertile_plains';
      else biome = 'grassland';

      // Geologically coherent mineral deposits (in thousand tonnes, or TJ for fuels, tonnes for uranium)
      const m1 = 0.5 + 0.5 * mineralNoise1.fbm(x * 0.085, y * 0.085, 3);
      const m2 = 0.5 + 0.5 * mineralNoise2.fbm(x * 0.095 + 14, y * 0.095 - 11, 3);
      const m3 = 0.5 + 0.5 * detailNoise.fbm(x * 0.11 - 22, y * 0.11 + 8, 3);

      const highlandFactor = clamp((elev - 220) / 900, 0, 1);
      const lowlandSediment = clamp(1 - elev / 520, 0, 1);
      const humidWeathering = clamp((rain - 580) / 950, 0, 1);

      const iron = m1 > 0.56 && elev > 120 ? Math.round(Math.pow(m1 - 0.53, 1.7) * (520 + highlandFactor * 1100) * mMult) : 0;
      const copper = m2 > 0.60 && elev > 200 ? Math.round(Math.pow(m2 - 0.57, 1.8) * (220 + highlandFactor * 480) * mMult) : 0;
      const aluminium = m3 > 0.54 && humidWeathering > 0.15 && elev < 950 ? Math.round(Math.pow(m3 - 0.51, 1.65) * 460 * (0.4 + humidWeathering) * mMult) : 0;
      const silicon = (m1 < 0.44 || distToFresh[idx] <= 2 || coast) && elev < 360 && m3 > 0.46
        ? Math.round((m3 - 0.43) * 420 * mMult)
        : 0;
      const limestone = lowlandSediment > 0.3 && m2 < 0.49 ? Math.round((0.52 - m2) * 920 * lowlandSediment * mMult) : 0;
      // Fossil fuel basins in TJ (~29 TJ/kt coal-eq): realistic modest finite island reserve (~300k-500k TJ)
      const fuels = lowlandSediment > 0.35 && m1 > 0.52 && m2 > 0.44 && elev < 450
        ? Math.round(Math.pow(m1 - 0.48, 1.6) * 28000 * lowlandSediment * mMult)
        : 0;
      const uranium = elev > 580 && m2 > 0.70 && m3 > 0.60 ? Math.round((m2 - 0.68) * 240 * mMult) : 0;

      const industrialSuitability = lake
        ? 0
        : clamp(
            (1 - slp * 2.4) * 0.42 +
              clamp(1 - distToFresh[idx] / 6, 0, 1) * 0.26 +
              (coast ? 0.18 : 0) +
              (harbour ? 0.14 : 0) +
              (iron + copper + fuels > 0 ? 0.12 : 0) -
              floodRisk * 0.22,
            0,
            1
          );

      const biodiversity = lake
        ? 0.85
        : clamp(0.35 + forestCover * 0.45 + (floodRisk > 0.4 ? 0.15 : 0) + (soilFertility * 0.15), 0.15, 0.98);

      cells[idx] = {
        index: idx,
        x,
        y,
        isLand: true,
        isCoast: coast,
        isLake: lake,
        isRiver: river,
        isHarbour: harbour,
        elevation: elev,
        slope: slp,
        temperature: temp,
        precipitation: rain,
        climateZone,
        biome,
        riverFlow: flow,
        drainTarget: drainTarget[idx],
        floodRisk,
        soilFertility,
        baseSoilFertility: soilFertility,
        forestCover,
        baseForestCover: forestCover,
        farmland: 0,
        urbanization: 0,
        biodiversity,
        airPollution: 0,
        waterPollution: 0,
        industrialSuitability,
        minerals: { iron, copper, aluminium, silicon, limestone, fuels, uranium },
        settlementId: null,
        facility: null,
        facilityHealth: 1,
      };
    }
  }

  // Choose optimal 2050 Landing Site organically: natural harbour + freshwater + fertile hinterland + mild climate
  let bestLandingIdx = -1;
  let bestLandingScore = -Infinity;

  for (let i = 0; i < total; i++) {
    const c = cells[i];
    if (!c.isLand || c.isLake || c.elevation > 120 || c.slope > 0.25) continue;

    // Evaluate surrounding 4-cell radius fertile & mineral hinterland
    let nearbyFertility = 0;
    let nearbyFreshwater = 0;
    let nearbyCount = 0;
    for (let dy = -4; dy <= 4; dy++) {
      for (let dx = -4; dx <= 4; dx++) {
        const nx = c.x + dx;
        const ny = c.y + dy;
        if (nx >= 0 && nx < width && ny >= 0 && ny < height) {
          const nc = cells[ny * width + nx];
          if (nc.isLand && !nc.isLake) {
            nearbyFertility += nc.soilFertility;
            nearbyCount++;
          }
          if (nc.isRiver || nc.isLake) nearbyFreshwater += 1;
        }
      }
    }
    const avgFert = nearbyCount > 0 ? nearbyFertility / nearbyCount : 0;
    const score =
      (c.isHarbour ? 3.0 : c.isCoast ? 1.2 : 0) +
      Math.min(2.4, nearbyFreshwater * 0.35) +
      avgFert * 3.2 +
      c.industrialSuitability * 1.8 -
      c.floodRisk * 1.4 -
      Math.abs(c.temperature - 15.5) * 0.12;

    if (score > bestLandingScore) {
      bestLandingScore = score;
      bestLandingIdx = i;
    }
  }

  if (bestLandingIdx < 0) {
    bestLandingIdx = cells.findIndex((c) => c.isLand && !c.isLake);
  }

  const landCellIndices: number[] = [];
  const mineralCellIndices = {
    iron: [] as number[],
    copper: [] as number[],
    aluminium: [] as number[],
    silicon: [] as number[],
    limestone: [] as number[],
    fuels: [] as number[],
    uranium: [] as number[],
  };
  for (let i = 0; i < cells.length; i++) {
    const c = cells[i];
    if (!c.isLand) continue;
    landCellIndices.push(i);
    if (c.minerals.iron > 0) mineralCellIndices.iron.push(i);
    if (c.minerals.copper > 0) mineralCellIndices.copper.push(i);
    if (c.minerals.aluminium > 0) mineralCellIndices.aluminium.push(i);
    if (c.minerals.silicon > 0) mineralCellIndices.silicon.push(i);
    if (c.minerals.limestone > 0) mineralCellIndices.limestone.push(i);
    if (c.minerals.fuels > 0) mineralCellIndices.fuels.push(i);
    if (c.minerals.uranium > 0) mineralCellIndices.uranium.push(i);
  }

  return {
    width,
    height,
    cellSizeKm: CELL_SIZE_KM,
    landCellCount,
    landAreaKm2: Math.round(landCellCount * cellAreaKm2),
    cells,
    landCellIndices,
    mineralCellIndices,
    riverPaths,
    landingCellIndex: bestLandingIdx,
  };
}
