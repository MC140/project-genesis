import { SeededRNG } from './prng';
import { generateWorld } from './worldGen';
import { createInitialTechTree, evaluateTechBlockers, isTechUnlocked, techLevel } from './techTree';
import { DEFAULT_POLICIES, SCENARIO_PRESETS } from './scenarios';
import { assignTerritoryCells, classifyTier, rebuildTransportNetwork, syncWorldFacilitiesAndLandUse, tryFoundOrganicSettlement } from './spatial';
import { computeMetricBreakdowns, generateChronicleEntry } from './historian';
import type {
  AIState,
  DemographicsState,
  EconomyState,
  EnergySourceKey,
  EnergyState,
  EnvironmentState,
  GovernanceType,
  HistoryPoint,
  PolicySettings,
  PoliticalLeader,
  PoliticsState,
  RepresentativeAgent,
  ResourceKey,
  ResourceMap,
  ScenarioModifiers,
  SectorKey,
  SectorMetrics,
  Settlement,
  ShockType,
  SimEvent,
  SimulationState,
} from './types';

export const START_YEAR = 2050;
export const END_YEAR = 2250;
export const QUARTERS_PER_YEAR = 4;
export const TOTAL_TICKS = (END_YEAR - START_YEAR) * QUARTERS_PER_YEAR; // 800 ticks

const RESOURCE_KEYS: ResourceKey[] = [
  'freshWater',
  'food',
  'timber',
  'iron',
  'copper',
  'aluminium',
  'silicon',
  'limestone',
  'constructionMaterials',
  'fertilizer',
  'fuels',
  'electricity',
  'industrialMachinery',
  'medicalSupplies',
  'electronicComponents',
];

const FIRST_NAMES = [
  'Elena', 'Marcus', 'Aisha', 'Kenji', 'Sofia', 'David', 'Priya', 'Liam', 'Nadia', 'Tomas',
  'Hana', 'Mateo', 'Claire', 'Kwame', 'Mei', 'Soren', 'Zara', 'Lucas', 'Amara', 'Viktor',
  'Ines', 'Arjun', 'Freya', 'Tariq', 'Linnea', 'Owen', 'Yuki', 'Camila', 'Idris', 'Maren',
];

const LAST_NAMES = [
  'Vance', 'Okafor', 'Takahashi', 'Lindqvist', 'Alvarez', 'Patel', 'Kowalski', 'Chen', 'Moreau',
  'Haddad', 'Sato', 'Bauer', 'Mensah', 'Costa', 'Novak', 'Kim', 'Rostova', 'Silva', 'Nair', 'Eriksen',
];

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function emptyResourceMap(): ResourceMap {
  return {
    freshWater: 0,
    food: 0,
    timber: 0,
    iron: 0,
    copper: 0,
    aluminium: 0,
    silicon: 0,
    limestone: 0,
    constructionMaterials: 0,
    fertilizer: 0,
    fuels: 0,
    electricity: 0,
    industrialMachinery: 0,
    medicalSupplies: 0,
    electronicComponents: 0,
  };
}

function createInitialCohorts(totalPop = 100000): number[] {
  // 2050 pioneer relocation cohort profile: 18 five-year bands (0-4 ... 85+)
  // Healthy mix of young families, skilled working-age adults (20-49), and modest elderly share
  const weights = [
    0.068, 0.064, 0.060, 0.066, // 0-19 (25.8%)
    0.092, 0.108, 0.112, 0.102, // 20-39 (41.4%)
    0.088, 0.072, 0.056, 0.042, // 40-59 (25.8%)
    0.028, 0.018, 0.012, 0.007, 0.004, 0.001, // 60-85+ (7.0%)
  ];
  const sum = weights.reduce((a, b) => a + b, 0);
  return weights.map((w) => (w / sum) * totalPop);
}

function generateLeader(rng: SeededRNG, year: number, governance: GovernanceType, polarization: number): PoliticalLeader {
  const name = `${rng.pick(FIRST_NAMES)} ${rng.pick(LAST_NAMES)}`;
  const factionsByGov: Record<GovernanceType, { faction: string; ideology: PoliticalLeader['ideology'] }[]> = {
    representative_democracy: [
      { faction: 'Civic Renewal Coalition', ideology: 'pragmatic' },
      { faction: 'Ecological Commons Party', ideology: 'eco_social' },
      { faction: 'Industrial Growth Alliance', ideology: 'industrial_growth' },
      { faction: 'Scientific Progress Front', ideology: 'technocratic' },
    ],
    technocratic_council: [
      { faction: 'Systems Engineering Directorate', ideology: 'technocratic' },
      { faction: 'Biosphere Science Council', ideology: 'eco_social' },
      { faction: 'Applied Cybernetics Board', ideology: 'pragmatic' },
    ],
    decentralized_federation: [
      { faction: 'Municipal Confederates', ideology: 'pragmatic' },
      { faction: 'Free Harbour Guilds', ideology: 'industrial_growth' },
      { faction: 'Bioregional Assembly', ideology: 'eco_social' },
    ],
    centralized_state: [
      { faction: 'Central Planning Commission', ideology: 'industrial_growth' },
      { faction: 'National Continuity Front', ideology: 'pragmatic' },
      { faction: 'State Vanguard', ideology: 'nationalist_authoritarian' },
    ],
    authoritarian_autocracy: [
      { faction: 'Emergency Order Junta', ideology: 'nationalist_authoritarian' },
      { faction: 'Sovereign Security Directorate', ideology: 'nationalist_authoritarian' },
    ],
  };

  const pick = rng.pick(factionsByGov[governance]);
  const competence = clamp(rng.range(0.45, 0.92) - polarization * 0.12, 0.25, 0.95);
  const integrity =
    governance === 'authoritarian_autocracy'
      ? rng.range(0.2, 0.55)
      : governance === 'centralized_state'
      ? rng.range(0.35, 0.78)
      : rng.range(0.48, 0.92);

  return {
    name,
    age: rng.int(36, 62),
    faction: pick.faction,
    competence,
    integrity,
    ideology: pick.ideology,
    termStartYear: year,
  };
}

function createRepresentativeAgents(rng: SeededRNG, landingSettlementId: string): RepresentativeAgent[] {
  const sectors: SectorKey[] = [
    'agriculture', 'waterSanitation', 'mining', 'energy', 'construction',
    'manufacturing', 'electronics', 'healthcare', 'educationResearch', 'servicesTransport',
  ];
  const cultures: RepresentativeAgent['culturalIdentity'][] = [
    'civic_rationalist', 'ecological_steward', 'frontier_pioneer', 'traditional_communal', 'techno_optimist',
  ];

  const agents: RepresentativeAgent[] = [];
  for (let i = 0; i < 60; i++) {
    const r = rng.next();
    const education: RepresentativeAgent['education'] = r < 0.2 ? 'tertiary' : r < 0.78 ? 'secondary' : 'basic';
    const occ = sectors[i % sectors.length];
    agents.push({
      id: `agt_${i}`,
      name: `${rng.pick(FIRST_NAMES)} ${rng.pick(LAST_NAMES)}`,
      age: rng.int(20, 62),
      settlementId: landingSettlementId,
      education,
      occupation: occ,
      income: education === 'tertiary' ? rng.range(48000, 72000) : education === 'secondary' ? rng.range(30000, 48000) : rng.range(20000, 32000),
      wealth: rng.range(12000, 65000),
      health: rng.range(0.76, 0.96),
      happiness: rng.range(0.62, 0.84),
      trustInInstitutions: rng.range(0.60, 0.86),
      housed: true,
      employed: true,
      culturalIdentity: rng.pick(cultures),
      politicalLeaning: rng.range(-0.8, 0.8),
      traits: {
        ambition: rng.range(0.25, 0.95),
        cooperation: rng.range(0.35, 0.92),
        fear: rng.range(0.12, 0.55),
        greed: rng.range(0.15, 0.78),
        tribalism: rng.range(0.12, 0.62),
        loneliness: rng.range(0.12, 0.48),
        innovation: rng.range(0.25, 0.95),
      },
    });
  }
  return agents;
}

function createInitialSectors(workingAge: number): Record<SectorKey, SectorMetrics> {
  const shares: Record<SectorKey, { label: string; share: number; prod: number }> = {
    agriculture: { label: 'Agriculture & Forestry', share: 0.14, prod: 1.0 },
    waterSanitation: { label: 'Water & Sanitation', share: 0.04, prod: 1.0 },
    mining: { label: 'Mining & Extraction', share: 0.06, prod: 1.0 },
    energy: { label: 'Energy & Grid', share: 0.05, prod: 1.0 },
    construction: { label: 'Construction & Housing', share: 0.14, prod: 1.0 },
    manufacturing: { label: 'Heavy Industry & Machinery', share: 0.12, prod: 1.0 },
    electronics: { label: 'Electronics & Semiconductors', share: 0.04, prod: 1.0 },
    healthcare: { label: 'Healthcare & Medicine', share: 0.11, prod: 1.0 },
    educationResearch: { label: 'Education & Science', share: 0.10, prod: 1.0 },
    servicesTransport: { label: 'Services & Logistics', share: 0.20, prod: 1.0 },
  };
  const employedTotal = workingAge * 0.74;
  const out = {} as Record<SectorKey, SectorMetrics>;
  for (const [key, cfg] of Object.entries(shares) as [SectorKey, { label: string; share: number; prod: number }][]) {
    const emp = employedTotal * cfg.share;
    out[key] = {
      key,
      label: cfg.label,
      employment: emp,
      labourDemand: emp * 1.02,
      outputValue: emp * 0.065, // million credits
      capacityUtilization: 0.9,
      productivity: cfg.prod,
      automationShare: key === 'electronics' || key === 'energy' ? 0.08 : 0.04,
      limitingFactor: 'none',
    };
  }
  return out;
}

export function createInitialSimulation(
  seed = 2050,
  scenarioId = 'baseline_2050',
  customModifiers?: Partial<ScenarioModifiers>
): SimulationState {
  const preset = SCENARIO_PRESETS.find((s) => s.id === scenarioId) ?? SCENARIO_PRESETS[0];
  const modifiers: ScenarioModifiers = { ...preset, ...customModifiers };
  const rng = new SeededRNG(seed);
  const world = generateWorld(seed, modifiers.resourceRichnessMultiplier);

  // Sum total island mineral endowments for depletion tracking
  const initialMineralTotals = {
    iron: 0,
    copper: 0,
    aluminium: 0,
    silicon: 0,
    limestone: 0,
    fuels: 0,
    uranium: 0,
  };
  let forestSum = 0;
  let soilSum = 0;
  let bioSum = 0;
  for (const c of world.cells) {
    if (!c.isLand) continue;
    initialMineralTotals.iron += c.minerals.iron;
    initialMineralTotals.copper += c.minerals.copper;
    initialMineralTotals.aluminium += c.minerals.aluminium;
    initialMineralTotals.silicon += c.minerals.silicon;
    initialMineralTotals.limestone += c.minerals.limestone;
    initialMineralTotals.fuels += c.minerals.fuels;
    initialMineralTotals.uranium += c.minerals.uranium;
    forestSum += c.forestCover;
    soilSum += c.soilFertility;
    bioSum += c.biodiversity;
  }

  // Found initial 2050 Landing Capital at optimal organically evaluated cell
  const landingCell = world.cells[world.landingCellIndex];
  const capitalId = 'stl_1';
  const capitalTerritory = assignTerritoryCells(world, landingCell, 6, capitalId);
  landingCell.urbanization = 0.42;
  if (landingCell.isHarbour || landingCell.isCoast) {
    landingCell.facility = 'port';
  }

  const capital: Settlement = {
    id: capitalId,
    name: 'Genesis Landing',
    x: landingCell.x,
    y: landingCell.y,
    cellIndex: landingCell.index,
    foundedYear: START_YEAR,
    population: 100000,
    peakPopulation: 100000,
    tier: 'city',
    isCapital: true,
    isPort: landingCell.isHarbour || landingCell.isCoast,
    housingCapacity: 108000,
    housingQuality: 0.74,
    infrastructure: 0.80,
    industrialOutput: 45,
    agriculturalOutput: 35,
    localUnemployment: 0.04,
    localWageIndex: 1.0,
    localHappiness: 0.72,
    localPollution: 5,
    localHealth: 0.84,
    specialization: 'port_trade',
    netMigrationLastYear: 0,
    territoryCells: capitalTerritory,
    facilities: landingCell.facility ? [landingCell.facility] : [],
  };

  const cohorts = createInitialCohorts(100000);
  const workingAge = cohorts.slice(3, 13).reduce((a, b) => a + b, 0);
  const agents = createRepresentativeAgents(rng, capitalId);

  const demographics: DemographicsState = {
    totalPopulation: 100000,
    cohorts,
    annualBirths: 1650,
    annualDeaths: 620,
    birthRatePer1000: 16.5,
    deathRatePer1000: 6.2,
    populationGrowthRate: 0.0103,
    totalFertilityRate: 2.35,
    lifeExpectancy: 79.4,
    literacyRate: 0.99,
    secondaryEducationShare: 0.86,
    tertiaryStemShare: 0.19,
    workingAgePopulation: workingAge,
    dependencyRatio: (100000 - workingAge) / Math.max(1, workingAge),
    housingCoverage: 1.0,
    socialMobility: 0.72,
    happiness: 0.72,
    healthIndex: 0.85,
    culturalDiversity: 0.78,
    behaviouralIndices: {
      ambition: 0.68,
      fear: 0.28,
      greed: 0.36,
      cooperation: 0.72,
      tribalism: 0.24,
      jealousy: 0.26,
      loneliness: 0.28,
      innovation: 0.66,
      socialConflict: 0.12,
    },
    agents,
  };

  // Starting 2050 physical cargo reserves (dimensionally consistent!)
  const inventory: ResourceMap = {
    freshWater: 55,               // Mm^3 reservoir buffer (~4 quarters)
    food: 42,                     // kt grain-eq (~18 months buffer for 100k)
    timber: 140,                  // thousand m^3
    iron: 120,                    // kt refined steel/iron stock
    copper: 48,                   // kt
    aluminium: 42,                // kt
    silicon: 30,                  // kt refined polysilicon
    limestone: 180,               // kt
    constructionMaterials: 260,   // kt prefabs/cement/steel
    fertilizer: 40,               // kt N-P-K
    fuels: 8500,                  // TJ imported diesel/LNG bridge reserve (~2 yrs)
    electricity: 24,              // GWh battery buffer
    industrialMachinery: 240,     // imported precision machinery units (durable 2050 seed kit)
    medicalSupplies: 160,         // thousand treatment-units
    electronicComponents: 260,    // thousand 2050 compute/control units (~20-24 yr solid-state bridge)
  };

  const energy: EnergyState = {
    sources: {
      solar: { capacityMW: 70, generationGWhQuarter: 34, capacityFactor: 0.22, condition: 0.96, maintenanceBacklog: 0.04, unlocked: true },
      wind: { capacityMW: 45, generationGWhQuarter: 33, capacityFactor: 0.33, condition: 0.95, maintenanceBacklog: 0.05, unlocked: true },
      hydro: { capacityMW: 40, generationGWhQuarter: 50, capacityFactor: 0.57, condition: 0.95, maintenanceBacklog: 0.05, unlocked: true },
      thermal: { capacityMW: 85, generationGWhQuarter: 112, capacityFactor: 0.60, condition: 0.94, maintenanceBacklog: 0.06, unlocked: true },
      nuclear: { capacityMW: 0, generationGWhQuarter: 0, capacityFactor: 0.88, condition: 1.0, maintenanceBacklog: 0, unlocked: false },
      fusion: { capacityMW: 0, generationGWhQuarter: 0, capacityFactor: 0.92, condition: 1.0, maintenanceBacklog: 0, unlocked: false },
    },
    totalCapacityMW: 240,
    totalGenerationGWh: 229,
    totalDemandGWh: 160,
    storageCapacityGWh: 38,
    storedGWh: 24,
    gridReliability: 0.96,
    shortageRatio: 0,
    infrastructureCondition: 0.88,
    carbonIntensity: 295,
  };

  const policies: PolicySettings = {
    ...DEFAULT_POLICIES,
    ...(modifiers.initialPolicyOverrides ?? {}),
  };

  const governance = modifiers.initialGovernance;
  const politics: PoliticsState = {
    governance,
    leader: generateLeader(rng, START_YEAR, governance, 0.18),
    nextElectionYear: START_YEAR + 4,
    publicTrust: clamp(0.74 * modifiers.initialTrustMultiplier, 0.25, 0.95),
    corruption: governance === 'centralized_state' ? 0.22 : governance === 'authoritarian_autocracy' ? 0.36 : 0.12,
    institutionalEffectiveness: 0.78,
    civilLiberties: governance === 'authoritarian_autocracy' ? 0.28 : governance === 'centralized_state' ? 0.56 : 0.86,
    polarization: 0.18,
    protestIntensity: 0.06,
    internalConflictRisk: 0.04,
    politicalStability: 0.84,
    authoritarianDrift: governance === 'authoritarian_autocracy' ? 0.85 : governance === 'centralized_state' ? 0.45 : 0.12,
    welfareCoverage: 0.74,
    reformsPassed: 0,
    revolutionsCount: 0,
  };

  const sectors = createInitialSectors(workingAge);
  const initialGdp = Object.values(sectors).reduce((s, sec) => s + sec.outputValue, 0);

  const economy: EconomyState = {
    gdp: initialGdp,
    gdpPerCapita: (initialGdp * 1e6) / 100000,
    gdpGrowthRate: 0.025,
    inflationRate: 0.022,
    currencyStability: 0.90,
    unemploymentRate: 0.042,
    automationUnemploymentShare: 0.08,
    giniCoefficient: 0.29,
    taxRevenue: initialGdp * policies.taxRate,
    governmentSpending: initialGdp * policies.taxRate,
    fiscalBalance: 0,
    governmentDebt: initialGdp * 0.12,
    debtToGdp: 0.12,
    privateInvestment: initialGdp * 0.20,
    capitalStock: initialGdp * 2.4,
    productivityIndex: 1.0,
    businessFormationRate: 6.5,
    businessFailureRate: 3.1,
    tradeVolume: initialGdp * 0.18,
    inRecession: false,
    recessionQuarters: 0,
    sectors,
  };

  const ai: AIState = {
    computeCapacityTFlops: 140, // finite imported 2050 edge/server cluster
    importedComputeShare: 1.0,
    domesticComputeCapacity: 0,
    energyDemandGWh: 9.5,
    adoptionOverall: 0.16,
    adoptionByDomain: {
      science: 0.24,
      manufacturing: 0.14,
      agriculture: 0.12,
      healthcare: 0.20,
      education: 0.18,
      infrastructure: 0.16,
      governance: 0.12,
      autonomousBusiness: 0.10,
    },
    productivityBoost: 1.05,
    labourDisplacementRate: 0.004,
    powerConcentration: 0.15,
    infrastructureDependencyRisk: 0.18,
    accessInequality: 0.18,
  };

  const environment: EnvironmentState = {
    overallHealth: 0.93,
    soilFertilityMean: soilSum / Math.max(1, world.landCellCount),
    freshwaterAvailability: 1.0,
    airPollutionIndex: 4,
    waterPollutionIndex: 3,
    annualCarbonEmissionsMt: 0.45,
    cumulativeCarbonMt: 0,
    localWarmingC: 0,
    biodiversityIndex: bioSum / Math.max(1, world.landCellCount),
    forestCoverFraction: forestSum / Math.max(1, world.landCellCount),
    wasteAccumulationMt: 0.05,
    recyclingRate: 0.28,
    weatherAnomaly: 0,
    cropYieldWeatherFactor: 1.0,
    ecosystemRegenerationRate: 0.015 * modifiers.envRegenerationMultiplier,
  };

  const state: SimulationState = {
    seed,
    scenarioId: modifiers.id,
    scenarioName: modifiers.name,
    modifiers,
    mode: 'observer',
    tick: 0,
    year: START_YEAR,
    quarter: 1,
    era: 'pioneer',
    status: 'running',
    statusReason: 'Expedition established at Genesis Landing; isolated from Earth.',
    survivalRisk: 14,
    rngState: rng.getState(),
    world,
    demographics,
    resources: {
      inventory,
      production: emptyResourceMap(),
      consumption: emptyResourceMap(),
      recycled: emptyResourceMap(),
      shortageRatio: emptyResourceMap(),
      reservesDays: {
        ...emptyResourceMap(),
        freshWater: 320,
        food: 400,
        fuels: 420,
        medicalSupplies: 360,
        electronicComponents: 450,
      },
      depletionPercent: { iron: 0, copper: 0, aluminium: 0, silicon: 0, limestone: 0, fuels: 0, uranium: 0 },
      importedEquipmentHealth: 1.0,
      importedChipsRemaining: 85,
    },
    economy,
    energy,
    tech: createInitialTechTree(),
    ai,
    politics,
    environment,
    policies,
    settlements: [capital],
    transportEdges: [],
    events: [
      {
        id: 'evt_0',
        tick: 0,
        year: START_YEAR,
        quarter: 1,
        category: 'demographic',
        severity: 'info',
        title: 'Project Genesis Landfall',
        cause: `100,000 colonists arrived on an uninhabited ${world.landAreaKm2.toLocaleString()} km² Earth-like island and permanently severed contact with the outside world.`,
        consequences: 'Initial settlement founded at Genesis Landing using imported 2050 equipment, finite energy fuels, and contemporary scientific archives.',
        recoveryMechanism: 'Establish domestic agriculture, metallurgy, clean energy, and precision manufacturing before imported hardware wears out.',
        settlementId: capitalId,
      },
    ],
    chronicle: [
      {
        id: 'chron_2050_0',
        yearRange: '2050',
        year: START_YEAR,
        headline: 'Landfall at Genesis Landing',
        era: 'pioneer',
        narrative: `In 2050, 100,000 people settled on an uninhabited ${world.landAreaKm2.toLocaleString()} km² island with contemporary scientific archives, 180 MW of initial power capacity, and finite imported machinery and computing hardware. Permanent isolation began immediately under ${politics.leader.name} (${politics.governance.replace(/_/g, ' ')}).`,
        keyStats: {
          population: 100000,
          gdpPerCapita: Math.round(economy.gdpPerCapita),
          lifeExpectancy: 79.4,
          envHealth: 93,
          techCount: 0,
        },
      },
    ],
    history: [],
    activeShocks: [],
    lastDrivers: {},
    initialMineralTotals,
    initialEnvBaselines: {
      forest: Math.max(0.12, forestSum / Math.max(1, world.landCellCount)),
      soil: Math.max(0.15, soilSum / Math.max(1, world.landCellCount)),
      bio: Math.max(0.25, bioSum / Math.max(1, world.landCellCount)),
    },
    lastTransportKey: '1:0:0',
    nextSettlementSeq: 2,
    nextEventSeq: 1,
    branchId: 'main',
    branchName: 'Primary Timeline',
  };

  state.history.push(buildHistoryPoint(state));
  state.lastDrivers = computeMetricBreakdowns(state);
  return state;
}

function buildHistoryPoint(state: SimulationState): HistoryPoint {
  return {
    year: state.year,
    quarter: state.quarter,
    population: state.demographics.totalPopulation,
    births: state.demographics.annualBirths,
    deaths: state.demographics.annualDeaths,
    gdp: state.economy.gdp,
    gdpPerCapita: state.economy.gdpPerCapita,
    inflation: state.economy.inflationRate,
    unemployment: state.economy.unemploymentRate,
    gini: state.economy.giniCoefficient,
    debtToGdp: state.economy.debtToGdp,
    lifeExpectancy: state.demographics.lifeExpectancy,
    literacy: state.demographics.literacyRate,
    happiness: state.demographics.happiness,
    stability: state.politics.politicalStability,
    foodReservesDays: state.resources.reservesDays.food,
    waterReservesDays: state.resources.reservesDays.freshWater,
    energyGenerationGWh: state.energy.totalGenerationGWh,
    energyDemandGWh: state.energy.totalDemandGWh,
    industrialOutput: state.economy.sectors.manufacturing.outputValue + state.economy.sectors.electronics.outputValue,
    techUnlocked: state.tech.filter((t) => t.unlocked).length,
    aiAdoption: state.ai.adoptionOverall,
    envHealth: state.environment.overallHealth,
    infraCondition: state.energy.infrastructureCondition,
    survivalRisk: state.survivalRisk,
    forestCover: state.environment.forestCoverFraction,
    carbonEmissions: state.environment.annualCarbonEmissionsMt,
  };
}

function pushEvent(state: SimulationState, event: Omit<SimEvent, 'id' | 'tick' | 'year' | 'quarter'>): void {
  // Avoid spamming identical event titles within 3 years
  const recentDup = state.events.find((e) => e.title === event.title && state.tick - e.tick < 12);
  if (recentDup) return;
  state.events.unshift({
    ...event,
    id: `evt_${state.nextEventSeq++}`,
    tick: state.tick,
    year: state.year,
    quarter: state.quarter,
  });
  if (state.events.length > 180) {
    state.events.length = 180;
  }
}

/**
 * Extracts a physical mineral strictly from world cell deposits (conservation of mass).
 */
function extractMineralFromWorld(
  state: SimulationState,
  mineral: keyof SimulationState['initialMineralTotals'],
  desiredAmount: number
): number {
  if (desiredAmount <= 0) return 0;
  let remainingToExtract = desiredAmount;
  let extracted = 0;

  const cells = state.world.cells;
  const indices = state.world.mineralCellIndices[mineral];
  for (let pass = 0; pass < 2 && remainingToExtract > 1e-6; pass++) {
    for (let k = 0; k < indices.length && remainingToExtract > 1e-6; k++) {
      const c = cells[indices[k]];
      if (pass === 0 && c.settlementId === null) continue;
      const avail = c.minerals[mineral];
      if (avail <= 0) continue;
      const take = Math.min(avail, remainingToExtract * 0.25 + 0.5, remainingToExtract);
      c.minerals[mineral] = Math.max(0, avail - take);
      extracted += take;
      remainingToExtract -= take;
    }
  }
  return extracted;
}

function computeRemainingMinerals(state: SimulationState) {
  const rem = { iron: 0, copper: 0, aluminium: 0, silicon: 0, limestone: 0, fuels: 0, uranium: 0 };
  const cells = state.world.cells;
  const mIdx = state.world.mineralCellIndices;
  for (const i of mIdx.iron) rem.iron += cells[i].minerals.iron;
  for (const i of mIdx.copper) rem.copper += cells[i].minerals.copper;
  for (const i of mIdx.aluminium) rem.aluminium += cells[i].minerals.aluminium;
  for (const i of mIdx.silicon) rem.silicon += cells[i].minerals.silicon;
  for (const i of mIdx.limestone) rem.limestone += cells[i].minerals.limestone;
  for (const i of mIdx.fuels) rem.fuels += cells[i].minerals.fuels;
  for (const i of mIdx.uranium) rem.uranium += cells[i].minerals.uranium;
  return rem;
}

/**
 * Inject an exogenous shock (Intervention Mode or scenario testing).
 */
export function triggerShock(state: SimulationState, type: ShockType, intensity = 1.0): void {
  const durationMap: Record<ShockType, number> = {
    drought_crop_failure: 6,
    pandemic_outbreak: 8,
    mineral_shortage: 10,
    grid_cyber_solar_storm: 4,
    severe_flood: 3,
    ai_disruption_wave: 10,
  };
  state.activeShocks.push({ type, remainingQuarters: durationMap[type], intensity: clamp(intensity, 0.3, 2.0) });

  const labels: Record<ShockType, { title: string; cause: string; consequences: string; recovery: string }> = {
    drought_crop_failure: {
      title: 'Severe Multi-Season Drought',
      cause: 'Prolonged atmospheric blocking reduced island precipitation by >45%.',
      consequences: 'Crop yields and hydroelectric flow drop sharply; food and freshwater reserves deplete.',
      recovery: 'Irrigation expansion, desalination, food rationing, and precision agriculture.',
    },
    pandemic_outbreak: {
      title: 'Novel Pathogen Outbreak',
      cause: 'High-transmissibility zoonotic pathogen emerged in dense urban settlements.',
      consequences: 'Elevated mortality, healthcare surge load, temporary labour contraction, and public fear.',
      recovery: 'Pharmaceutical surge production, sanitation, public health budgets, and biotech vaccines.',
    },
    mineral_shortage: {
      title: 'Mine Collapse & Supply Bottleneck',
      cause: 'Geological instability and deferred maintenance disrupted primary ore extraction.',
      consequences: 'Industrial raw materials tighten, slowing manufacturing, construction, and electronics.',
      recovery: 'Circular economy recycling, infrastructure investment, and new mining settlements.',
    },
    grid_cyber_solar_storm: {
      title: 'Geomagnetic Solar Storm & Grid Surge',
      cause: 'Severe coronal mass ejection induced destructive currents across high-voltage transformers and unshielded servers.',
      consequences: 'Power infrastructure condition drops, temporary blackouts occur, and compute capacity is impaired.',
      recovery: 'Emergency electrical engineering repairs, transformer replacement, and grid storage buffering.',
    },
    severe_flood: {
      title: 'Catastrophic Watershed Flooding',
      cause: 'Extreme precipitation overwhelmed lowland river floodplains and coastal drainage.',
      consequences: 'Housing, farmland, and transport infrastructure suffer damage in flood-prone valleys.',
      recovery: 'Reforestation of upper watersheds, flood barriers, and resilient infrastructure spending.',
    },
    ai_disruption_wave: {
      title: 'Rapid Autonomous AI Disruption Wave',
      cause: 'Breakthrough autonomous models deployed rapidly across white-collar and industrial workflows.',
      consequences: 'Sudden spike in productivity accompanied by sharp labour displacement and polarization.',
      recovery: 'Retraining, UBI/welfare expansion, and equitable compute governance.',
    },
  };

  const info = labels[type];
  pushEvent(state, {
    category: 'crisis',
    severity: 'critical',
    title: info.title,
    cause: info.cause,
    consequences: info.consequences,
    recoveryMechanism: info.recovery,
  });
}

/**
 * Advances the entire coupled civilization by ONE fixed quarterly step (0.25 years).
 * Strictly deterministic given (state, rngState).
 */
export function stepQuarter(state: SimulationState): void {
  if (state.status === 'extinct' || state.tick >= TOTAL_TICKS) return;

  const rng = new SeededRNG(state.rngState);

  // Capture chronicle baseline every 5 years (20 quarters)
  const prevChronPop = state.chronicle.length > 0 ? state.chronicle[state.chronicle.length - 1].keyStats.population : state.demographics.totalPopulation;
  const prevChronGdp = state.chronicle.length > 0 ? state.chronicle[state.chronicle.length - 1].keyStats.gdpPerCapita : state.economy.gdpPerCapita;
  const prevChronYear = state.chronicle.length > 0 ? state.chronicle[state.chronicle.length - 1].year : state.year;
  const prevChronTech = state.chronicle.length > 0 ? state.chronicle[state.chronicle.length - 1].keyStats.techCount : 0;
  const prevChronEnv = state.chronicle.length > 0 ? state.chronicle[state.chronicle.length - 1].keyStats.envHealth / 100 : state.environment.overallHealth;
  const prevGovernance = state.politics.governance;
  const prevLeaderName = state.politics.leader.name;

  // Advance clock
  state.tick += 1;
  state.quarter = ((state.tick) % QUARTERS_PER_YEAR) + 1;
  state.year = START_YEAR + Math.floor(state.tick / QUARTERS_PER_YEAR);

  // Apply governance override if user set one in Intervention Mode
  if (state.mode === 'intervention' && state.policies.governanceOverride) {
    state.politics.governance = state.policies.governanceOverride;
    state.policies.governanceOverride = null;
  }

  // Normalize budget shares cleanly so sum <= 1.0
  const budgetSum =
    state.policies.educationBudgetShare +
    state.policies.healthcareBudgetShare +
    state.policies.researchBudgetShare +
    state.policies.infrastructureBudgetShare +
    state.policies.welfareBudgetShare;
  const budgetNorm = budgetSum > 1.0 ? 1.0 / budgetSum : 1.0;
  const edShare = state.policies.educationBudgetShare * budgetNorm;
  const hcShare = state.policies.healthcareBudgetShare * budgetNorm;
  const rdShare = state.policies.researchBudgetShare * budgetNorm;
  const infShare = state.policies.infrastructureBudgetShare * budgetNorm;
  const welShare = state.policies.welfareBudgetShare * budgetNorm;

  // Tick down active shocks & compute active shock modifiers
  let droughtIntensity = 0;
  let pandemicIntensity = 0;
  let mineralShock = 0;
  let gridShock = 0;
  let floodShock = 0;
  let aiShock = 0;

  for (const sh of state.activeShocks) {
    if (sh.type === 'drought_crop_failure') droughtIntensity = Math.max(droughtIntensity, sh.intensity);
    if (sh.type === 'pandemic_outbreak') pandemicIntensity = Math.max(pandemicIntensity, sh.intensity);
    if (sh.type === 'mineral_shortage') mineralShock = Math.max(mineralShock, sh.intensity);
    if (sh.type === 'grid_cyber_solar_storm') gridShock = Math.max(gridShock, sh.intensity);
    if (sh.type === 'severe_flood') floodShock = Math.max(floodShock, sh.intensity);
    if (sh.type === 'ai_disruption_wave') aiShock = Math.max(aiShock, sh.intensity);
    sh.remainingQuarters -= 1;
  }
  state.activeShocks = state.activeShocks.filter((s) => s.remainingQuarters > 0);

  // =========================================================================
  // 1. WEATHER, HYDROLOGY & ENVIRONMENTAL BASELINE
  // =========================================================================
  const env = state.environment;
  const warmingVolatility = 1 + env.localWarmingC * 0.45;
  const rawWeather = env.weatherAnomaly * 0.62 + rng.normal(0, 0.24 * warmingVolatility);
  env.weatherAnomaly = clamp(rawWeather - droughtIntensity * 0.55 + floodShock * 0.65, -1.0, 1.0);

  // Emergent natural weather extremes caused by warming & deforestation
  const deforestFloodAmp = clamp(1.35 - env.forestCoverFraction * 1.1, 0.7, 1.6);
  if (env.weatherAnomaly > 0.78 * (1 / deforestFloodAmp) && floodShock === 0 && rng.next() < 0.22) {
    floodShock = 0.7;
    pushEvent(state, {
      category: 'environmental',
      severity: 'warning',
      title: 'Watershed Flood Event',
      cause: `Heavy seasonal rainfall combined with ${Math.round((1 - env.forestCoverFraction) * 100)}% cleared land caused lowland river flooding.`,
      consequences: 'Temporary agricultural yield loss and transport infrastructure wear.',
      recoveryMechanism: 'Watershed reforestation and infrastructure repair.',
    });
  } else if (env.weatherAnomaly < -0.76 && droughtIntensity === 0 && rng.next() < 0.20) {
    droughtIntensity = 0.65;
    pushEvent(state, {
      category: 'environmental',
      severity: 'warning',
      title: 'Regional Drought & Crop Stress',
      cause: `Dry weather anomaly (${env.weatherAnomaly.toFixed(2)}) amplified by +${env.localWarmingC.toFixed(2)}°C local warming.`,
      consequences: 'Lower freshwater inflows, reduced hydro output, and stressed harvests.',
      recoveryMechanism: 'Water purification/desalination, reservoirs, and drought-resistant crops.',
    });
  }

  const biotechLvl = techLevel(state.tech, 'biotechnology');
  const precAgLvl = techLevel(state.tech, 'precision_agriculture');
  const droughtResilience = 1 - (biotechLvl * 0.42 + precAgLvl * 0.25);
  env.cropYieldWeatherFactor = clamp(
    1.0 - Math.max(0, -env.weatherAnomaly - 0.15) * 0.45 * droughtResilience - Math.max(0, env.weatherAnomaly - 0.55) * 0.35,
    0.45,
    1.18
  );

  // =========================================================================
  // 2. IMPORTED EQUIPMENT DEGRADATION & TECH REGRESSION CHECK
  // =========================================================================
  const res = state.resources;
  const durMult = state.modifiers.equipmentDurabilityMultiplier;
  // Imported 2050 equipment wears out over ~22-30 years unless replaced by domestic industry
  res.importedEquipmentHealth = clamp(res.importedEquipmentHealth - 0.0095 / durMult, 0, 1);

  const pop = Math.max(1, state.demographics.totalPopulation);
  const workingAge = state.demographics.workingAgePopulation;
  const stemWorkers = workingAge * state.demographics.tertiaryStemShare * (1 - state.economy.unemploymentRate * 0.5);

  // =========================================================================
  // 3. ENERGY GENERATION, STORAGE & INFRASTRUCTURE
  // =========================================================================
  const energy = state.energy;
  const elecTech = techLevel(state.tech, 'electrical_engineering');
  const storageTech = techLevel(state.tech, 'energy_storage');
  const nuclearUnlocked = isTechUnlocked(state.tech, 'nuclear_fission');
  const fusionUnlocked = isTechUnlocked(state.tech, 'fusion_energy');
  const advMatLvl = techLevel(state.tech, 'advanced_materials');
  const quantumLvl = techLevel(state.tech, 'quantum_photonics');

  energy.sources.nuclear.unlocked = nuclearUnlocked;
  energy.sources.fusion.unlocked = fusionUnlocked;

  // Grid shock damage
  if (gridShock > 0) {
    for (const k of Object.keys(energy.sources) as EnergySourceKey[]) {
      energy.sources[k].condition = clamp(energy.sources[k].condition - 0.08 * gridShock, 0.25, 1);
    }
    energy.infrastructureCondition = clamp(energy.infrastructureCondition - 0.07 * gridShock, 0.2, 1);
  }

  // Compute electricity demand (GWh/quarter) from population, industry, water desalination, and AI compute
  const perCapitaMWhQtr = 0.95 + Math.min(2.2, (state.economy.gdpPerCapita / 55000) * 1.35);
  const residentialAndServicesGWh = (pop * perCapitaMWhQtr) / 1000;
  const industrialGWh =
    (state.economy.sectors.manufacturing.outputValue * 0.042 +
      state.economy.sectors.electronics.outputValue * 0.068 +
      state.economy.sectors.mining.outputValue * 0.03) *
    (1 - advMatLvl * 0.12);
  const aiEnergyEfficiency = 1 - quantumLvl * 0.52;
  state.ai.energyDemandGWh = Math.max(0.5, state.ai.computeCapacityTFlops * 0.055 * aiEnergyEfficiency);
  const totalElectricityDemandGWh = Math.max(5, residentialAndServicesGWh + industrialGWh + state.ai.energyDemandGWh);
  energy.totalDemandGWh = totalElectricityDemandGWh;

  // Fuel required by thermal fleet (1 GWh thermal ≈ 9.2 TJ fuel at ~39% efficiency)
  const thermalMaxGWh = energy.sources.thermal.capacityMW * 2.19 * energy.sources.thermal.capacityFactor * energy.sources.thermal.condition;
  const fuelNeededForThermalTJ = thermalMaxGWh * 9.2;
  const fuelAvailableForThermal = Math.min(res.inventory.fuels * 0.65, fuelNeededForThermalTJ);
  const thermalFuelRatio = fuelNeededForThermalTJ > 0 ? fuelAvailableForThermal / fuelNeededForThermalTJ : 1;

  // Nuclear fuel availability (uranium)
  const nuclearMaxGWh = nuclearUnlocked
    ? energy.sources.nuclear.capacityMW * 2.19 * energy.sources.nuclear.capacityFactor * energy.sources.nuclear.condition
    : 0;
  const uraniumNeeded = nuclearMaxGWh * 0.0025; // tonnes U/GWh
  const uraniumExtracted = uraniumNeeded > 0 ? extractMineralFromWorld(state, 'uranium', uraniumNeeded) : 0;
  const nuclearFuelRatio = uraniumNeeded > 0 ? clamp(uraniumExtracted / uraniumNeeded + (isTechUnlocked(state.tech, 'circular_economy') ? 0.35 : 0), 0.15, 1) : 1;

  // Seasonal & weather capacity factors
  const hydroWeatherMod = clamp(1.0 + env.weatherAnomaly * 0.32 - droughtIntensity * 0.38, 0.35, 1.30);
  const solarWeatherMod = clamp(1.0 - env.weatherAnomaly * 0.12 - env.airPollutionIndex * 0.0025, 0.72, 1.15);

  energy.sources.solar.generationGWhQuarter = energy.sources.solar.capacityMW * 2.19 * (0.21 + elecTech * 0.05) * solarWeatherMod * energy.sources.solar.condition;
  energy.sources.wind.generationGWhQuarter = energy.sources.wind.capacityMW * 2.19 * (0.32 + elecTech * 0.06) * energy.sources.wind.condition;
  energy.sources.hydro.generationGWhQuarter = energy.sources.hydro.capacityMW * 2.19 * 0.56 * hydroWeatherMod * energy.sources.hydro.condition;
  energy.sources.thermal.generationGWhQuarter = thermalMaxGWh * thermalFuelRatio;
  energy.sources.nuclear.generationGWhQuarter = nuclearMaxGWh * nuclearFuelRatio;
  energy.sources.fusion.generationGWhQuarter = fusionUnlocked
    ? energy.sources.fusion.capacityMW * 2.19 * 0.92 * energy.sources.fusion.condition
    : 0;

  const rawGenGWh =
    energy.sources.solar.generationGWhQuarter +
    energy.sources.wind.generationGWhQuarter +
    energy.sources.hydro.generationGWhQuarter +
    energy.sources.thermal.generationGWhQuarter +
    energy.sources.nuclear.generationGWhQuarter +
    energy.sources.fusion.generationGWhQuarter;

  // Renewable intermittency penalty mitigated by grid-scale storage
  const intermittentShare = (energy.sources.solar.generationGWhQuarter + energy.sources.wind.generationGWhQuarter) / Math.max(1, rawGenGWh);
  const storageCoverage = clamp(energy.storageCapacityGWh / Math.max(1, totalElectricityDemandGWh * 0.25), 0, 1);
  const intermittencyLoss = Math.max(0, intermittentShare - 0.38) * (1 - storageCoverage * 0.85) * 0.32;
  const effectiveGenGWh = Math.max(0, rawGenGWh * (1 - intermittencyLoss));

  // Storage charge/discharge conservation
  let electricitySuppliedGWh = effectiveGenGWh;
  if (effectiveGenGWh >= totalElectricityDemandGWh) {
    const surplus = effectiveGenGWh - totalElectricityDemandGWh;
    energy.storedGWh = Math.min(energy.storageCapacityGWh, energy.storedGWh + surplus * 0.82);
    electricitySuppliedGWh = totalElectricityDemandGWh;
  } else {
    const deficit = totalElectricityDemandGWh - effectiveGenGWh;
    const discharge = Math.min(energy.storedGWh, deficit);
    energy.storedGWh = Math.max(0, energy.storedGWh - discharge);
    electricitySuppliedGWh = effectiveGenGWh + discharge;
  }

  energy.totalGenerationGWh = effectiveGenGWh;
  energy.totalCapacityMW = (Object.values(energy.sources) as { capacityMW: number }[]).reduce((s, x) => s + x.capacityMW, 0);
  energy.shortageRatio = clamp((totalElectricityDemandGWh - electricitySuppliedGWh) / Math.max(1, totalElectricityDemandGWh), 0, 1);
  energy.gridReliability = clamp(1 - energy.shortageRatio * 1.25 - (1 - energy.infrastructureCondition) * 0.25, 0.1, 0.99);
  energy.carbonIntensity =
    rawGenGWh > 0 ? (energy.sources.thermal.generationGWhQuarter * 780) / rawGenGWh : 0;

  // Deduct actual fuel burned for thermal generation (physical conservation!)
  const actualThermalFuelBurnTJ = energy.sources.thermal.generationGWhQuarter * 9.2;
  res.inventory.fuels = Math.max(0, res.inventory.fuels - actualThermalFuelBurnTJ);
  res.inventory.electricity = energy.storedGWh;

  // =========================================================================
  // 4. PHYSICAL RESOURCE EXTRACTION, PRODUCTION, RECYCLING & CONSUMPTION
  // =========================================================================
  const prod = emptyResourceMap();
  const cons = emptyResourceMap();
  const rec = emptyResourceMap();

  prod.electricity = effectiveGenGWh;
  cons.electricity = electricitySuppliedGWh;
  cons.fuels += actualThermalFuelBurnTJ;

  const energyFactor = clamp(1 - energy.shortageRatio * 1.15, 0.15, 1.0);
  const mechUnlocked = isTechUnlocked(state.tech, 'mechanical_engineering');
  const metalUnlocked = isTechUnlocked(state.tech, 'metallurgy');
  const chemUnlocked = isTechUnlocked(state.tech, 'industrial_chemistry');
  const waterPurUnlocked = isTechUnlocked(state.tech, 'water_purification');
  const medUnlocked = isTechUnlocked(state.tech, 'modern_medicine');
  const compUnlocked = isTechUnlocked(state.tech, 'domestic_computing');
  const fabUnlocked = isTechUnlocked(state.tech, 'semiconductor_fab');
  const roboticsLvl = techLevel(state.tech, 'industrial_robotics');
  const circularLvl = techLevel(state.tech, 'circular_economy');
  const arcologyLvl = techLevel(state.tech, 'arcology_urbanism');

  // Effective machinery availability combines domestic stock + aging 2050 seed kit
  const machineryPer100k = (res.inventory.industrialMachinery + res.importedEquipmentHealth * 55) / Math.max(0.2, pop / 100000);
  const machineryFactor = clamp(machineryPer100k / 95, 0.22, 1.35);
  const aiProdBoost = state.ai.productivityBoost;
  const infraFactor = clamp(0.45 + energy.infrastructureCondition * 0.55, 0.35, 1.05);
  const regCostMod = 1 - state.policies.environmentalRegulation * 0.12;

  // --- Fresh Water ---
  // Renewable island watershed runoff (~920 Mm^3/qtr baseline) + desalination if water_purification unlocked
  const watershedRunoffMm3 = 920 * clamp(1 + env.weatherAnomaly * 0.25 - droughtIntensity * 0.42, 0.35, 1.35) * (0.65 + env.forestCoverFraction * 0.55);
  const waterCapMm3 = (25 + state.economy.sectors.waterSanitation.employment * 0.014) * energyFactor * infraFactor * (1 + (waterPurUnlocked ? 0.65 : 0));
  const desalMm3 = waterPurUnlocked ? Math.min(450, (pop / 10000) * 0.45) * energyFactor : 0;
  const waterRecycledMm3 = res.consumption.freshWater * (0.12 + circularLvl * 0.28 + (waterPurUnlocked ? 0.18 : 0));
  prod.freshWater = Math.min(watershedRunoffMm3, waterCapMm3) + desalMm3;
  rec.freshWater = waterRecycledMm3;
  const waterDemandMm3 = (pop * 0.000105) * (1 - precAgLvl * 0.22 - arcologyLvl * 0.2) + state.economy.sectors.manufacturing.outputValue * 0.004;
  cons.freshWater = waterDemandMm3;

  // Single-pass land aggregation for arable potential & biosphere metrics (uses indexed landCellIndices)
  const foodDemandKt = pop * 0.000075;
  let arablePotential = 0;
  let sumForest = 0;
  let sumSoil = 0;
  let sumBio = 0;
  const cells = state.world.cells;
  const landIdx = state.world.landCellIndices;
  for (let li = 0; li < landIdx.length; li++) {
    const c = cells[landIdx[li]];
    sumForest += c.forestCover;
    sumSoil += c.soilFertility;
    sumBio += c.biodiversity;
    if (!c.isLake && c.soilFertility > 0.2) {
      arablePotential += c.soilFertility * (c.farmland * 0.78 + (c.settlementId ? 0.22 : 0.04));
    }
  }
  const fertBoost = res.inventory.fertilizer > foodDemandKt * 0.18 ? 1.32 : 1.0 + (res.inventory.fertilizer / Math.max(1, foodDemandKt * 0.18)) * 0.32;
  const waterForFoodFactor = clamp((res.inventory.freshWater + prod.freshWater) / Math.max(1, waterDemandMm3), 0.25, 1.0);
  const agTechMult = (1 + precAgLvl * 0.55 + biotechLvl * 0.45 + arcologyLvl * 0.45) * (1 + state.ai.adoptionByDomain.agriculture * 0.22);
  const agLabourFactor = clamp((state.economy.sectors.agriculture.employment * (1 + roboticsLvl * 1.4)) / Math.max(800, pop * 0.055), 0.25, 1.45);
  const polCropPenalty = clamp(1 - (env.airPollutionIndex * 0.003 + env.waterPollutionIndex * 0.004), 0.55, 1.0);

  const rawFoodProdKt =
    (arablePotential * 0.28 + (arcologyLvl > 0.4 ? pop * 0.00003 * arcologyLvl : 0)) *
    env.cropYieldWeatherFactor *
    fertBoost *
    waterForFoodFactor *
    agTechMult *
    agLabourFactor *
    machineryFactor *
    energyFactor *
    polCropPenalty;
  prod.food = Math.max(0, rawFoodProdKt);
  cons.food = foodDemandKt;
  // Fertilizer consumed by agriculture
  const fertConsumed = Math.min(res.inventory.fertilizer, prod.food * 0.16);
  cons.fertilizer += fertConsumed;

  // --- Timber (thousand m^3 / quarter) ---
  // Modern metallurgy & advanced composites reduce timber intensity per unit of construction
  const timberTechSub = 1 - (metalUnlocked ? 0.35 : 0) - advMatLvl * 0.4;
  const timberDemand = ((pop / 10000) * 1.4 + (pop / 10000) * 0.85 * Math.max(0.25, timberTechSub));
  const forestAvail = env.forestCoverFraction * state.world.landAreaKm2 * 0.22;
  prod.timber = Math.min(forestAvail * (1.15 - state.policies.environmentalRegulation * 0.4), timberDemand * 1.12 * energyFactor * machineryFactor);
  cons.timber = timberDemand;

  // --- Mining & Primary Extraction (Conserving physical cell deposits!) ---
  const miningPower =
    clamp(state.economy.sectors.mining.employment / Math.max(1200, pop * 0.032), 0.35, 1.8) *
    (1 + roboticsLvl * 0.9 + (metalUnlocked ? 0.45 : 0)) *
    machineryFactor *
    energyFactor *
    infraFactor *
    (1 - mineralShock * 0.45) *
    regCostMod;

  const targetIron = Math.max(14, (pop / 10000) * 3.2) * miningPower;
  const targetCopper = Math.max(5.5, (pop / 10000) * 1.25) * miningPower;
  const targetAluminium = Math.max(5.5, (pop / 10000) * 1.2) * miningPower;
  const targetSilicon = Math.max(4.5, (pop / 10000) * 1.1) * miningPower;
  const targetLimestone = Math.max(22, (pop / 10000) * 3.8) * miningPower;
  // Fuel extraction in TJ/quarter matched to thermal fleet + transport needs
  const targetFuels = Math.max(350, (energy.sources.thermal.capacityMW * 13.5 + (pop / 10000) * 14)) * miningPower * (state.policies.energyPriority === 'fossil_bridge' ? 1.35 : state.policies.energyPriority === 'renewables' ? 0.65 : 1.0);

  prod.iron = extractMineralFromWorld(state, 'iron', targetIron);
  prod.copper = extractMineralFromWorld(state, 'copper', targetCopper);
  prod.aluminium = extractMineralFromWorld(state, 'aluminium', targetAluminium);
  prod.silicon = extractMineralFromWorld(state, 'silicon', targetSilicon);
  prod.limestone = extractMineralFromWorld(state, 'limestone', targetLimestone);
  prod.fuels = extractMineralFromWorld(state, 'fuels', targetFuels);

  // Circular Economy Recycling (recovers real fraction of prior consumption!)
  const recycleRate = clamp(0.14 + circularLvl * 0.68 + state.policies.environmentalRegulation * 0.08, 0.10, 0.88);
  env.recyclingRate = recycleRate;
  rec.iron = res.consumption.iron * recycleRate * 0.95;
  rec.copper = res.consumption.copper * recycleRate * 0.92;
  rec.aluminium = res.consumption.aluminium * recycleRate * 0.94;
  rec.silicon = res.consumption.silicon * recycleRate * 0.78;
  rec.electronicComponents = res.consumption.electronicComponents * recycleRate * 0.52;

  // --- Secondary Processing (Strict Leontief input consumption!) ---
  const mfgScale = clamp(state.economy.sectors.manufacturing.employment / Math.max(1800, pop * 0.045), 0.35, 1.8) * (1 + roboticsLvl * 0.9) * aiProdBoost * energyFactor * infraFactor;

  // Fertilizer (Haber-Bosch chemistry)
  const fertTarget = (chemUnlocked ? 1.0 : 0.35) * (foodDemandKt * 0.24 + 4) * mfgScale;
  const fertInputRatio = clamp(Math.min((res.inventory.fuels + prod.fuels) / Math.max(1, fertTarget * 1.4), (res.inventory.freshWater + prod.freshWater) / Math.max(1, fertTarget * 0.4)), 0, 1);
  prod.fertilizer = fertTarget * fertInputRatio;
  cons.fuels += prod.fertilizer * 1.4;
  cons.freshWater += prod.fertilizer * 0.3;

  // Construction Materials (consumes limestone, iron, timber — timber share declines with steel/composites)
  const cmDemand = (pop / 10000) * 3.8 + state.economy.sectors.construction.employment * 0.006;
  const cmTarget = cmDemand * 1.08 * energyFactor * machineryFactor;
  const cmTimberCoeff = 0.20 * Math.max(0.25, timberTechSub);
  const cmInputLim = clamp(
    Math.min(
      (res.inventory.limestone + prod.limestone) / Math.max(1, cmTarget * 0.52),
      (res.inventory.iron + prod.iron + rec.iron) / Math.max(1, cmTarget * 0.16),
      (res.inventory.timber + prod.timber) / Math.max(1, cmTarget * cmTimberCoeff)
    ),
    0.1,
    1.0
  );
  prod.constructionMaterials = cmTarget * cmInputLim;
  cons.limestone += prod.constructionMaterials * 0.52;
  cons.iron += prod.constructionMaterials * 0.16;
  cons.timber += prod.constructionMaterials * cmTimberCoeff;
  cons.constructionMaterials = cmDemand;

  // Industrial Machinery: produced up to desired capital-per-capita stock (~28 units per 10k people),
  // avoiding unphysical infinite hoarding that drains island ore veins!
  const unlockedTechCount = state.tech.filter((t) => t.unlocked && !t.regressed).length;
  const desiredMachStock = Math.max(180, (pop / 10000) * (24 + unlockedTechCount * 0.8));
  const machDeprRate = (0.022 - advMatLvl * 0.008) / durMult;
  const machConsEst = res.inventory.industrialMachinery * machDeprRate + (pop / 10000) * 0.35;
  const machOrder = Math.max(machConsEst * 0.5, machConsEst + Math.max(0, desiredMachStock - res.inventory.industrialMachinery) * 0.25);
  const domesticMachineryCap = mechUnlocked ? 1.18 : metalUnlocked ? 0.72 : 0.16 + res.importedEquipmentHealth * 0.32;
  const machTarget = machOrder * domesticMachineryCap * clamp(mfgScale, 0.35, 1.35);
  const machInputLim = clamp(
    Math.min(
      (res.inventory.iron + prod.iron + rec.iron) / Math.max(1, machTarget * 0.52),
      (res.inventory.copper + prod.copper + rec.copper) / Math.max(1, machTarget * 0.14),
      (res.inventory.aluminium + prod.aluminium + rec.aluminium) / Math.max(1, machTarget * 0.13)
    ),
    0.05,
    1.0
  );
  prod.industrialMachinery = machTarget * machInputLim;
  cons.iron += prod.industrialMachinery * 0.52;
  cons.copper += prod.industrialMachinery * 0.14;
  cons.aluminium += prod.industrialMachinery * 0.13;
  cons.industrialMachinery = machConsEst;

  // Medical Supplies
  const medDemand = (pop / 10000) * 2.8 * (1 + pandemicIntensity * 1.4);
  const medDomesticCap = medUnlocked ? 1.18 : chemUnlocked ? 0.65 : 0.32 + res.importedEquipmentHealth * 0.55;
  prod.medicalSupplies = medDemand * medDomesticCap * energyFactor * clamp(state.economy.sectors.healthcare.employment / Math.max(500, pop * 0.03), 0.3, 1.3);
  cons.medicalSupplies = medDemand;
  cons.fuels += prod.medicalSupplies * 0.12;

  // Electronic Components & Semiconductors (Strictly gated by domestic_computing & semiconductor_fab!)
  const activeMachForElec = Math.min(desiredMachStock, res.inventory.industrialMachinery);
  const elecDemand = (pop / 10000) * 0.32 + state.ai.computeCapacityTFlops * 0.004 + activeMachForElec * 0.004;
  const elecDomesticCap = fabUnlocked ? 1.45 : compUnlocked ? 0.92 : 0.04 + res.importedEquipmentHealth * 0.12;
  const elecScale = clamp(state.economy.sectors.electronics.employment / Math.max(800, pop * 0.015), 0.35, 1.8) * (1 + roboticsLvl * 0.7) * energyFactor * infraFactor;
  const elecTarget = (elecDemand * 1.15 + 3) * elecDomesticCap * elecScale;
  const elecInputLim = clamp(
    Math.min(
      (res.inventory.silicon + prod.silicon + rec.silicon) / Math.max(1, elecTarget * 0.35),
      (res.inventory.copper + prod.copper + rec.copper) / Math.max(1, elecTarget * 0.22),
      (res.inventory.aluminium + prod.aluminium + rec.aluminium) / Math.max(1, elecTarget * 0.14),
      (res.inventory.freshWater + prod.freshWater) / Math.max(1, elecTarget * 0.25)
    ),
    0.05,
    1.0
  );
  prod.electronicComponents = elecTarget * elecInputLim;
  cons.silicon += prod.electronicComponents * 0.35;
  cons.copper += prod.electronicComponents * 0.22;
  cons.aluminium += prod.electronicComponents * 0.14;
  cons.electronicComponents = elecDemand;

  // Transport & heating fuel demand (reduced by electrified transit!)
  const transitElecLvl = techLevel(state.tech, 'electrified_transit');
  cons.fuels += (pop / 10000) * 5.2 * (1 - transitElecLvl * 0.58);

  // --- Inventory Conservation & Shortage Computation ---
  const spoilageRates: Partial<Record<ResourceKey, number>> = {
    food: 0.045 - precAgLvl * 0.015,
    freshWater: 0.06,
    medicalSupplies: 0.035,
  };

  for (const k of RESOURCE_KEYS) {
    if (k === 'electricity') {
      res.production[k] = prod[k];
      res.consumption[k] = cons[k];
      res.recycled[k] = 0;
      res.shortageRatio[k] = energy.shortageRatio;
      res.reservesDays[k] = energy.totalDemandGWh > 0 ? (energy.storedGWh / energy.totalDemandGWh) * 90 : 90;
      continue;
    }

    const spoil = res.inventory[k] * (spoilageRates[k] ?? 0);
    const available = Math.max(0, res.inventory[k] + prod[k] + rec[k] - spoil);
    const actualConsumed = Math.min(available, cons[k]);
    const deficit = Math.max(0, cons[k] - available);

    res.inventory[k] = Math.max(0, available - actualConsumed);
    // Cap reservoirs physically for water and food silos
    if (k === 'freshWater') res.inventory[k] = Math.min(res.inventory[k], Math.max(120, waterDemandMm3 * 6));
    if (k === 'food') res.inventory[k] = Math.min(res.inventory[k], Math.max(60, foodDemandKt * 6));

    res.production[k] = prod[k];
    res.consumption[k] = actualConsumed;
    res.recycled[k] = rec[k];
    res.shortageRatio[k] = cons[k] > 1e-6 ? clamp(deficit / cons[k], 0, 1) : 0;
    res.reservesDays[k] = cons[k] > 1e-6 ? clamp((res.inventory[k] / cons[k]) * 90, 0, 999) : 999;
  }

  // Track depletion of imported 2050 chip stock
  if (res.importedChipsRemaining > 0) {
    const chipBurn = Math.max(0.35, Math.max(0, cons.electronicComponents - prod.electronicComponents) * 0.45);
    res.importedChipsRemaining = Math.max(0, res.importedChipsRemaining - chipBurn);
  }

  // Update mineral depletion percentages
  const remMin = computeRemainingMinerals(state);
  for (const m of Object.keys(remMin) as (keyof typeof remMin)[]) {
    const init = Math.max(1, state.initialMineralTotals[m]);
    res.depletionPercent[m] = clamp(((init - remMin[m]) / init) * 100, 0, 100);
  }

  // =========================================================================
  // 5. POWER FLEET INVESTMENT & MAINTENANCE
  // =========================================================================
  const govSpendQtr = state.economy.governmentSpending / 4;
  const infraSpendQtr = govSpendQtr * infShare + state.economy.privateInvestment * 0.08;
  const maintAdequacy = clamp(
    (infraSpendQtr / Math.max(15, energy.totalCapacityMW * 0.18)) *
      (1 - res.shortageRatio.industrialMachinery * 0.45) *
      (1 - res.shortageRatio.constructionMaterials * 0.35),
    0.25,
    1.25
  );

  for (const k of Object.keys(energy.sources) as EnergySourceKey[]) {
    const src = energy.sources[k];
    if (!src.unlocked && src.capacityMW <= 0) continue;
    const wear = (k === 'thermal' ? 0.011 : k === 'nuclear' ? 0.007 : 0.0065) * (1 - advMatLvl * 0.28);
    const repair = wear * maintAdequacy * 1.15;
    src.condition = clamp(src.condition - wear + repair, 0.25, 0.99);
    src.maintenanceBacklog = clamp(1 - src.condition, 0, 1);
  }
  energy.infrastructureCondition = clamp(
    energy.infrastructureCondition + (maintAdequacy - 0.85) * 0.03 - floodShock * 0.04,
    0.22,
    0.99
  );

  // Build new power capacity when demand approaches supply or policy invests in energy
  const energyBuildBudget =
    (energy.shortageRatio > 0.02 || energy.totalGenerationGWh < totalElectricityDemandGWh * 1.25 ? 1.5 : 0.7) *
    (infraSpendQtr / 7.5) *
    (1 - res.shortageRatio.constructionMaterials * 0.6) *
    (1 - res.shortageRatio.copper * 0.4);

  if (energyBuildBudget > 0.5) {
    const prio = state.policies.energyPriority;
    const mwBuilt = Math.min(energyBuildBudget * 1.75, Math.max(25, energy.totalCapacityMW * 0.085));
    const hydroLimitMW = 480; // physical island river hydro ceiling!
    const solarW = prio === 'renewables' ? 0.48 : prio === 'balanced' ? 0.30 : 0.16;
    const windW = prio === 'renewables' ? 0.32 : prio === 'balanced' ? 0.22 : 0.12;
    const hydroW = energy.sources.hydro.capacityMW < hydroLimitMW ? 0.16 : 0.0;
    const thermalW = prio === 'fossil_bridge' ? 0.52 : prio === 'renewables' ? 0.04 : 0.20;
    const nucW = nuclearUnlocked ? (prio === 'nuclear_push' ? 0.52 : prio === 'balanced' ? 0.24 : 0.14) : 0;
    const fusW = fusionUnlocked ? 0.55 : 0;
    const wSum = Math.max(0.01, solarW + windW + hydroW + thermalW + nucW + fusW);

    if (elecTech > 0.2 || state.year < 2065) {
      energy.sources.solar.capacityMW += (mwBuilt * solarW) / wSum;
      energy.sources.wind.capacityMW += (mwBuilt * windW) / wSum;
    }
    energy.sources.hydro.capacityMW = Math.min(hydroLimitMW, energy.sources.hydro.capacityMW + (mwBuilt * hydroW) / wSum);
    energy.sources.thermal.capacityMW += (mwBuilt * thermalW) / wSum;
    if (nuclearUnlocked) energy.sources.nuclear.capacityMW += (mwBuilt * nucW) / wSum;
    if (fusionUnlocked) energy.sources.fusion.capacityMW += (mwBuilt * fusW) / wSum;

    // Retire old thermal when renewables/fusion dominate
    if ((prio === 'renewables' || fusionUnlocked) && energy.shortageRatio < 0.01 && energy.sources.thermal.capacityMW > 30) {
      energy.sources.thermal.capacityMW *= 0.985;
    }

    // Grow grid storage when storage tech advances
    const targetStorage = energy.totalDemandGWh * (0.12 + storageTech * 0.38);
    if (energy.storageCapacityGWh < targetStorage && res.shortageRatio.aluminium < 0.4) {
      energy.storageCapacityGWh += Math.min(targetStorage - energy.storageCapacityGWh, mwBuilt * 0.18 * (0.4 + storageTech));
    }
  }
  // Maintain exact capacity accounting identity after builds/retirements
  energy.totalCapacityMW = (Object.values(energy.sources) as { capacityMW: number }[]).reduce((s, x) => s + x.capacityMW, 0);

  // =========================================================================
  // 6. ARTIFICIAL INTELLIGENCE EVOLUTION
  // =========================================================================
  const ai = state.ai;
  const appliedAiLvl = techLevel(state.tech, 'applied_ai');
  const autoAiLvl = techLevel(state.tech, 'autonomous_ai_science');
  const importedCompute = res.importedChipsRemaining * 1.4 * res.importedEquipmentHealth;

  // Domestic compute scales strictly with SURPLUS electronicComponents & grid capacity (prevents runaway chip deficit loop!)
  const chipSurplusFactor = clamp(1 - res.shortageRatio.electronicComponents * 3.5, 0, 1);
  const chipInvestFactor = compUnlocked ? (fabUnlocked ? 1.8 : 0.55) : 0.015;
  const newDomesticCompute =
    prod.electronicComponents *
    chipInvestFactor *
    chipSurplusFactor *
    (0.22 + appliedAiLvl * 1.4 + autoAiLvl * 1.8) *
    (1 - energy.shortageRatio * 0.9);
  ai.domesticComputeCapacity = Math.max(0, ai.domesticComputeCapacity * 0.955 + newDomesticCompute);
  ai.computeCapacityTFlops = Math.max(1, importedCompute + ai.domesticComputeCapacity * (1 - gridShock * 0.3));
  ai.importedComputeShare = clamp(importedCompute / Math.max(1, ai.computeCapacityTFlops), 0, 1);

  const policyAiMult =
    state.policies.automationPolicy === 'unrestricted'
      ? 1.32
      : state.policies.automationPolicy === 'regulated_slow'
      ? 0.62
      : 1.0;

  const targetAdoption = clamp(
    (Math.log10(1 + ai.computeCapacityTFlops / Math.max(1, pop / 80000)) * 0.24 + appliedAiLvl * 0.35 + autoAiLvl * 0.28) *
      policyAiMult *
      (1 - energy.shortageRatio * 0.6) *
      (1 + aiShock * 0.25),
    0.02,
    0.96
  );
  ai.adoptionOverall = ai.adoptionOverall * 0.9 + targetAdoption * 0.1;

  const d = ai.adoptionByDomain;
  d.science = clamp(ai.adoptionOverall * (1.15 + rdShare * 0.8), 0, 0.98);
  d.manufacturing = clamp(ai.adoptionOverall * (0.95 + roboticsLvl * 0.35), 0, 0.98);
  d.agriculture = clamp(ai.adoptionOverall * (0.85 + precAgLvl * 0.3), 0, 0.95);
  d.healthcare = clamp(ai.adoptionOverall * (1.0 + hcShare * 0.6), 0, 0.96);
  d.education = clamp(ai.adoptionOverall * (0.95 + edShare * 0.6), 0, 0.96);
  d.infrastructure = clamp(ai.adoptionOverall * 1.05, 0, 0.98);
  d.governance = clamp(ai.adoptionOverall * (state.politics.governance === 'technocratic_council' ? 1.25 : 0.85), 0, 0.95);
  d.autonomousBusiness = clamp(ai.adoptionOverall * (state.policies.automationPolicy === 'unrestricted' ? 1.25 : 0.85), 0, 0.96);

  ai.productivityBoost = 1 + ai.adoptionOverall * (0.55 + appliedAiLvl * 0.5 + autoAiLvl * 0.75) * (1 - energy.shortageRatio);
  ai.labourDisplacementRate = clamp(
    (ai.adoptionOverall * 0.042 + roboticsLvl * 0.022 + aiShock * 0.03) *
      (state.policies.automationPolicy === 'unrestricted' ? 1.45 : state.policies.automationPolicy === 'retraining_ubi' ? 0.62 : 0.42),
    0,
    0.16
  );
  ai.powerConcentration = clamp(
    ai.adoptionOverall * 0.65 * (state.policies.automationPolicy === 'unrestricted' ? 1.25 : 0.75) +
      (1 - state.politics.civilLiberties) * 0.25,
    0.05,
    0.96
  );
  ai.infrastructureDependencyRisk = clamp(ai.adoptionOverall * 0.75 * (0.4 + ai.importedComputeShare * 0.6 + energy.shortageRatio), 0.05, 0.95);
  ai.accessInequality = clamp(state.economy.giniCoefficient * 0.7 + ai.powerConcentration * 0.45 - welShare * 0.5, 0.05, 0.95);

  // =========================================================================
  // 7. TECHNOLOGY ADVANCEMENT & REGRESSION
  // =========================================================================
  // Diminishing-returns R&D scaling (Jones 1995 semi-endogenous growth: ideas get harder to find!)
  const researchBudgetRatio = (state.economy.governmentSpending * rdShare + state.economy.privateInvestment * 0.10) / Math.max(10, state.economy.gdp);
  const researchPoolPerQtr =
    Math.pow(Math.max(100, stemWorkers) / 2200, 0.48) *
    (0.35 + Math.min(2.4, researchBudgetRatio * 14.5)) *
    (1 + ai.adoptionByDomain.science * 0.55) *
    (0.65 + state.demographics.behaviouralIndices.innovation * 0.45) *
    state.modifiers.researchEfficiencyMultiplier *
    (1 - energy.shortageRatio * 0.65);

  // Identify active researchable nodes
  const eligibleNodes = state.tech.filter((t) => !t.unlocked);
  const advanceable: { node: (typeof state.tech)[number]; eff: number }[] = [];

  for (const node of state.tech) {
    const check = evaluateTechBlockers(node, state.tech, stemWorkers, energy.totalGenerationGWh, res);
    node.blockerReason = check.blocker;

    if (!node.unlocked) {
      if (check.canAdvance) {
        advanceable.push({ node, eff: check.efficiency });
      }
    } else {
      // Check for TECHNOLOGICAL REGRESSION if STEM workforce, energy, or machinery collapses!
      const sustainRatio = Math.min(
        stemWorkers / Math.max(1, node.minStemWorkers * 0.45),
        energy.totalGenerationGWh / Math.max(1, node.minEnergyGWh * 0.45),
        res.inventory.industrialMachinery / Math.max(1, node.minMachinery * 0.3)
      );
      if (sustainRatio < 0.75) {
        node.mastery = clamp(node.mastery - (0.75 - sustainRatio) * 0.045, 0.15, 1.0);
        if (node.mastery < 0.45 && !node.regressed) {
          node.regressed = true;
          pushEvent(state, {
            category: 'technological',
            severity: 'critical',
            title: `Technological Regression: ${node.name}`,
            cause: `Collapsed STEM workforce, energy capacity, or machinery base could no longer sustain ${node.name}.`,
            consequences: `Operational capability in ${node.domain} degraded sharply.`,
            recoveryMechanism: 'Rebuild education budgets, restore grid capacity, and recover domestic industry.',
          });
        }
      } else {
        node.mastery = clamp(node.mastery + 0.025, 0.15, 1.0);
        if (node.mastery >= 0.7) node.regressed = false;
      }
    }
  }

  // Distribute quarterly research effort across lowest-tier advanceable technologies first
  if (advanceable.length > 0 && eligibleNodes.length > 0) {
    advanceable.sort((a, b) => a.node.tier - b.node.tier || b.node.progress - a.node.progress);
    const activeBatch = advanceable.slice(0, 4);
    const shareEach = researchPoolPerQtr / activeBatch.length;
    for (const { node, eff } of activeBatch) {
      const gain = (shareEach * eff) / Math.max(10, node.researchCost);
      node.progress = clamp(node.progress + gain, 0, 1);
      node.mastery = Math.max(node.mastery, node.progress);
      if (node.progress >= 1.0 && !node.unlocked) {
        node.unlocked = true;
        node.mastery = 1.0;
        node.unlockedYear = state.year;
        pushEvent(state, {
          category: 'technological',
          severity: 'positive',
          title: `Breakthrough: ${node.name}`,
          cause: `Sustained STEM investment (${Math.round(stemWorkers).toLocaleString()} specialists) and prerequisite supply chains completed ${node.name}.`,
          consequences: node.scientificBasis,
          recoveryMechanism: 'Maintain education, energy, and precision machinery to prevent mastery erosion.',
        });
      }
    }
  }

  // =========================================================================
  // 8. COUPLED 10-SECTOR INPUT-OUTPUT ECONOMY
  // =========================================================================
  const econ = state.economy;
  const labourForce = workingAge * (0.72 + state.demographics.happiness * 0.08 - pandemicIntensity * 0.06);
  const unlockedCount = state.tech.filter((t) => t.unlocked && !t.regressed).length;
  const baseProd =
    (1.0 + unlockedCount * 0.095 + state.demographics.tertiaryStemShare * 0.65) *
    aiProdBoost *
    (0.72 + state.politics.institutionalEffectiveness * 0.28 - state.politics.corruption * 0.22) *
    (1 - state.politics.protestIntensity * 0.18);

  econ.productivityIndex = econ.productivityIndex * 0.85 + baseProd * 0.15;

  // Sector bottlenecks & labour allocation
  const sectorWeights: Record<SectorKey, { demandShare: number; autoSens: number; matShort: number; elecNeed: number }> = {
    agriculture: { demandShare: 0.11, autoSens: 0.65, matShort: Math.max(res.shortageRatio.freshWater, res.shortageRatio.fertilizer * 0.4), elecNeed: 0.2 },
    waterSanitation: { demandShare: 0.04, autoSens: 0.45, matShort: res.shortageRatio.constructionMaterials * 0.4, elecNeed: 0.3 },
    mining: { demandShare: 0.06, autoSens: 0.75, matShort: mineralShock * 0.5, elecNeed: 0.2 },
    energy: { demandShare: 0.06, autoSens: 0.55, matShort: res.shortageRatio.fuels * 0.4, elecNeed: 0.3 },
    construction: { demandShare: 0.12 + (state.policies.housingPolicy === 'public_massive' ? 0.03 : 0), autoSens: 0.5, matShort: res.shortageRatio.constructionMaterials, elecNeed: 0.2 },
    manufacturing: { demandShare: 0.14, autoSens: 0.85, matShort: Math.max(res.shortageRatio.iron, res.shortageRatio.copper, res.shortageRatio.industrialMachinery * 0.7), elecNeed: 0.4 },
    electronics: { demandShare: 0.06 + (compUnlocked ? 0.03 : 0) + (fabUnlocked ? 0.03 : 0), autoSens: 0.8, matShort: Math.max(res.shortageRatio.silicon, res.shortageRatio.copper), elecNeed: 0.8 },
    healthcare: { demandShare: 0.11 + hcShare * 0.18, autoSens: 0.3, matShort: res.shortageRatio.medicalSupplies, elecNeed: 0.3 },
    educationResearch: { demandShare: 0.09 + (edShare + rdShare) * 0.22, autoSens: 0.35, matShort: res.shortageRatio.electronicComponents * 0.35, elecNeed: 0.4 },
    servicesTransport: { demandShare: 0.21, autoSens: 0.65, matShort: res.shortageRatio.fuels * 0.45, elecNeed: 0.3 },
  };

  let totalEmployed = 0;
  let totalGdp = 0;
  let totalAutoDisplaced = 0;
  const prevGdp = econ.gdp;

  const weightSum = Object.values(sectorWeights).reduce((s, w) => s + w.demandShare, 0);
  const investmentImpulse = clamp(1 - (state.policies.taxRate - 0.32) * 0.55 - econ.inflationRate * 0.9, 0.65, 1.25);

  for (const [key, cfg] of Object.entries(sectorWeights) as [SectorKey, (typeof sectorWeights)[SectorKey]][]) {
    const sec = econ.sectors[key];
    const autoShare = clamp((ai.adoptionOverall * 0.55 + roboticsLvl * 0.38) * cfg.autoSens, 0.03, 0.78);
    sec.automationShare = autoShare;

    const eConstraint = clamp(1 - energy.shortageRatio * 1.1, 0.2, 1.0);
    const mConstraint = clamp(1 - cfg.matShort * 0.9, 0.2, 1.0);
    const kConstraint = clamp(machineryFactor * 0.95, 0.25, 1.15);
    const chipConstraint = clamp(1 - res.shortageRatio.electronicComponents * cfg.elecNeed, 0.3, 1.0);

    const utilization = clamp(Math.min(eConstraint, mConstraint, kConstraint, chipConstraint) * investmentImpulse, 0.22, 1.0);
    sec.capacityUtilization = utilization;

    if (eConstraint < 0.85 && eConstraint <= mConstraint) sec.limitingFactor = 'energy';
    else if (mConstraint < 0.85) sec.limitingFactor = 'materials';
    else if (chipConstraint < 0.85) sec.limitingFactor = 'electronics';
    else if (kConstraint < 0.82) sec.limitingFactor = 'machinery';
    else if (utilization < 0.84) sec.limitingFactor = 'demand';
    else sec.limitingFactor = 'none';

    // Automation reduces labour required per unit of output, unless retraining/new demand absorbs workers
    const retrainingAbsorption = state.policies.automationPolicy === 'retraining_ubi' ? 0.62 : state.policies.automationPolicy === 'regulated_slow' ? 0.78 : 0.25;
    const displacementHit = ai.labourDisplacementRate * cfg.autoSens * (1 - retrainingAbsorption);
    const naturalEmpTarget = labourForce * 0.962 * (cfg.demandShare / weightSum);
    const desiredLabour = naturalEmpTarget * (0.35 + 0.65 * utilization) * (1 - displacementHit * 1.8);
    sec.labourDemand = desiredLabour;
    sec.employment = Math.max(50, sec.employment * 0.65 + Math.min(desiredLabour, labourForce * (cfg.demandShare / weightSum) * 1.05) * 0.35);
    totalEmployed += sec.employment;
    totalAutoDisplaced += naturalEmpTarget * displacementHit * 1.8;

    sec.productivity = econ.productivityIndex * (1 + autoShare * 0.45);
    // Annual output value (million credits)
    sec.outputValue = (sec.employment * 0.068 * sec.productivity * (0.45 + utilization * 0.55)) / (1 - autoShare * 0.45);
    totalGdp += sec.outputValue;
  }

  econ.gdp = Math.max(10, totalGdp);
  econ.gdpPerCapita = (econ.gdp * 1e6) / pop;
  const qtrGrowth = (econ.gdp - prevGdp) / Math.max(1, prevGdp);
  econ.gdpGrowthRate = econ.gdpGrowthRate * 0.65 + (qtrGrowth * 4) * 0.35;

  if (qtrGrowth < -0.005) econ.recessionQuarters += 1;
  else econ.recessionQuarters = 0;
  const wasRecession = econ.inRecession;
  econ.inRecession = econ.recessionQuarters >= 2;
  if (econ.inRecession && !wasRecession) {
    pushEvent(state, {
      category: 'economic',
      severity: 'warning',
      title: 'Economic Recession',
      cause: `Two consecutive quarters of GDP contraction (${(econ.gdpGrowthRate * 100).toFixed(1)}%/yr) driven by supply bottlenecks or demand weakness.`,
      consequences: 'Rising unemployment, business failures, and tighter government revenue.',
      recoveryMechanism: 'Resolve energy/material constraints, invest in infrastructure, and stabilize inflation.',
    });
  }

  econ.unemploymentRate = clamp((labourForce - totalEmployed) / Math.max(1, labourForce), 0.018, 0.65);
  econ.automationUnemploymentShare = clamp(totalAutoDisplaced / Math.max(1, labourForce * econ.unemploymentRate), 0.05, 0.85);

  // Fiscal accounts, inflation & currency (bounded sovereign interest + restructuring safeguard!)
  const taxCompliance = clamp(0.76 + state.politics.publicTrust * 0.24 - state.politics.corruption * 0.32, 0.38, 0.98);
  econ.taxRevenue = econ.gdp * state.policies.taxRate * taxCompliance;
  const spendingRatio =
    (edShare + hcShare + rdShare + infShare + welShare) * (state.policies.taxRate + 0.025) +
    (state.policies.housingPolicy === 'public_massive' ? 0.03 : state.policies.housingPolicy === 'subsidized' ? 0.012 : 0) +
    (state.policies.automationPolicy === 'retraining_ubi' ? ai.adoptionOverall * 0.04 : 0);
  const sovereignRate = clamp(0.025 + Math.max(0, econ.debtToGdp - 0.8) * 0.035, 0.02, 0.12);
  const debtInterest = Math.min(econ.gdp * 0.35, econ.governmentDebt * sovereignRate);
  econ.governmentSpending = econ.gdp * clamp(spendingRatio, 0.14, 0.58) + debtInterest;
  econ.fiscalBalance = econ.taxRevenue - econ.governmentSpending;
  econ.governmentDebt = Math.max(0, econ.governmentDebt - econ.fiscalBalance / 4);
  econ.debtToGdp = clamp(econ.governmentDebt / Math.max(1, econ.gdp), 0, 4.0);
  if (econ.debtToGdp > 2.6) {
    // Sovereign debt restructuring / austerity haircut prevents unphysical infinite debt blowup
    econ.governmentDebt *= 0.65;
    econ.debtToGdp = econ.governmentDebt / Math.max(1, econ.gdp);
    state.politics.publicTrust = clamp(state.politics.publicTrust - 0.12, 0.08, 0.96);
    pushEvent(state, {
      category: 'economic',
      severity: 'critical',
      title: 'Sovereign Debt Restructuring Crisis',
      cause: 'Public debt exceeded 260% of GDP amid prolonged deficits and high interest service.',
      consequences: 'Emergency debt haircut eroded public trust and currency confidence.',
      recoveryMechanism: 'Align tax revenue with public spending and restore real GDP growth.',
    });
  }

  // Endogenous inflation: supply shortages + monetized deficit + low trust
  const shortagePush =
    res.shortageRatio.food * 0.22 +
    energy.shortageRatio * 0.18 +
    res.shortageRatio.constructionMaterials * 0.10 +
    res.shortageRatio.fuels * 0.08;
  const fiscalPush = Math.max(0, -econ.fiscalBalance / Math.max(1, econ.gdp) - 0.04) * 0.45 + Math.max(0, econ.debtToGdp - 1.2) * 0.03;
  const targetInflation = clamp(0.02 + shortagePush + fiscalPush - econ.unemploymentRate * 0.06, -0.03, 0.55);
  econ.inflationRate = econ.inflationRate * 0.72 + targetInflation * 0.28;
  econ.currencyStability = clamp(1 - Math.abs(econ.inflationRate - 0.025) * 2.4 - Math.max(0, econ.debtToGdp - 1.1) * 0.22, 0.15, 0.99);

  // Inequality (Gini): driven by automation, low welfare, corruption, and low taxes
  const targetGini = clamp(
    0.31 +
      ai.adoptionOverall * (state.policies.automationPolicy === 'unrestricted' ? 0.18 : 0.05) +
      econ.unemploymentRate * 0.24 +
      state.politics.corruption * 0.18 -
      welShare * 0.32 -
      state.policies.taxRate * 0.16 -
      edShare * 0.14,
    0.19,
    0.68
  );
  econ.giniCoefficient = econ.giniCoefficient * 0.9 + targetGini * 0.1;

  econ.privateInvestment = econ.gdp * clamp(0.22 - (state.policies.taxRate - 0.28) * 0.25 - econ.inflationRate * 0.35 + econ.currencyStability * 0.06, 0.05, 0.34);
  econ.capitalStock = Math.max(20, econ.capitalStock * (1 - 0.015) + (econ.privateInvestment + econ.governmentSpending * infShare) / 4);
  econ.businessFormationRate = clamp(5.5 + state.demographics.behaviouralIndices.ambition * 4.5 - econ.inflationRate * 15 - state.politics.corruption * 4, 0.5, 16);
  econ.businessFailureRate = clamp(2.8 + (econ.inRecession ? 3.5 : 0) + energy.shortageRatio * 12 + econ.inflationRate * 10, 1.0, 22);
  econ.tradeVolume = econ.gdp * clamp(0.12 + state.transportEdges.length * 0.015 * energy.infrastructureCondition, 0.08, 0.45);

  // =========================================================================
  // 9. ENVIRONMENT AGGREGATION & CARBON CLIMATE FEEDBACK
  // =========================================================================
  const landN = Math.max(1, state.world.landCellCount);
  env.forestCoverFraction = sumForest / landN;
  env.soilFertilityMean = sumSoil / landN;
  env.biodiversityIndex = sumBio / landN;
  env.freshwaterAvailability = clamp(1 - res.shortageRatio.freshWater * 0.7 - droughtIntensity * 0.25 + (waterPurUnlocked ? 0.12 : 0), 0.15, 1.15);

  // Air & water pollution from thermal power, industry, and population density, reduced by regulation, eco-eng & arcologies
  const ecoTech = techLevel(state.tech, 'ecosystem_engineering');
  const sanitTech = techLevel(state.tech, 'modern_sanitation');
  const regClean = 1 - state.policies.environmentalRegulation * 0.64 - ecoTech * 0.34 - arcologyLvl * 0.18;
  const targetAir = clamp(
    ((energy.sources.thermal.generationGWhQuarter * 0.048 + econ.sectors.manufacturing.outputValue * 0.003 + pop / 340000) * Math.max(0.04, regClean)),
    1.5,
    100
  );
  env.airPollutionIndex = env.airPollutionIndex * 0.88 + targetAir * 0.12;

  const targetWaterPol = clamp(
    ((pop / 240000) * (1 - sanitTech * 0.68 - arcologyLvl * 0.18) + econ.sectors.mining.outputValue * 0.007) * Math.max(0.05, regClean),
    1.5,
    100
  );
  env.waterPollutionIndex = env.waterPollutionIndex * 0.88 + targetWaterPol * 0.12;

  const carbonCaptureMt = ecoTech * (1.2 + pop / 4_000_000) * (0.4 + state.policies.environmentalRegulation * 0.6);
  const forestSinkMt = env.forestCoverFraction * 2.8;
  env.annualCarbonEmissionsMt = Math.max(
    0,
    (energy.sources.thermal.generationGWhQuarter * 4 * 0.00078) +
      (cons.fuels * 4 * 0.000072) +
      (econ.sectors.manufacturing.outputValue * 0.00025 * Math.max(0.2, regClean)) -
      carbonCaptureMt
  );
  env.cumulativeCarbonMt = Math.max(0, env.cumulativeCarbonMt + (env.annualCarbonEmissionsMt - forestSinkMt) / 4);
  env.localWarmingC = clamp(env.cumulativeCarbonMt * 0.0028, 0, 4.5);

  const wasteGen = (pop / 1_000_000) * 0.18 * (1 - env.recyclingRate);
  env.wasteAccumulationMt = Math.max(0, env.wasteAccumulationMt * (1 - 0.02 - ecoTech * 0.04) + wasteGen);

  // Environmental health normalized against pristine island baselines so untouched island ≈ 95%
  const baseEnv = state.initialEnvBaselines;
  const soilRel = clamp(env.soilFertilityMean / baseEnv.soil, 0, 1.05);
  const bioRel = clamp(env.biodiversityIndex / baseEnv.bio, 0, 1.05);
  const forestRel = clamp(env.forestCoverFraction / baseEnv.forest, 0, 1.05);
  env.overallHealth = clamp(
    soilRel * 0.24 +
      bioRel * 0.24 +
      forestRel * 0.18 +
      (1 - env.airPollutionIndex / 100) * 0.17 +
      (1 - env.waterPollutionIndex / 100) * 0.17,
    0.04,
    0.99
  );

  // =========================================================================
  // 10. HUMAN DEMOGRAPHICS, BEHAVIOURAL PSYCHOLOGY & REPRESENTATIVE AGENTS
  // =========================================================================
  const demo = state.demographics;
  const totalHousingCap = state.settlements.reduce((s, st) => s + st.housingCapacity, 0);
  demo.housingCoverage = clamp(totalHousingCap / Math.max(1, pop), 0.25, 1.2);

  // Education pipeline
  const edFundingEffect = clamp((edShare / 0.18) * (1 - res.shortageRatio.electronicComponents * 0.15) * (1 + ai.adoptionByDomain.education * 0.25), 0.35, 1.45);
  demo.literacyRate = clamp(demo.literacyRate + (edFundingEffect - 0.72) * 0.004, 0.42, 0.999);
  demo.secondaryEducationShare = clamp(demo.secondaryEducationShare + (edFundingEffect - 0.78) * 0.0045, 0.25, 0.98);
  const targetStem = clamp(0.10 + edShare * 0.75 + rdShare * 0.45 + ai.adoptionByDomain.education * 0.08 - (1 - demo.literacyRate) * 0.4, 0.05, 0.46);
  demo.tertiaryStemShare = demo.tertiaryStemShare * 0.97 + targetStem * 0.03;

  // Health & Life Expectancy
  const medAdequacy = 1 - res.shortageRatio.medicalSupplies;
  const foodAdequacy = 1 - res.shortageRatio.food;
  const waterAdequacy = 1 - res.shortageRatio.freshWater;
  const hcFunding = clamp(hcShare / 0.18, 0.35, 1.5);
  const polHealthPenalty = env.airPollutionIndex * 0.0022 + env.waterPollutionIndex * 0.002;
  const targetHealth = clamp(
    0.42 +
      medAdequacy * 0.18 +
      foodAdequacy * 0.16 +
      waterAdequacy * 0.12 +
      hcFunding * 0.08 +
      (medUnlocked ? 0.06 : 0) +
      biotechLvl * 0.10 +
      ai.adoptionByDomain.healthcare * 0.05 -
      polHealthPenalty -
      pandemicIntensity * 0.18,
    0.15,
    0.99
  );
  demo.healthIndex = demo.healthIndex * 0.85 + targetHealth * 0.15;

  const targetLifeExp = clamp(
    46 +
      demo.healthIndex * 36 +
      (medUnlocked ? 4.5 : 0) +
      (isTechUnlocked(state.tech, 'modern_sanitation') ? 3.0 : 0) +
      biotechLvl * 14.5 -
      env.airPollutionIndex * 0.065 -
      env.waterPollutionIndex * 0.045 -
      res.shortageRatio.food * 24 -
      pandemicIntensity * 8,
    34,
    108
  );
  demo.lifeExpectancy = demo.lifeExpectancy * 0.9 + targetLifeExp * 0.1;

  // Update Representative Agents & Aggregate Behavioural Psychology
  let sumAmb = 0, sumFear = 0, sumGreed = 0, sumCoop = 0, sumTrib = 0, sumLon = 0, sumInnov = 0, sumHappy = 0, sumTrust = 0;
  const activeSettlements = state.settlements.filter((s) => s.tier !== 'abandoned');
  for (const ag of demo.agents) {
    ag.age += 0.25;
    if (ag.age > demo.lifeExpectancy * rng.range(0.85, 1.15)) {
      // Generational turnover of representative agent
      ag.age = rng.int(18, 24);
      ag.name = `${rng.pick(FIRST_NAMES)} ${rng.pick(LAST_NAMES)}`;
      ag.wealth = Math.max(5000, ag.wealth * 0.45);
      if (activeSettlements.length > 0) ag.settlementId = rng.pick(activeSettlements).id;
    }

    ag.employed = rng.next() > econ.unemploymentRate * (ag.education === 'tertiary' ? 0.6 : 1.15);
    ag.housed = rng.next() < demo.housingCoverage;
    const baseInc = econ.gdpPerCapita * (ag.education === 'tertiary' ? 1.45 : ag.education === 'secondary' ? 0.98 : 0.68);
    ag.income = ag.employed ? baseInc : baseInc * (0.2 + welShare * 1.4);
    ag.wealth = Math.max(0, ag.wealth + (ag.income * 0.08 - econ.inflationRate * ag.wealth * 0.15) / 4);
    ag.health = clamp(demo.healthIndex + rng.normal(0, 0.03), 0.1, 1);

    // Psychological dynamics (non-rational bounded behaviour)
    const stress =
      (ag.employed ? 0 : 0.28) +
      (ag.housed ? 0 : 0.22) +
      res.shortageRatio.food * 0.55 +
      econ.inflationRate * 0.9 +
      pandemicIntensity * 0.25;

    ag.traits.fear = clamp(ag.traits.fear * 0.88 + clamp(stress + state.politics.internalConflictRisk * 0.4, 0.05, 0.95) * 0.12, 0.05, 0.95);
    ag.traits.tribalism = clamp(ag.traits.tribalism * 0.92 + clamp(0.15 + ag.traits.fear * 0.55 + econ.giniCoefficient * 0.5, 0.08, 0.95) * 0.08, 0.08, 0.95);
    ag.traits.cooperation = clamp(ag.traits.cooperation * 0.92 + clamp(0.35 + state.politics.publicTrust * 0.5 - ag.traits.tribalism * 0.35, 0.1, 0.95) * 0.08, 0.1, 0.95);
    ag.traits.loneliness = clamp(ag.traits.loneliness * 0.92 + clamp(0.18 + ai.adoptionOverall * 0.25 + (1 - ag.traits.cooperation) * 0.35, 0.08, 0.9) * 0.08, 0.08, 0.9);
    ag.traits.ambition = clamp(ag.traits.ambition * 0.92 + clamp(0.35 + demo.socialMobility * 0.45 - ag.traits.fear * 0.25, 0.1, 0.95) * 0.08, 0.1, 0.95);
    ag.traits.innovation = clamp(ag.traits.innovation * 0.92 + clamp(0.25 + (ag.education === 'tertiary' ? 0.35 : 0.1) + state.politics.civilLiberties * 0.35, 0.1, 0.98) * 0.08, 0.1, 0.98);

    ag.happiness = clamp(
      0.32 +
        clamp(Math.log10(Math.max(5000, ag.income) / 12000) * 0.28, -0.15, 0.32) +
        ag.health * 0.22 +
        env.overallHealth * 0.12 +
        state.politics.civilLiberties * 0.10 -
        stress * 0.45 -
        ag.traits.loneliness * 0.14,
      0.08,
      0.96
    );
    ag.trustInInstitutions = clamp(
      ag.trustInInstitutions * 0.9 + (state.politics.publicTrust * 0.7 + ag.happiness * 0.3 - state.politics.corruption * 0.4) * 0.1,
      0.05,
      0.96
    );

    sumAmb += ag.traits.ambition;
    sumFear += ag.traits.fear;
    sumGreed += ag.traits.greed;
    sumCoop += ag.traits.cooperation;
    sumTrib += ag.traits.tribalism;
    sumLon += ag.traits.loneliness;
    sumInnov += ag.traits.innovation;
    sumHappy += ag.happiness;
    sumTrust += ag.trustInInstitutions;
  }

  const nAg = demo.agents.length;
  demo.happiness = sumHappy / nAg;
  demo.socialMobility = clamp(0.35 + edShare * 1.1 + (1 - econ.giniCoefficient) * 0.45 - state.politics.corruption * 0.35, 0.1, 0.95);
  demo.behaviouralIndices = {
    ambition: sumAmb / nAg,
    fear: sumFear / nAg,
    greed: sumGreed / nAg,
    cooperation: sumCoop / nAg,
    tribalism: sumTrib / nAg,
    jealousy: clamp(econ.giniCoefficient * 1.15 + ai.accessInequality * 0.35 - demo.socialMobility * 0.3, 0.05, 0.95),
    loneliness: sumLon / nAg,
    innovation: sumInnov / nAg,
    socialConflict: clamp(state.politics.protestIntensity * 0.6 + (sumTrib / nAg) * 0.4, 0, 1),
  };

  // --- Cohort-Component Demographic Step (18 five-year cohorts) ---
  // Fertility responds to housing, optimism/happiness, population policy, education, and frontier density
  const popPolicyMod =
    state.policies.populationPolicy === 'pro_natalist'
      ? 1.24
      : state.policies.populationPolicy === 'family_planning'
      ? 0.76
      : 1.0;

  // Pioneer/frontier island optimism allows high TFR while space & housing are ample, tapering as density nears 10M+
  const densitySaturation = clamp(1 - (pop / 16_000_000) * 0.45, 0.48, 1.0);
  const unempNetStress = econ.unemploymentRate * (1 - state.politics.welfareCoverage * 0.55);
  const economicSecurity = clamp(0.78 + demo.happiness * 0.48 - unempNetStress * 0.85 - res.shortageRatio.food * 1.6, 0.2, 1.3);
  const housingEffect = clamp(demo.housingCoverage, 0.5, 1.15);
  const eduTransition = 1 - demo.tertiaryStemShare * 0.24;

  // Base frontier TFR ~3.95 so a prosperous, well-housed civilization can compound toward 4M-12M over 200 years,
  // while stressed, un-housed, or crisis-ridden societies stagnate or collapse!
  const tfr = clamp(
    3.95 *
      densitySaturation *
      economicSecurity *
      housingEffect *
      eduTransition *
      popPolicyMod *
      state.modifiers.fertilityResponseMultiplier *
      (1 + (state.policies.housingPolicy === 'public_massive' ? 0.1 : 0)) *
      (1 - demo.behaviouralIndices.fear * 0.28),
    0.75,
    4.8
  );
  demo.totalFertilityRate = tfr;

  // Exact UN cohort-component fertility identity:
  // Each 5-year cohort c in [3..8] (ages 15..44) carries normalized ASFR weight summing to 1.00.
  // Annual births = sum(0.5 * cohorts[c] * (tfr * weight[c] / 5)) => exact lifetime births/woman = TFR!
  const asfrWeights = [0.06, 0.24, 0.30, 0.24, 0.12, 0.04]; // cohorts 3..8 (sum = 1.00)
  let annualBirthsExact = 0;
  for (let i = 0; i < asfrWeights.length; i++) {
    const womenInBand = 0.5 * demo.cohorts[3 + i];
    annualBirthsExact += womenInBand * ((tfr * asfrWeights[i]) / 5);
  }
  const quarterlyBirths = Math.max(0, annualBirthsExact / 4);

  // Age-specific quarterly mortality calibrated to life expectancy + acute famine/epidemic crises
  const famineMortality = res.shortageRatio.food > 0.12 ? Math.pow(res.shortageRatio.food - 0.10, 1.55) * 0.12 : 0;
  const thirstMortality = res.shortageRatio.freshWater > 0.15 ? Math.pow(res.shortageRatio.freshWater - 0.12, 1.5) * 0.14 : 0;
  const crisisMort = famineMortality + thirstMortality + pandemicIntensity * 0.0045 + state.politics.internalConflictRisk * 0.003;

  // Scale base Gompertz-Makeham age mortality curve by life expectancy relative to 80 yrs
  const leScale = Math.pow(80 / Math.max(35, demo.lifeExpectancy), 2.35);
  const baseAnnualMort = [
    0.0014, 0.00025, 0.0002, 0.00045, // 0-19
    0.00065, 0.0008, 0.0010, 0.0014,  // 20-39
    0.0022, 0.0036, 0.0058, 0.0092,   // 40-59
    0.015, 0.025, 0.044, 0.078, 0.135, 0.24, // 60-85+
  ];

  let quarterlyDeaths = 0;
  const newCohorts = new Array<number>(18).fill(0);

  for (let c = 0; c < 18; c++) {
    const qMort = clamp((baseAnnualMort[c] * leScale) / 4 + crisisMort * (c === 0 || c >= 13 ? 1.8 : 0.85), 0, 0.38);
    const deathsInCohort = demo.cohorts[c] * qMort;
    quarterlyDeaths += deathsInCohort;
    const survivors = Math.max(0, demo.cohorts[c] - deathsInCohort);
    if (c < 17) {
      // 1/20th of each 5-year cohort ages into the next cohort each quarter (5 years = 20 quarters)
      const agingOut = survivors / 20;
      newCohorts[c] += survivors - agingOut;
      newCohorts[c + 1] += agingOut;
    } else {
      newCohorts[c] += survivors;
    }
  }
  newCohorts[0] += quarterlyBirths;

  const prevPop = demo.totalPopulation;
  const nextPop = newCohorts.reduce((a, b) => a + b, 0);
  demo.cohorts = newCohorts;
  demo.totalPopulation = Math.max(0, nextPop);
  demo.annualBirths = quarterlyBirths * 4;
  demo.annualDeaths = quarterlyDeaths * 4;
  demo.birthRatePer1000 = demo.totalPopulation > 0 ? (demo.annualBirths / demo.totalPopulation) * 1000 : 0;
  demo.deathRatePer1000 = demo.totalPopulation > 0 ? (demo.annualDeaths / demo.totalPopulation) * 1000 : 0;
  demo.populationGrowthRate = prevPop > 0 ? ((demo.totalPopulation - prevPop) / prevPop) * 4 : 0;
  demo.workingAgePopulation = newCohorts.slice(3, 13).reduce((a, b) => a + b, 0);
  demo.dependencyRatio = (demo.totalPopulation - demo.workingAgePopulation) / Math.max(1, demo.workingAgePopulation);

  // =========================================================================
  // 11. GOVERNANCE, POLITICS, ELECTIONS & OBSERVER AUTONOMY
  // =========================================================================
  const pol = state.politics;

  // Institutional performance & corruption
  const govEfficiencyBase: Record<GovernanceType, number> = {
    representative_democracy: 0.78,
    technocratic_council: 0.86,
    decentralized_federation: 0.74,
    centralized_state: 0.72,
    authoritarian_autocracy: 0.56,
  };
  const corruptionDrift =
    (pol.governance === 'authoritarian_autocracy' ? 0.012 : pol.governance === 'centralized_state' ? 0.005 : -0.002) +
    (1 - pol.leader.integrity) * 0.01 -
    pol.civilLiberties * 0.008;
  pol.corruption = clamp(pol.corruption * 0.95 + clamp(pol.corruption + corruptionDrift, 0.04, 0.88) * 0.05, 0.04, 0.88);
  pol.institutionalEffectiveness = clamp(
    govEfficiencyBase[pol.governance] * 0.65 + pol.leader.competence * 0.25 + ai.adoptionByDomain.governance * 0.12 - pol.corruption * 0.35,
    0.2,
    0.98
  );

  // Trust, polarization & protests
  const performanceScore =
    demo.happiness * 0.4 +
    (1 - econ.unemploymentRate * 1.6) * 0.2 +
    (1 - Math.min(0.4, econ.inflationRate) * 1.8) * 0.15 +
    (1 - res.shortageRatio.food * 2) * 0.25;
  const targetTrust = clamp(performanceScore * 0.75 + pol.institutionalEffectiveness * 0.3 - pol.corruption * 0.45, 0.08, 0.96);
  pol.publicTrust = pol.publicTrust * 0.9 + targetTrust * 0.1;

  const targetPolarization = clamp(
    0.15 + econ.giniCoefficient * 0.65 + demo.behaviouralIndices.tribalism * 0.45 + ai.powerConcentration * 0.22 - pol.publicTrust * 0.35,
    0.08,
    0.96
  );
  pol.polarization = pol.polarization * 0.92 + targetPolarization * 0.08;

  const grievance = clamp(
    (1 - demo.happiness) * 0.5 +
      econ.unemploymentRate * 0.9 +
      res.shortageRatio.food * 1.4 +
      energy.shortageRatio * 0.8 +
      (1 - pol.publicTrust) * 0.45 -
      (pol.governance === 'authoritarian_autocracy' ? 0.15 : 0),
    0,
    1
  );
  pol.protestIntensity = clamp(pol.protestIntensity * 0.82 + grievance * pol.polarization * 0.32, 0.02, 0.98);
  pol.internalConflictRisk = clamp(pol.protestIntensity * 0.65 + (1 - pol.publicTrust) * 0.35 - pol.institutionalEffectiveness * 0.25, 0.01, 0.95);
  pol.politicalStability = clamp(1 - pol.internalConflictRisk * 0.85 - pol.polarization * 0.18, 0.05, 0.98);
  pol.welfareCoverage = clamp(welShare * 3.8 * (1 - pol.corruption * 0.4), 0.1, 0.98);

  // Civil liberties & authoritarian drift
  const targetLiberties =
    pol.governance === 'authoritarian_autocracy'
      ? 0.22
      : pol.governance === 'centralized_state'
      ? 0.54
      : pol.governance === 'technocratic_council'
      ? 0.72
      : 0.88;
  pol.civilLiberties = clamp(pol.civilLiberties * 0.94 + (targetLiberties - ai.powerConcentration * 0.14) * 0.06, 0.1, 0.96);
  pol.authoritarianDrift = clamp(
    pol.authoritarianDrift * 0.94 + (pol.internalConflictRisk * 0.5 + ai.powerConcentration * 0.35 + (1 - pol.civilLiberties) * 0.4) * 0.06,
    0.02,
    0.98
  );

  // Elections (every 4 years in electoral systems)
  pol.leader.age += 0.25;
  if (state.quarter === 1 && state.year >= pol.nextElectionYear && pol.governance !== 'authoritarian_autocracy') {
    pol.nextElectionYear = state.year + 4;
    if (pol.publicTrust < 0.55 || pol.leader.age > 72 || rng.next() < 0.38) {
      pol.leader = generateLeader(rng, state.year, pol.governance, pol.polarization);
      pushEvent(state, {
        category: 'political',
        severity: 'info',
        title: `Election: ${pol.leader.name} Takes Office`,
        cause: `Scheduled ${state.year} election with public trust at ${Math.round(pol.publicTrust * 100)}% and polarization at ${Math.round(pol.polarization * 100)}%.`,
        consequences: `${pol.leader.faction} leads policy direction for the upcoming term.`,
        recoveryMechanism: 'Regular democratic accountability and institutional reform.',
      });
    }
  } else if (pol.leader.age > 78) {
    pol.leader = generateLeader(rng, state.year, pol.governance, pol.polarization);
  }

  // Emergent Political Revolution / Institutional Reform
  if (pol.internalConflictRisk > 0.68 && rng.next() < 0.08) {
    pol.revolutionsCount += 1;
    const oldGov = pol.governance;
    if (pol.governance === 'authoritarian_autocracy' || pol.governance === 'centralized_state') {
      pol.governance = rng.next() < 0.65 ? 'representative_democracy' : 'decentralized_federation';
    } else {
      pol.governance = pol.authoritarianDrift > 0.58 ? 'authoritarian_autocracy' : 'centralized_state';
    }
    pol.leader = generateLeader(rng, state.year, pol.governance, 0.45);
    pol.protestIntensity *= 0.45;
    pol.publicTrust = clamp(pol.publicTrust + 0.14, 0.25, 0.75);
    energy.infrastructureCondition = clamp(energy.infrastructureCondition - 0.08, 0.2, 1);
    pushEvent(state, {
      category: 'political',
      severity: 'critical',
      title: `Political Upheaval: Transition to ${pol.governance.replace(/_/g, ' ')}`,
      cause: `Acute instability (${Math.round(pol.politicalStability * 100)}% stability) and widespread protests overturned the ${oldGov.replace(/_/g, ' ')} regime.`,
      consequences: 'Leadership replaced, temporary infrastructure disruption, and constitutional realignment.',
      recoveryMechanism: 'Restore food/energy security, curb corruption, and rebuild civic trust.',
    });
  } else if (pol.publicTrust > 0.72 && econ.gdpGrowthRate > 0.025 && state.quarter === 1 && rng.next() < 0.04) {
    pol.reformsPassed += 1;
    pol.corruption = Math.max(0.04, pol.corruption - 0.025);
  }

  // In Observer Mode, elected/ruling governments autonomously adapt policy slightly toward ideology & crises
  if (state.mode === 'observer' && state.quarter === 1) {
    const id = pol.leader.ideology;
    if (res.shortageRatio.food > 0.08 || energy.shortageRatio > 0.08) {
      state.policies.infrastructureBudgetShare = clamp(state.policies.infrastructureBudgetShare + 0.015, 0.12, 0.32);
    }
    if (id === 'eco_social') {
      state.policies.environmentalRegulation = clamp(state.policies.environmentalRegulation + 0.02, 0.1, 0.92);
      state.policies.energyPriority = 'renewables';
    } else if (id === 'industrial_growth') {
      state.policies.environmentalRegulation = clamp(state.policies.environmentalRegulation - 0.015, 0.12, 0.85);
      state.policies.infrastructureBudgetShare = clamp(state.policies.infrastructureBudgetShare + 0.01, 0.14, 0.32);
    } else if (id === 'technocratic') {
      state.policies.researchBudgetShare = clamp(state.policies.researchBudgetShare + 0.012, 0.08, 0.28);
      state.policies.educationBudgetShare = clamp(state.policies.educationBudgetShare + 0.008, 0.12, 0.28);
    }
    if (econ.debtToGdp > 1.05) {
      state.policies.taxRate = clamp(state.policies.taxRate + 0.01, 0.16, 0.50);
    } else if (econ.debtToGdp < 0.3 && econ.gdpGrowthRate < 0.01) {
      state.policies.taxRate = clamp(state.policies.taxRate - 0.01, 0.18, 0.48);
    }
  }

  // =========================================================================
  // 12. SETTLEMENTS, MIGRATION, HOUSING & SPATIAL WORLD SYNC
  // =========================================================================
  const prevTotalStlPop = state.settlements.reduce((s, st) => s + st.population, 0);
  const popScaleRatio = prevTotalStlPop > 0 ? demo.totalPopulation / prevTotalStlPop : 1;

  // Housing construction per quarter distributed across settlements (scales with mechanized/automated construction productivity)
  const housingBuildTotal =
    Math.max(0, (res.production.constructionMaterials * 42 + state.economy.sectors.construction.employment * 0.36 * Math.min(3.0, econ.productivityIndex))) *
    (state.policies.housingPolicy === 'public_massive' ? 1.55 : state.policies.housingPolicy === 'subsidized' ? 1.25 : 0.95) *
    (1 + arcologyLvl * 1.6) *
    (1 - res.shortageRatio.constructionMaterials * 0.65);

  // Compute attractiveness score per settlement for inter-settlement migration
  const scores = new Map<string, number>();
  let avgAttr = 0;
  for (const s of state.settlements) {
    s.population = Math.max(0, s.population * popScaleRatio);
    s.infrastructure = clamp(s.infrastructure * 0.94 + energy.infrastructureCondition * 0.06, 0.15, 0.99);
    s.localHealth = clamp(demo.healthIndex - s.localPollution * 0.003, 0.15, 0.99);
    s.localUnemployment = clamp(
      econ.unemploymentRate * (s.specialization === 'mining' && res.depletionPercent.iron > 75 ? 1.45 : s.isCapital ? 0.88 : 1.0),
      0.01,
      0.75
    );
    s.localWageIndex = clamp((1.15 - s.localUnemployment) * (s.isCapital ? 1.12 : s.specialization === 'research' ? 1.15 : 0.96), 0.55, 1.5);
    s.localHappiness = clamp(demo.happiness - s.localPollution * 0.002 + (s.housingCapacity >= s.population ? 0.04 : -0.08), 0.1, 0.98);

    const attr =
      s.localWageIndex * 0.4 +
      clamp(s.housingCapacity / Math.max(100, s.population), 0.4, 1.4) * 0.35 +
      s.localHealth * 0.25 +
      (s.isPort ? 0.12 : 0) -
      s.localPollution * 0.004;
    scores.set(s.id, attr);
    avgAttr += attr;
  }
  avgAttr /= Math.max(1, state.settlements.length);

  // Inter-settlement migration (strictly zero-sum conserving total population!)
  if (state.settlements.length > 1) {
    let totalOut = 0;
    const inflows: { s: Settlement; weight: number }[] = [];
    for (const s of state.settlements) {
      const diff = (scores.get(s.id) ?? avgAttr) - avgAttr;
      if (diff < -0.02 && s.population > 120) {
        const out = s.population * clamp(-diff * 0.045, 0, 0.035);
        s.population -= out;
        s.netMigrationLastYear = s.netMigrationLastYear * 0.75 - out;
        totalOut += out;
      } else if (diff > 0) {
        inflows.push({ s, weight: diff + 0.05 });
      }
    }
    const wSum = inflows.reduce((a, b) => a + b.weight, 0);
    if (wSum > 0 && totalOut > 0) {
      for (const item of inflows) {
        const inAmt = (totalOut * item.weight) / wSum;
        item.s.population += inAmt;
        item.s.netMigrationLastYear = item.s.netMigrationLastYear * 0.75 + inAmt;
      }
    }
  }

  // Update housing capacity, outputs, and settlement tiers
  const totalDemandShare = state.settlements.reduce((sum, s) => sum + Math.max(1000, s.population), 0);
  for (const s of state.settlements) {
    const share = Math.max(1000, s.population) / Math.max(1, totalDemandShare);
    const housingDecay = s.housingCapacity * (0.005 + floodShock * 0.02 * state.world.cells[s.cellIndex].floodRisk);
    s.housingCapacity = Math.max(500, s.housingCapacity - housingDecay + housingBuildTotal * share);
    s.housingQuality = clamp(0.45 + s.infrastructure * 0.35 + (arcologyLvl > 0.3 ? 0.18 : 0) - (s.population > s.housingCapacity ? 0.15 : 0), 0.18, 0.99);
    s.industrialOutput = econ.sectors.manufacturing.outputValue * share * (s.specialization === 'industrial' || s.isCapital ? 1.35 : 0.85);
    s.agriculturalOutput = res.production.food * share * (s.specialization === 'agricultural' ? 1.8 : 0.8);
    if (s.population > s.peakPopulation) s.peakPopulation = s.population;

    const prevTier = s.tier;
    s.tier = classifyTier(s.population, s.peakPopulation);
    if (s.tier === 'abandoned' && prevTier !== 'abandoned') {
      pushEvent(state, {
        category: 'demographic',
        severity: 'warning',
        title: `${s.name} Abandoned`,
        cause: `Out-migration, local economic contraction, or ecological damage hollowed out ${s.name} from a peak of ${Math.round(s.peakPopulation).toLocaleString()}.`,
        consequences: 'Local housing and infrastructure stand derelict.',
        recoveryMechanism: 'Future resource recovery or regional redevelopment.',
        settlementId: s.id,
      });
    }
  }

  // Periodically check organic new settlement founding & sync world cells/facilities/transport
  if (state.quarter === 1) {
    const founded = tryFoundOrganicSettlement(state, rng);
    if (founded) {
      pushEvent(state, {
        category: 'demographic',
        severity: 'info',
        title: `New Settlement Founded: ${founded.name}`,
        cause: `Pioneers migrated to exploit ${founded.specialization.replace(/_/g, ' ')} geography and relieve housing pressure.`,
        consequences: `Established road/port link and expanded island land utilization.`,
        recoveryMechanism: 'Connect to power grid and build local water/housing infrastructure.',
        settlementId: founded.id,
      });
    }
  }
  if (state.quarter === 1 || state.quarter === 3) {
    syncWorldFacilitiesAndLandUse(state);
    const transportKey = `${state.settlements.length}:${isTechUnlocked(state.tech, 'electrified_transit') ? 2 : isTechUnlocked(state.tech, 'mechanical_engineering') ? 1 : 0}:${state.settlements.filter((s) => s.tier === 'abandoned').length}`;
    if (transportKey !== state.lastTransportKey) {
      state.lastTransportKey = transportKey;
      rebuildTransportNetwork(state);
    }
  }

  // =========================================================================
  // 13. EMERGENT EVENTS, ERA CLASSIFICATION & SURVIVAL RISK
  // =========================================================================
  if (res.shortageRatio.food > 0.18) {
    pushEvent(state, {
      category: 'crisis',
      severity: 'critical',
      title: 'Island Food Shortage & Famine Risk',
      cause: `Food production (${res.production.food.toFixed(1)} kt/qtr) fell short of demand (${(pop * 0.000075).toFixed(1)} kt/qtr); reserves down to ${res.reservesDays.food.toFixed(0)} days.`,
      consequences: 'Elevated mortality, falling fertility, inflation surge, and social unrest.',
      recoveryMechanism: 'Expand fertile settlements, unlock Precision Agriculture/Haber-Bosch fertilizer, and restore soil.',
    });
  }
  if (energy.shortageRatio > 0.16) {
    pushEvent(state, {
      category: 'infrastructure',
      severity: 'critical',
      title: 'Energy Grid Crisis & Rolling Blackouts',
      cause: `Electricity generation (${energy.totalGenerationGWh.toFixed(0)} GWh) trailed demand (${energy.totalDemandGWh.toFixed(0)} GWh) by ${Math.round(energy.shortageRatio * 100)}%.`,
      consequences: 'Manufacturing throttled, water pumping slowed, and AI compute restricted.',
      recoveryMechanism: 'Increase infrastructure investment, secure fuels, or deploy nuclear/renewables + storage.',
    });
  }
  if (res.importedEquipmentHealth < 0.30 && !mechUnlocked && state.year >= 2065) {
    pushEvent(state, {
      category: 'infrastructure',
      severity: 'critical',
      title: 'The Spare Parts Cliff',
      cause: `Imported 2050 machinery degraded to ${Math.round(res.importedEquipmentHealth * 100)}% before domestic Mechanical Engineering was mastered.`,
      consequences: 'Capital depreciation outpaces replacement, squeezing agriculture, mining, and grid maintenance.',
      recoveryMechanism: 'Prioritize Metallurgy, Mechanical Engineering, and STEM education immediately.',
    });
  }
  if (econ.gdpGrowthRate > 0.045 && pol.politicalStability > 0.78 && demo.happiness > 0.74 && state.year > 2065 && rng.next() < 0.025) {
    pushEvent(state, {
      category: 'economic',
      severity: 'positive',
      title: 'Economic Golden Age',
      cause: `High productivity (×${econ.productivityIndex.toFixed(2)}), clean energy abundance, and strong civic trust aligned.`,
      consequences: 'Rapid living-standard gains, business formation, and scientific momentum.',
      recoveryMechanism: 'Guard against ecological overshoot and rising wealth concentration.',
    });
  }
  if (rng.next() < 0.006 && state.year > 2060) {
    // Emergent geological survey discovery in highland/interior cells
    const c = state.world.cells.find((cell) => cell.isLand && cell.elevation > 300 && cell.minerals.copper < 20);
    if (c) {
      c.minerals.copper += Math.round(140 * state.modifiers.resourceRichnessMultiplier);
      c.minerals.iron += Math.round(280 * state.modifiers.resourceRichnessMultiplier);
      pushEvent(state, {
        category: 'economic',
        severity: 'positive',
        title: 'Deep Mineral Vein Discovered',
        cause: `Geological survey teams mapped previously unexploited copper and iron deposits at (${c.x}, ${c.y}).`,
        consequences: 'Extends island industrial mineral horizon.',
        recoveryMechanism: 'Expand mining infrastructure and circular recycling.',
      });
    }
  }

  // Civilization Survival Risk (0..100%)
  const activeShockStress = state.activeShocks.reduce((s, sh) => s + sh.intensity * 11, 0);
  const riskRaw =
    res.shortageRatio.food * 38 +
    res.shortageRatio.freshWater * 35 +
    energy.shortageRatio * 22 +
    res.shortageRatio.medicalSupplies * 18 +
    res.shortageRatio.industrialMachinery * 16 +
    (1 - env.overallHealth) * 24 +
    pol.internalConflictRisk * 26 +
    activeShockStress +
    Math.max(0, 74 - demo.lifeExpectancy) * 0.8 +
    (demo.populationGrowthRate < -0.015 ? 20 : demo.populationGrowthRate < 0 ? 9 : 0) +
    (demo.totalPopulation < 25000 ? 35 : 0);
  state.survivalRisk = clamp(state.survivalRisk * 0.75 + clamp(riskRaw, 1, 99.5) * 0.25, 1, 99.9);

  // Era Classification
  if (demo.totalPopulation < 15000 || (state.year > 2080 && econ.gdpPerCapita < 12000 && unlockedCount < 4)) {
    state.era = 'collapse';
  } else if (isTechUnlocked(state.tech, 'fusion_energy') || isTechUnlocked(state.tech, 'arcology_urbanism')) {
    state.era = 'post_scarcity';
  } else if (isTechUnlocked(state.tech, 'applied_ai') || isTechUnlocked(state.tech, 'industrial_robotics')) {
    state.era = 'autonomous';
  } else if (isTechUnlocked(state.tech, 'domestic_computing') || isTechUnlocked(state.tech, 'semiconductor_fab')) {
    state.era = 'information';
  } else if (isTechUnlocked(state.tech, 'metallurgy') || isTechUnlocked(state.tech, 'mechanical_engineering')) {
    state.era = 'industrial';
  } else {
    state.era = 'pioneer';
  }

  // Terminal / End-of-Experiment Status Evaluation
  if (demo.totalPopulation < 500) {
    state.status = 'extinct';
    state.statusReason = `Civilization became extinct in ${state.year} following cascading systemic failure.`;
  } else if (state.tick >= TOTAL_TICKS) {
    const surpassedContemporary = econ.gdpPerCapita >= 68000 && demo.lifeExpectancy >= 84 && unlockedCount >= 14;
    if (demo.totalPopulation >= 8_000_000 && surpassedContemporary) {
      state.status = 'completed_success';
      state.statusReason = `Experiment succeeded: reached ${(demo.totalPopulation / 1_000_000).toFixed(2)}M citizens, $${Math.round(econ.gdpPerCapita).toLocaleString()} GDP/cap, and ${unlockedCount} technologies.`;
    } else if (demo.totalPopulation < 80_000 || state.era === 'collapse') {
      state.status = 'collapsed';
      state.statusReason = `Civilization survived in a collapsed/contracted state (${Math.round(demo.totalPopulation).toLocaleString()} people in 2250).`;
    } else {
      state.status = 'completed_stagnated';
      state.statusReason = `Survived 200 years (${(demo.totalPopulation / 1_000_000).toFixed(2)}M people, $${Math.round(econ.gdpPerCapita).toLocaleString()} GDP/cap) without achieving all 2250 targets.`;
    }
  }

  // Record history annually (Q1) + final tick for crisp charts without bloated memory
  if (state.quarter === 1 || state.tick === TOTAL_TICKS || state.status === 'extinct') {
    state.history.push(buildHistoryPoint(state));
  }

  // Generate grounded Historian chronicle every 10 years (or on completion/extinction)
  if ((state.quarter === 1 && state.year % 10 === 0) || state.tick === TOTAL_TICKS || state.status === 'extinct') {
    state.chronicle.push(
      generateChronicleEntry(state, {
        year: prevChronYear,
        population: prevChronPop,
        gdpPerCapita: prevChronGdp,
        techCount: prevChronTech,
        envHealth: prevChronEnv,
        governance: prevGovernance,
        leaderName: prevLeaderName,
      })
    );
  }

  // Refresh causal metric driver breakdowns annually or at terminal tick
  if (state.quarter === 1 || state.tick === TOTAL_TICKS || state.status === 'extinct') {
    state.lastDrivers = computeMetricBreakdowns(state);
  }
  state.rngState = rng.getState();
}

export function runHeadlessSimulation(
  seed: number,
  scenarioId = 'baseline_2050',
  ticks = TOTAL_TICKS,
  customModifiers?: Partial<ScenarioModifiers>
): SimulationState {
  const state = createInitialSimulation(seed, scenarioId, customModifiers);
  for (let i = 0; i < ticks; i++) {
    if (state.status === 'extinct' || state.tick >= TOTAL_TICKS) break;
    stepQuarter(state);
  }
  return state;
}

export function serializeState(state: SimulationState): string {
  return JSON.stringify(state);
}

export function deserializeState(json: string): SimulationState {
  const parsed = JSON.parse(json) as SimulationState;
  if (!parsed || typeof parsed.tick !== 'number' || !parsed.world || !Array.isArray(parsed.world.cells)) {
    throw new Error('Invalid Project Genesis save snapshot');
  }
  return parsed;
}
