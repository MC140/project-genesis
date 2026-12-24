import type { SeededRNG } from './prng';
import type {
  FacilityType,
  Settlement,
  SettlementTier,
  SimulationState,
  TransportEdge,
  WorldCell,
  WorldGrid,
} from './types';
import { isTechUnlocked } from './techTree';

const SETTLEMENT_PREFIXES = [
  'New', 'Port', 'Fort', 'San', 'Vela', 'Aurelia', 'Sol', 'Nova', 'Cala', 'Alder',
  'Kestrel', 'Meridian', 'Valen', 'Oakhaven', 'Boreal', 'Veridian', 'Helios', 'Tierra',
  'Cinder', 'Aethel', 'Lumina', 'Maris', 'Stratos', 'Cascade', 'Ironwood', 'Silica',
  'Sable', 'Orchard', 'Drift', 'Beacon', 'Haven', 'Caldera', 'Sunniva', 'Riven',
];

const SETTLEMENT_SUFFIXES = [
  'Landing', 'Bay', 'Crossing', 'Valley', 'Reach', 'Harbour', 'Point', 'Ridge', 'Springs',
  'Basin', 'Gate', 'Forge', 'Terrace', 'Delta', 'Hollow', 'Crest', 'Commons', 'Heights',
  'Works', 'Fields', 'Estuary', 'View', 'Station', 'Falls',
];

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

export function classifyTier(population: number, peakPopulation: number): SettlementTier {
  if (population < 250 && peakPopulation > 1500) return 'abandoned';
  if (population < 2500) return 'outpost';
  if (population < 18000) return 'village';
  if (population < 95000) return 'town';
  if (population < 500000) return 'city';
  if (population < 2000000) return 'metropolis';
  return 'arcology';
}

export function generateSettlementName(
  rng: SeededRNG,
  cell: WorldCell,
  specialization: Settlement['specialization'],
  existingNames: Set<string>
): string {
  for (let attempt = 0; attempt < 25; attempt++) {
    let name: string;
    if (cell.isHarbour || specialization === 'port_trade') {
      name = `${rng.pick(['Port', 'Bay', 'Maris', 'Beacon', 'Cala', 'Haven', 'New'])} ${rng.pick(['Vela', 'Aurelia', 'Sol', 'Meridian', 'Kestrel', 'Harbour', 'Estuary'])}`;
    } else if (specialization === 'mining') {
      name = `${rng.pick(['Iron', 'Copper', 'Silica', 'Ridge', 'Caldera', 'Forge', 'Quarry'])} ${rng.pick(['Ridge', 'Works', 'Basin', 'Crest', 'Hollow', 'Reach'])}`;
    } else if (specialization === 'agricultural') {
      name = `${rng.pick(['Green', 'Veridian', 'Alder', 'Orchard', 'Golden', 'Meadow', 'River'])} ${rng.pick(['Valley', 'Fields', 'Delta', 'Terrace', 'Springs', 'Commons'])}`;
    } else {
      name = `${rng.pick(SETTLEMENT_PREFIXES)} ${rng.pick(SETTLEMENT_SUFFIXES)}`;
    }
    if (!existingNames.has(name)) return name;
  }
  return `Sector ${existingNames.size + 1}`;
}

export function assignTerritoryCells(world: WorldGrid, centerCell: WorldCell, radius: number, settlementId: string): number[] {
  const result: number[] = [];
  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      if (dx * dx + dy * dy > radius * radius) continue;
      const nx = centerCell.x + dx;
      const ny = centerCell.y + dy;
      if (nx < 0 || nx >= world.width || ny < 0 || ny >= world.height) continue;
      const idx = ny * world.width + nx;
      const c = world.cells[idx];
      if (!c.isLand || c.isLake) continue;
      if (c.settlementId === null || c.settlementId === settlementId) {
        c.settlementId = settlementId;
        result.push(idx);
      }
    }
  }
  return result;
}

/**
 * Evaluates candidate sites across the island for organic settlement emergence
 * based on real economic needs (food shortage -> fertile valleys; mineral shortage -> ore veins;
 * population overcrowding -> coastal harbours / flat industrial plains).
 */
export function tryFoundOrganicSettlement(state: SimulationState, rng: SeededRNG): Settlement | null {
  const { world, settlements, resources, demographics } = state;
  const activeCount = settlements.filter((s) => s.tier !== 'abandoned').length;
  const maxSettlements = Math.min(24, Math.max(3, Math.floor(Math.sqrt(demographics.totalPopulation / 9000))));
  if (activeCount >= maxSettlements || settlements.length >= 26) return null;
  if (demographics.populationGrowthRate < -0.005 || demographics.totalPopulation < 45000) return null;

  // Trigger only when overcrowding, growth, or acute resource pull justifies expansion
  const totalHousingCap = settlements.reduce((s, st) => s + st.housingCapacity, 0);
  const overcrowding = demographics.totalPopulation / Math.max(1, totalHousingCap);
  const needsFood = resources.shortageRatio.food > 0.08 || resources.reservesDays.food < 120;
  const needsMinerals =
    resources.shortageRatio.iron > 0.1 ||
    resources.shortageRatio.copper > 0.1 ||
    resources.shortageRatio.silicon > 0.1 ||
    resources.shortageRatio.fuels > 0.1;
  const needsEnergy = state.energy.shortageRatio > 0.08;

  const expansionPressure =
    (overcrowding > 0.85 ? 0.5 : 0) +
    (needsFood ? 0.35 : 0) +
    (needsMinerals ? 0.40 : 0) +
    (needsEnergy ? 0.25 : 0) +
    (demographics.totalPopulation > activeCount * 85000 ? 0.55 : 0);

  if (expansionPressure < 0.42) return null;

  // Score land cells with minimum spacing from existing settlements
  const minDistSq = settlements.length < 8 ? 11 * 11 : 8 * 8;
  let bestCell: WorldCell | null = null;
  let bestScore = -Infinity;
  let bestSpec: Settlement['specialization'] = 'mixed';

  // Sample deterministically on a 5 km lattice (stride 4) for speed & spatial coherence
  for (let y = 4; y < world.height - 4; y += 4) {
    for (let x = 4; x < world.width - 4; x += 4) {
      const c = world.cells[y * world.width + x];
      if (!c.isLand || c.isLake || c.elevation > 920 || c.slope > 0.38) continue;

      let tooClose = false;
      let nearestDist = Infinity;
      for (const s of settlements) {
        const d2 = (s.x - x) * (s.x - x) + (s.y - y) * (s.y - y);
        if (d2 < minDistSq) {
          tooClose = true;
          break;
        }
        if (d2 < nearestDist) nearestDist = d2;
      }
      if (tooClose) continue;

      // Aggregate local 2-cell radius endowments
      let fert = 0;
      let ore = 0;
      let fresh = 0;
      let hydroPot = 0;
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || nx >= world.width || ny < 0 || ny >= world.height) continue;
          const nc = world.cells[ny * world.width + nx];
          if (!nc.isLand) continue;
          fert += nc.soilFertility;
          ore +=
            nc.minerals.iron * 0.004 +
            nc.minerals.copper * 0.01 +
            nc.minerals.silicon * 0.008 +
            nc.minerals.aluminium * 0.008 +
            nc.minerals.fuels * 0.0012;
          if (nc.isRiver || nc.isLake) fresh += 1;
          if (nc.isRiver && nc.slope > 0.04) hydroPot += nc.riverFlow * nc.slope;
        }
      }

      const avgFert = fert / 25;
      const distPenalty = Math.sqrt(nearestDist) * 0.035;
      const foodScore = avgFert * (needsFood ? 4.8 : 2.5);
      const mineScore = Math.min(5.0, ore) * (needsMinerals ? 1.5 : 0.75);
      const harbourScore = c.isHarbour ? 2.4 : c.isCoast ? 0.9 : 0;
      const energyScore = Math.min(2.5, hydroPot * 0.4) * (needsEnergy ? 1.8 : 0.6);
      const waterScore = Math.min(2.2, fresh * 0.45);

      const totalScore =
        foodScore +
        mineScore +
        harbourScore +
        energyScore +
        waterScore +
        c.industrialSuitability * 1.4 -
        c.floodRisk * 0.9 -
        distPenalty;

      if (totalScore > bestScore) {
        bestScore = totalScore;
        bestCell = c;
        if (mineScore > foodScore && mineScore > harbourScore && mineScore > 1.2) bestSpec = 'mining';
        else if (harbourScore >= 2.2 && c.industrialSuitability > 0.5) bestSpec = 'port_trade';
        else if (foodScore > mineScore && avgFert > 0.52) bestSpec = 'agricultural';
        else if (energyScore > 1.1) bestSpec = 'energy';
        else if (c.industrialSuitability > 0.62) bestSpec = 'industrial';
        else bestSpec = 'mixed';
      }
    }
  }

  if (!bestCell || bestScore < 2.1) return null;

  // Pull pioneers from largest/most crowded existing settlements (strictly conserving total population!)
  const donorPool = [...settlements]
    .filter((s) => s.population > 4000)
    .sort((a, b) => b.population / Math.max(1, b.housingCapacity) - a.population / Math.max(1, a.housingCapacity));

  const donations = donorPool.slice(0, 2).map((donor) => ({
    donor,
    share: Math.min(donor.population * 0.05, 3500),
  }));
  const pioneerPop = donations.reduce((sum, d) => sum + d.share, 0);
  if (pioneerPop < 600) return null;

  for (const d of donations) {
    d.donor.population -= d.share;
  }

  const existingNames = new Set(settlements.map((s) => s.name));
  const id = `stl_${state.nextSettlementSeq++}`;
  const name = generateSettlementName(rng, bestCell, bestSpec, existingNames);

  const territory = assignTerritoryCells(world, bestCell, 5, id);
  bestCell.urbanization = Math.max(bestCell.urbanization, 0.12);

  const newSettlement: Settlement = {
    id,
    name,
    x: bestCell.x,
    y: bestCell.y,
    cellIndex: bestCell.index,
    foundedYear: state.year,
    population: pioneerPop,
    peakPopulation: pioneerPop,
    tier: classifyTier(pioneerPop, pioneerPop),
    isCapital: false,
    isPort: bestCell.isHarbour || bestCell.isCoast,
    housingCapacity: Math.max(3000, pioneerPop * 1.4),
    housingQuality: 0.55,
    infrastructure: 0.45,
    industrialOutput: 5,
    agriculturalOutput: 5,
    localUnemployment: state.economy.unemploymentRate,
    localWageIndex: 1.0,
    localHappiness: state.demographics.happiness,
    localPollution: 3,
    localHealth: state.demographics.healthIndex,
    specialization: bestSpec,
    netMigrationLastYear: pioneerPop,
    territoryCells: territory,
    facilities: [],
  };

  if (bestCell.isHarbour) {
    bestCell.facility = 'port';
    newSettlement.facilities.push('port');
  }

  settlements.push(newSettlement);
  rebuildTransportNetwork(state);
  return newSettlement;
}

/**
 * Places geographically valid facilities (mines on ore veins, hydro dams on high-flow rivers,
 * solar/wind on sunny/windy hills, fabs near industrial cities, etc.) reflecting real simulation investment.
 */
export function syncWorldFacilitiesAndLandUse(state: SimulationState): void {
  const { world, settlements, tech, energy, economy, resources, environment } = state;

  // 1. Update farmland, urbanization, deforestation, and local pollution across settlement hinterlands
  const totalPop = Math.max(1, state.demographics.totalPopulation);
  const arcologyUnlocked = isTechUnlocked(tech, 'arcology_urbanism');
  const precisionAgUnlocked = isTechUnlocked(tech, 'precision_agriculture');
  const ecoRestoreUnlocked = isTechUnlocked(tech, 'ecosystem_engineering');

  // Compute desired farmland footprint from population & food productivity
  const yieldPerCell = (precisionAgUnlocked ? 1.65 : 1.0) * (isTechUnlocked(tech, 'biotechnology') ? 1.35 : 1.0);
  const desiredFarmCellsTotal = clamp((totalPop / 1600) / yieldPerCell, 12, world.landCellCount * 0.46);
  const timberPressure = clamp(resources.consumption.timber / Math.max(10, resources.production.timber + 20), 0, 1.5);
  const regProtect = state.policies.environmentalRegulation;

  for (const s of settlements) {
    const center = world.cells[s.cellIndex];
    const popShare = s.population / totalPop;
    // Urban footprint grows with population, mitigated by Arcology vertical urbanism
    const densityFactor = arcologyUnlocked ? 0.35 : 1.0;
    const urbanRadius = clamp(Math.sqrt(s.population / 28000) * densityFactor, 0.8, 6.2);
    const farmBudget = desiredFarmCellsTotal * (popShare * 0.65 + (s.specialization === 'agricultural' ? 0.08 : 0.015));

    // Expand territory slightly for large cities
    if (s.population > 120000 && s.territoryCells.length < 110) {
      s.territoryCells = assignTerritoryCells(world, center, 7, s.id);
    }

    // Sort territory cells by fertility for farming and proximity for urbanization
    let farmAllocated = 0;
    for (const cIdx of s.territoryCells) {
      const cell = world.cells[cIdx];
      const dx = cell.x - center.x;
      const dy = cell.y - center.y;
      const dist = Math.sqrt(dx * dx + dy * dy);

      // Urbanization decays smoothly outward from city core (or declines if settlement shrinks!)
      const targetUrban =
        s.tier === 'abandoned'
          ? 0.05
          : dist <= urbanRadius
          ? clamp((1 - dist / (urbanRadius + 0.8)) * clamp(s.population / 18000, 0.12, 1.0), 0, 1)
          : 0;
      cell.urbanization = cell.urbanization * 0.88 + targetUrban * 0.12;

      // Farmland expands onto fertile low-slope cells outside urban core
      const farmEligible =
        !cell.isLake &&
        cell.elevation < 680 &&
        cell.slope < 0.28 &&
        cell.soilFertility > 0.22 &&
        cell.urbanization < 0.45;
      if (farmEligible && farmAllocated < farmBudget) {
        const targetFarm = clamp((1 - cell.urbanization) * cell.soilFertility * 1.15, 0, 0.92);
        cell.farmland = cell.farmland * 0.85 + targetFarm * 0.15;
        farmAllocated += cell.farmland;
      } else {
        // Abandonment or contraction allows farmland to revert slowly
        cell.farmland = Math.max(0, cell.farmland - 0.012);
      }

      // Forest cover: cleared by urbanization, farming, and timber harvesting; regenerates with protection
      const maxForest = clamp(cell.baseForestCover * (1 - cell.urbanization * 0.95 - cell.farmland * 0.88), 0, 0.96);
      const harvestCut = timberPressure * (1 - regProtect * 0.72) * 0.008;
      const regenRate = (0.0035 + regProtect * 0.005 + (ecoRestoreUnlocked ? 0.008 : 0)) * state.modifiers.envRegenerationMultiplier;
      if (cell.forestCover > maxForest) {
        cell.forestCover = Math.max(maxForest, cell.forestCover - 0.035);
      } else {
        cell.forestCover = clamp(cell.forestCover + regenRate - harvestCut, 0, maxForest);
      }

      // Local soil fertility degradation from intensive farming without precision ag / fertilizer
      const soilDrain = cell.farmland * (precisionAgUnlocked ? 0.0012 : 0.0045) * (1 - regProtect * 0.35);
      const soilRestore =
        (ecoRestoreUnlocked ? 0.005 : 0.0018) * (1 - cell.farmland * 0.5) +
        (resources.shortageRatio.fertilizer < 0.2 && precisionAgUnlocked ? 0.0025 : 0);
      cell.soilFertility = clamp(
        cell.soilFertility + soilRestore - soilDrain - cell.waterPollution * 0.00004,
        0.05,
        cell.baseSoilFertility * (precisionAgUnlocked ? 1.08 : 1.0)
      );

      // Local air & water pollution tied to urban/industrial density and regulation
      const industrialIntensity =
        (cell.urbanization * 0.7 + (cell.facility && cell.facility.startsWith('factory') ? 0.8 : 0) + (cell.facility === 'thermal_plant' ? 1.1 : 0)) *
        (1 - regProtect * 0.65) *
        (s.industrialOutput / 100);
      const targetAirPol = clamp(industrialIntensity * 28 + environment.airPollutionIndex * 0.35, 0, 100);
      cell.airPollution = cell.airPollution * 0.85 + targetAirPol * 0.15;

      const runoffPol = (cell.farmland * 12 + cell.urbanization * 18) * (1 - regProtect * 0.6) * (isTechUnlocked(tech, 'modern_sanitation') ? 0.45 : 1.0);
      cell.waterPollution = clamp(cell.waterPollution * 0.86 + runoffPol * 0.14, 0, 100);

      // Biodiversity responds to forest cover, pollution, and urban sprawl
      const habitat = clamp(cell.forestCover * 0.65 + (1 - cell.urbanization) * 0.25 + (1 - cell.farmland) * 0.15, 0.05, 1);
      const polDamage = (cell.airPollution + cell.waterPollution) / 280;
      cell.biodiversity = clamp(cell.biodiversity * 0.92 + clamp(habitat - polDamage, 0.04, 0.98) * 0.08, 0.04, 0.98);
    }

    s.localPollution = center.airPollution;
  }

  // 2. Place physical infrastructure facilities onto appropriate world cells based on actual capacities
  const facilityCounts: Record<FacilityType, number> = {
    solar_array: 0,
    wind_farm: 0,
    hydro_dam: 0,
    thermal_plant: 0,
    nuclear_plant: 0,
    fusion_plant: 0,
    mine_iron: 0,
    mine_copper: 0,
    mine_aluminium: 0,
    mine_silicon: 0,
    quarry_limestone: 0,
    fuel_extractor: 0,
    water_plant: 0,
    factory_heavy: 0,
    semiconductor_fab: 0,
    ai_datacenter: 0,
    port: 0,
    research_campus: 0,
  };

  const landIndices = world.landCellIndices;
  for (let li = 0; li < landIndices.length; li++) {
    const c = world.cells[landIndices[li]];
    if (c.facility) facilityCounts[c.facility]++;
  }

  const desired: Partial<Record<FacilityType, number>> = {
    solar_array: Math.min(18, Math.floor(energy.sources.solar.capacityMW / 90)),
    wind_farm: Math.min(14, Math.floor(energy.sources.wind.capacityMW / 80)),
    hydro_dam: Math.min(8, Math.floor(energy.sources.hydro.capacityMW / 110)),
    thermal_plant: Math.min(10, Math.floor(energy.sources.thermal.capacityMW / 140)),
    nuclear_plant: energy.sources.nuclear.unlocked ? Math.min(6, Math.floor(energy.sources.nuclear.capacityMW / 260)) : 0,
    fusion_plant: energy.sources.fusion.unlocked ? Math.min(4, Math.floor(energy.sources.fusion.capacityMW / 550)) : 0,
    mine_iron: Math.min(10, Math.max(1, Math.floor(resources.production.iron / 18))),
    mine_copper: Math.min(8, Math.max(1, Math.floor(resources.production.copper / 8))),
    mine_aluminium: Math.min(6, Math.floor(resources.production.aluminium / 10)),
    mine_silicon: Math.min(7, Math.floor(resources.production.silicon / 10)),
    quarry_limestone: Math.min(7, Math.floor(resources.production.limestone / 25)),
    fuel_extractor: Math.min(8, Math.floor(resources.production.fuels / 35)),
    water_plant: Math.min(10, Math.max(1, Math.floor(settlements.length * 0.6))),
    factory_heavy: Math.min(14, Math.floor(economy.sectors.manufacturing.outputValue / 450)),
    semiconductor_fab: isTechUnlocked(tech, 'semiconductor_fab') ? Math.min(5, Math.max(1, Math.floor(economy.sectors.electronics.outputValue / 400))) : 0,
    ai_datacenter: state.ai.domesticComputeCapacity > 120 ? Math.min(6, Math.floor(state.ai.domesticComputeCapacity / 180)) : 0,
    research_campus: Math.min(8, Math.max(1, Math.floor(state.demographics.tertiaryStemShare * state.demographics.totalPopulation / 25000))),
  };

  for (const [fType, targetCount] of Object.entries(desired) as [FacilityType, number][]) {
    if (facilityCounts[fType] >= targetCount) continue;
    const cell = findBestCellForFacility(world, settlements, fType);
    if (cell) {
      cell.facility = fType;
      cell.facilityHealth = energy.infrastructureCondition;
      facilityCounts[fType]++;
      if (cell.settlementId) {
        const st = settlements.find((s) => s.id === cell.settlementId);
        if (st && !st.facilities.includes(fType)) st.facilities.push(fType);
      }
    }
  }
}

function findBestCellForFacility(world: WorldGrid, settlements: Settlement[], type: FacilityType): WorldCell | null {
  let best: WorldCell | null = null;
  let bestScore = -Infinity;

  const settlementCellSet = new Set(settlements.map((s) => s.cellIndex));
  const minDistToAnySettlement = (x: number, y: number): number => {
    let minD = 999;
    for (const s of settlements) {
      const d = Math.hypot(s.x - x, s.y - y);
      if (d < minD) minD = d;
    }
    return minD;
  };

  const landIndices = world.landCellIndices;
  for (let li = 0; li < landIndices.length; li += 2) {
    const c = world.cells[landIndices[li]];
    if (c.isLake || c.facility !== null) continue;
    if (settlementCellSet.has(c.index)) continue;

    const dist = minDistToAnySettlement(c.x, c.y);
    if (dist > 28 && !type.startsWith('mine_') && type !== 'fuel_extractor') continue;

    let score = -Infinity;
    switch (type) {
      case 'hydro_dam':
        if (c.isRiver && c.riverFlow > 0.7 && c.slope > 0.03) {
          score = c.riverFlow * 4 + c.slope * 25 - dist * 0.4;
        }
        break;
      case 'solar_array':
        if (c.slope < 0.22 && c.elevation < 800) {
          score = (2000 - c.precipitation) * 0.003 + (c.climateZone === 'semi_arid' ? 2.5 : 0) - c.forestCover * 1.5 - dist * 0.12;
        }
        break;
      case 'wind_farm':
        if (c.elevation > 220 || c.isCoast) {
          score = c.elevation * 0.004 + (c.isCoast ? 2.0 : 0) - dist * 0.1;
        }
        break;
      case 'thermal_plant':
      case 'factory_heavy':
        if (c.industrialSuitability > 0.45 && dist <= 12) {
          score = c.industrialSuitability * 4 + (c.minerals.fuels > 0 ? 1.2 : 0) - dist * 0.35;
        }
        break;
      case 'nuclear_plant':
      case 'fusion_plant':
        if ((c.isCoast || c.isRiver) && c.slope < 0.22 && dist >= 3 && dist <= 15) {
          score = 4 + (c.isCoast ? 1.5 : 1.0) - c.floodRisk * 3 - dist * 0.2;
        }
        break;
      case 'mine_iron':
        if (c.minerals.iron > 35) score = c.minerals.iron * 0.05 - dist * 0.3;
        break;
      case 'mine_copper':
        if (c.minerals.copper > 20) score = c.minerals.copper * 0.08 - dist * 0.3;
        break;
      case 'mine_aluminium':
        if (c.minerals.aluminium > 20) score = c.minerals.aluminium * 0.08 - dist * 0.3;
        break;
      case 'mine_silicon':
        if (c.minerals.silicon > 25) score = c.minerals.silicon * 0.07 - dist * 0.3;
        break;
      case 'quarry_limestone':
        if (c.minerals.limestone > 40) score = c.minerals.limestone * 0.04 - dist * 0.3;
        break;
      case 'fuel_extractor':
        if (c.minerals.fuels > 120) score = c.minerals.fuels * 0.01 - dist * 0.3;
        break;
      case 'water_plant':
        if ((c.isRiver || c.isLake || c.isCoast) && dist <= 7) {
          score = (c.isRiver || c.isLake ? 4 : 2) - dist * 0.4;
        }
        break;
      case 'semiconductor_fab':
      case 'ai_datacenter':
      case 'research_campus':
        if (c.industrialSuitability > 0.5 && dist >= 1 && dist <= 6 && c.floodRisk < 0.3) {
          score = c.industrialSuitability * 5 - dist * 0.5;
        }
        break;
      case 'port':
        if (c.isHarbour) score = 5 - dist * 0.4;
        break;
    }

    if (score > bestScore) {
      bestScore = score;
      best = c;
    }
  }

  return bestScore > -100 ? best : null;
}

/**
 * Computes terrain-weighted A* paths connecting settlements into a coherent road/rail/sea network.
 * Network upgrades dynamically from dirt roads -> paved highways -> electric rail with tech & infra.
 */
export function rebuildTransportNetwork(state: SimulationState): void {
  const { settlements, world, tech, energy } = state;
  if (settlements.length < 2) {
    state.transportEdges = [];
    return;
  }

  const hasRail = isTechUnlocked(tech, 'electrified_transit');
  const hasPaved = isTechUnlocked(tech, 'mechanical_engineering') || state.year >= 2060;
  const edges: TransportEdge[] = [];
  const connected = new Set<string>();

  // Minimum spanning tree + secondary trade loops between nearby or large settlements
  const pairs: { a: Settlement; b: Settlement; dist: number }[] = [];
  for (let i = 0; i < settlements.length; i++) {
    for (let j = i + 1; j < settlements.length; j++) {
      const a = settlements[i];
      const b = settlements[j];
      if (a.tier === 'abandoned' && b.tier === 'abandoned') continue;
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      pairs.push({ a, b, dist });
    }
  }
  pairs.sort((p1, p2) => p1.dist - p2.dist);

  // Union-Find for MST
  const parent = new Map<string, string>();
  settlements.forEach((s) => parent.set(s.id, s.id));
  const find = (id: string): string => {
    let cur = id;
    while (parent.get(cur) !== cur) cur = parent.get(cur)!;
    return cur;
  };

  const selectedPairs: { a: Settlement; b: Settlement; dist: number }[] = [];
  for (const p of pairs) {
    const ra = find(p.a.id);
    const rb = find(p.b.id);
    if (ra !== rb) {
      parent.set(ra, rb);
      selectedPairs.push(p);
      connected.add(`${p.a.id}|${p.b.id}`);
    }
  }

  // Add a few high-value secondary trade corridors (between large towns/cities or ports)
  for (const p of pairs) {
    if (selectedPairs.length >= settlements.length + 6) break;
    const key = `${p.a.id}|${p.b.id}`;
    if (connected.has(key)) continue;
    if (p.dist < 34 && (p.a.population + p.b.population > 60000 || (p.a.isPort && p.b.isPort))) {
      selectedPairs.push(p);
      connected.add(key);
    }
  }

  for (const { a, b, dist } of selectedPairs) {
    const useSea = a.isPort && b.isPort && dist > 26 && a.population + b.population > 40000;
    const path = findTerrainPath(world, a.cellIndex, b.cellIndex, useSea);
    if (path.length < 2) continue;

    let edgeType: TransportEdge['type'] = 'dirt_road';
    if (useSea) edgeType = 'sea_lane';
    else if (hasRail && (a.population + b.population > 120000 || a.isCapital || b.isCapital)) edgeType = 'electric_rail';
    else if (hasPaved && a.population + b.population > 16000) edgeType = 'paved_highway';

    const tradeVolume = clamp(Math.log10(Math.max(1000, a.population * b.population)) * 7.5 * (energy.infrastructureCondition), 4, 100);
    edges.push({
      id: `edge_${a.id}_${b.id}`,
      fromId: a.id,
      toId: b.id,
      type: edgeType,
      path,
      lengthKm: Math.round(path.length * world.cellSizeKm * 10) / 10,
      condition: clamp(energy.infrastructureCondition * (0.85 + 0.15 * Math.min(a.infrastructure, b.infrastructure)), 0.1, 1),
      tradeVolume,
      capacity: edgeType === 'electric_rail' ? 100 : edgeType === 'sea_lane' ? 85 : edgeType === 'paved_highway' ? 55 : 22,
    });
  }

  state.transportEdges = edges;
}

function findTerrainPath(world: WorldGrid, startIdx: number, goalIdx: number, preferSea: boolean): number[] {
  const { width, height, cells } = world;
  const goalX = goalIdx % width;
  const goalY = Math.floor(goalIdx / width);

  const gScore = new Float32Array(cells.length).fill(Infinity);
  const cameFrom = new Int32Array(cells.length).fill(-1);
  const closed = new Uint8Array(cells.length);

  // Simple binary min-heap for fast A*
  const heapIdx: number[] = [startIdx];
  const heapF: number[] = [0];
  gScore[startIdx] = 0;

  const push = (idx: number, f: number) => {
    heapIdx.push(idx);
    heapF.push(f);
    let i = heapIdx.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (heapF[p] <= heapF[i]) break;
      [heapIdx[p], heapIdx[i]] = [heapIdx[i], heapIdx[p]];
      [heapF[p], heapF[i]] = [heapF[i], heapF[p]];
      i = p;
    }
  };

  const pop = (): number => {
    const top = heapIdx[0];
    const lastIdx = heapIdx.pop()!;
    const lastF = heapF.pop()!;
    if (heapIdx.length > 0) {
      heapIdx[0] = lastIdx;
      heapF[0] = lastF;
      let i = 0;
      const n = heapIdx.length;
      while (true) {
        let smallest = i;
        const l = 2 * i + 1;
        const r = 2 * i + 2;
        if (l < n && heapF[l] < heapF[smallest]) smallest = l;
        if (r < n && heapF[r] < heapF[smallest]) smallest = r;
        if (smallest === i) break;
        [heapIdx[i], heapIdx[smallest]] = [heapIdx[smallest], heapIdx[i]];
        [heapF[i], heapF[smallest]] = [heapF[smallest], heapF[i]];
        i = smallest;
      }
    }
    return top;
  };

  let expansions = 0;
  while (heapIdx.length > 0 && expansions < 5500) {
    const cur = pop();
    if (cur === goalIdx) {
      const path: number[] = [];
      let node = cur;
      while (node !== -1) {
        path.push(node);
        node = cameFrom[node];
      }
      path.reverse();
      return path;
    }
    if (closed[cur]) continue;
    closed[cur] = 1;
    expansions++;

    const cx = cur % width;
    const cy = Math.floor(cur / width);

    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (dx === 0 && dy === 0) continue;
        const nx = cx + dx;
        const ny = cy + dy;
        if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue;
        const nIdx = ny * width + nx;
        if (closed[nIdx]) continue;
        const nc = cells[nIdx];
        const stepDist = dx !== 0 && dy !== 0 ? 1.414 : 1.0;

        let cost: number;
        if (preferSea) {
          cost = !nc.isLand ? 1.0 : nc.isCoast ? 1.8 : 9.0;
        } else {
          if (!nc.isLand) cost = 18.0; // avoid sea except narrow straits
          else if (nc.isLake) cost = 14.0;
          else {
            cost =
              1.0 +
              nc.slope * 8.5 +
              Math.max(0, nc.elevation - 500) * 0.004 +
              (nc.isRiver ? 1.2 : 0) +
              nc.forestCover * 0.5;
          }
        }

        const tentativeG = gScore[cur] + stepDist * cost;
        if (tentativeG < gScore[nIdx]) {
          cameFrom[nIdx] = cur;
          gScore[nIdx] = tentativeG;
          const h = Math.hypot(goalX - nx, goalY - ny);
          push(nIdx, tentativeG + h);
        }
      }
    }
  }

  // Fallback straight-line interpolation if A* exceeded budget
  return [startIdx, goalIdx];
}
