import type { RNGState } from './prng';

export type ClimateZone =
  | 'ocean'
  | 'subtropical_coast'
  | 'temperate_lowland'
  | 'semi_arid'
  | 'boreal_highland'
  | 'alpine';

export type BiomeType =
  | 'deep_ocean'
  | 'coastal_water'
  | 'lake'
  | 'beach_harbour'
  | 'wetland'
  | 'fertile_plains'
  | 'grassland'
  | 'temperate_forest'
  | 'subtropical_forest'
  | 'boreal_forest'
  | 'shrubland'
  | 'highland_rock'
  | 'alpine_peak';

export type FacilityType =
  | 'solar_array'
  | 'wind_farm'
  | 'hydro_dam'
  | 'thermal_plant'
  | 'nuclear_plant'
  | 'fusion_plant'
  | 'mine_iron'
  | 'mine_copper'
  | 'mine_aluminium'
  | 'mine_silicon'
  | 'quarry_limestone'
  | 'fuel_extractor'
  | 'water_plant'
  | 'factory_heavy'
  | 'semiconductor_fab'
  | 'ai_datacenter'
  | 'port'
  | 'research_campus';

export interface MineralDeposits {
  iron: number;      // thousand tonnes remaining
  copper: number;    // thousand tonnes remaining
  aluminium: number; // thousand tonnes remaining
  silicon: number;   // thousand tonnes remaining
  limestone: number; // thousand tonnes remaining
  fuels: number;     // TJ thermal equivalent remaining
  uranium: number;   // tonnes remaining
}

export interface WorldCell {
  index: number;
  x: number;
  y: number;
  isLand: boolean;
  isCoast: boolean;
  isLake: boolean;
  isRiver: boolean;
  isHarbour: boolean;
  elevation: number;        // meters above sea level (negative for ocean depth)
  slope: number;            // 0..1 gradient magnitude
  temperature: number;      // mean annual °C
  precipitation: number;    // mm / year
  climateZone: ClimateZone;
  biome: BiomeType;
  riverFlow: number;        // m^3/s
  drainTarget: number;      // cell index of downstream neighbor, or -1
  floodRisk: number;        // 0..1
  soilFertility: number;    // 0..1 dynamic
  baseSoilFertility: number;// 0..1 natural potential
  forestCover: number;      // 0..1 dynamic
  baseForestCover: number;  // 0..1 climax vegetation
  farmland: number;         // 0..1 fraction of cell under agriculture
  urbanization: number;     // 0..1 fraction of cell built-up
  biodiversity: number;     // 0..1 dynamic
  airPollution: number;     // 0..100 local PM2.5/AQI excess
  waterPollution: number;   // 0..100 local runoff contamination
  industrialSuitability: number; // 0..1
  minerals: MineralDeposits;
  settlementId: string | null;
  facility: FacilityType | null;
  facilityHealth: number;   // 0..1
}

export interface WorldGrid {
  width: number;
  height: number;
  cellSizeKm: number; // km per cell edge
  landCellCount: number;
  landAreaKm2: number;
  cells: WorldCell[];
  landCellIndices: number[];
  mineralCellIndices: {
    iron: number[];
    copper: number[];
    aluminium: number[];
    silicon: number[];
    limestone: number[];
    fuels: number[];
    uranium: number[];
  };
  riverPaths: number[][]; // lists of cell indices for smooth river rendering
  landingCellIndex: number;
}

export type ResourceKey =
  | 'freshWater'
  | 'food'
  | 'timber'
  | 'iron'
  | 'copper'
  | 'aluminium'
  | 'silicon'
  | 'limestone'
  | 'constructionMaterials'
  | 'fertilizer'
  | 'fuels'
  | 'electricity'
  | 'industrialMachinery'
  | 'medicalSupplies'
  | 'electronicComponents';

export type ResourceMap = Record<ResourceKey, number>;

export interface ResourceFlowSummary {
  inventory: ResourceMap;
  production: ResourceMap;     // per quarter
  consumption: ResourceMap;    // per quarter
  recycled: ResourceMap;       // per quarter
  shortageRatio: ResourceMap;  // 0 = no shortage, 1 = complete deficit
  reservesDays: ResourceMap;   // days of supply at current burn rate
  depletionPercent: {
    iron: number;
    copper: number;
    aluminium: number;
    silicon: number;
    limestone: number;
    fuels: number;
    uranium: number;
  };
  importedEquipmentHealth: number; // 0..1 decaying 2050 seed kit
  importedChipsRemaining: number;  // thousand units from original 2050 cargo
}

export type SettlementTier =
  | 'outpost'
  | 'village'
  | 'town'
  | 'city'
  | 'metropolis'
  | 'arcology'
  | 'abandoned';

export type DevelopmentEra =
  | 'pioneer'        // 2050 landing & survival
  | 'industrial'     // heavy industry, steel, grid expansion
  | 'information'    // domestic computing, telecoms, fabs
  | 'autonomous'     // AI, robotics, clean energy
  | 'post_scarcity'  // advanced energy, arcologies, biotech
  | 'collapse';      // regressed / failing civilization

export interface Settlement {
  id: string;
  name: string;
  x: number;
  y: number;
  cellIndex: number;
  foundedYear: number;
  population: number;
  peakPopulation: number;
  tier: SettlementTier;
  isCapital: boolean;
  isPort: boolean;
  housingCapacity: number;
  housingQuality: number;    // 0..1
  infrastructure: number;    // 0..1 roads, grid, water pipes
  industrialOutput: number;  // index
  agriculturalOutput: number;// index
  localUnemployment: number; // 0..1
  localWageIndex: number;    // relative to 1.0
  localHappiness: number;    // 0..1
  localPollution: number;    // 0..100
  localHealth: number;       // 0..1
  specialization: 'mixed' | 'agricultural' | 'mining' | 'industrial' | 'port_trade' | 'research' | 'energy';
  netMigrationLastYear: number;
  territoryCells: number[];  // cell indices belonging to settlement hinterland
  facilities: FacilityType[];
}

export interface TransportEdge {
  id: string;
  fromId: string;
  toId: string;
  type: 'dirt_road' | 'paved_highway' | 'electric_rail' | 'sea_lane';
  path: number[];     // cell indices
  lengthKm: number;
  condition: number;  // 0..1
  tradeVolume: number;// normalized 0..100
  capacity: number;
}

export interface RepresentativeAgent {
  id: string;
  name: string;
  age: number;
  settlementId: string;
  education: 'basic' | 'secondary' | 'tertiary';
  occupation: SectorKey;
  income: number;           // annual credits
  wealth: number;           // net credits
  health: number;           // 0..1
  happiness: number;        // 0..1
  trustInInstitutions: number; // 0..1
  housed: boolean;
  employed: boolean;
  culturalIdentity: 'civic_rationalist' | 'ecological_steward' | 'frontier_pioneer' | 'traditional_communal' | 'techno_optimist';
  politicalLeaning: number; // -1 (collectivist/interventionist) to +1 (market/decentralized)
  traits: {
    ambition: number;       // 0..1
    cooperation: number;    // 0..1
    fear: number;           // 0..1
    greed: number;          // 0..1
    tribalism: number;      // 0..1
    loneliness: number;     // 0..1
    innovation: number;     // 0..1
  };
}

export interface DemographicsState {
  totalPopulation: number;
  cohorts: number[];          // 18 five-year bands: [0-4, 5-9, ..., 85+]
  annualBirths: number;
  annualDeaths: number;
  birthRatePer1000: number;
  deathRatePer1000: number;
  populationGrowthRate: number; // annual fraction (e.g. 0.021 = 2.1%)
  totalFertilityRate: number;   // children per woman
  lifeExpectancy: number;       // years
  literacyRate: number;         // 0..1
  secondaryEducationShare: number; // 0..1 of adults
  tertiaryStemShare: number;    // 0..1 of adults
  workingAgePopulation: number; // ages 15-64
  dependencyRatio: number;      // (young + elderly) / workingAge
  housingCoverage: number;      // 0..1
  socialMobility: number;       // 0..1
  happiness: number;            // 0..1
  healthIndex: number;          // 0..1
  culturalDiversity: number;    // 0..1
  behaviouralIndices: {
    ambition: number;
    fear: number;
    greed: number;
    cooperation: number;
    tribalism: number;
    jealousy: number;
    loneliness: number;
    innovation: number;
    socialConflict: number;
  };
  agents: RepresentativeAgent[];
}

export type SectorKey =
  | 'agriculture'
  | 'waterSanitation'
  | 'mining'
  | 'energy'
  | 'construction'
  | 'manufacturing'
  | 'electronics'
  | 'healthcare'
  | 'educationResearch'
  | 'servicesTransport';

export interface SectorMetrics {
  key: SectorKey;
  label: string;
  employment: number;
  labourDemand: number;
  outputValue: number;      // annual million credits
  capacityUtilization: number; // 0..1
  productivity: number;     // index (2050 = 1.0)
  automationShare: number;  // 0..1
  limitingFactor: 'labour' | 'energy' | 'materials' | 'machinery' | 'electronics' | 'demand' | 'none';
}

export interface EconomyState {
  gdp: number;               // million real credits / year
  gdpPerCapita: number;      // real credits / person / year
  gdpGrowthRate: number;     // annual fraction
  inflationRate: number;     // annual fraction
  currencyStability: number; // 0..1
  unemploymentRate: number;  // 0..1
  automationUnemploymentShare: number; // fraction of unemployment driven by AI/robotics
  giniCoefficient: number;   // 0..1
  taxRevenue: number;        // million credits / year
  governmentSpending: number;// million credits / year
  fiscalBalance: number;     // million credits / year
  governmentDebt: number;    // million credits
  debtToGdp: number;         // ratio
  privateInvestment: number; // million credits / year
  capitalStock: number;      // real index / million credits
  productivityIndex: number; // 2050 = 1.0
  businessFormationRate: number; // annual %
  businessFailureRate: number;   // annual %
  tradeVolume: number;       // internal inter-settlement trade million credits
  inRecession: boolean;
  recessionQuarters: number;
  sectors: Record<SectorKey, SectorMetrics>;
}

export type EnergySourceKey = 'solar' | 'wind' | 'hydro' | 'thermal' | 'nuclear' | 'fusion';

export interface EnergySourceState {
  capacityMW: number;
  generationGWhQuarter: number;
  capacityFactor: number;
  condition: number;         // 0..1 equipment health
  maintenanceBacklog: number;// 0..1
  unlocked: boolean;
}

export interface EnergyState {
  sources: Record<EnergySourceKey, EnergySourceState>;
  totalCapacityMW: number;
  totalGenerationGWh: number;  // per quarter
  totalDemandGWh: number;      // per quarter
  storageCapacityGWh: number;
  storedGWh: number;
  gridReliability: number;     // 0..1
  shortageRatio: number;       // 0..1
  infrastructureCondition: number; // 0..1 overall island infra
  carbonIntensity: number;     // g CO2 / kWh
}

export interface TechNode {
  id: string;
  name: string;
  domain: string;
  tier: 1 | 2 | 3 | 4 | 5;
  prerequisites: string[];
  progress: number;          // 0..1
  mastery: number;           // 0..1 (can regress below 1 if industrial/STEM base collapses)
  unlocked: boolean;
  unlockedYear: number | null;
  regressed: boolean;
  researchCost: number;      // abstract research-person-year equivalent
  minStemWorkers: number;
  minEnergyGWh: number;
  minMachinery: number;
  minElectronics: number;
  requiredMaterials: Partial<ResourceMap>;
  description: string;
  scientificBasis: string;
  blockerReason: string | null;
}

export interface AIState {
  computeCapacityTFlops: number;     // effective TFLOPS
  importedComputeShare: number;      // 0..1 how much relies on aging 2050 hardware
  domesticComputeCapacity: number;
  energyDemandGWh: number;           // quarterly electricity consumed by AI
  adoptionOverall: number;           // 0..1
  adoptionByDomain: {
    science: number;
    manufacturing: number;
    agriculture: number;
    healthcare: number;
    education: number;
    infrastructure: number;
    governance: number;
    autonomousBusiness: number;
  };
  productivityBoost: number;         // multiplier e.g. 1.0..2.5
  labourDisplacementRate: number;    // annual fraction of routine jobs displaced
  powerConcentration: number;        // 0..1
  infrastructureDependencyRisk: number; // 0..1
  accessInequality: number;          // 0..1
}

export type GovernanceType =
  | 'representative_democracy'
  | 'technocratic_council'
  | 'decentralized_federation'
  | 'centralized_state'
  | 'authoritarian_autocracy';

export interface PoliticalLeader {
  name: string;
  age: number;
  faction: string;
  competence: number;        // 0..1
  integrity: number;         // 0..1
  ideology: 'pragmatic' | 'eco_social' | 'industrial_growth' | 'technocratic' | 'nationalist_authoritarian';
  termStartYear: number;
}

export interface PoliticsState {
  governance: GovernanceType;
  leader: PoliticalLeader;
  nextElectionYear: number;
  publicTrust: number;       // 0..1
  corruption: number;        // 0..1
  institutionalEffectiveness: number; // 0..1
  civilLiberties: number;    // 0..1
  polarization: number;      // 0..1
  protestIntensity: number;  // 0..1
  internalConflictRisk: number; // 0..1
  politicalStability: number;// 0..1
  authoritarianDrift: number;// 0..1
  welfareCoverage: number;   // 0..1
  reformsPassed: number;
  revolutionsCount: number;
}

export interface EnvironmentState {
  overallHealth: number;       // 0..1
  soilFertilityMean: number;   // 0..1
  freshwaterAvailability: number; // 0..1 relative to baseline
  airPollutionIndex: number;   // 0..100
  waterPollutionIndex: number; // 0..100
  annualCarbonEmissionsMt: number; // Mt CO2/yr
  cumulativeCarbonMt: number;
  localWarmingC: number;       // °C above 2050 baseline
  biodiversityIndex: number;   // 0..1
  forestCoverFraction: number; // 0..1 of land area
  wasteAccumulationMt: number; // accumulated unrecycled waste
  recyclingRate: number;       // 0..1
  weatherAnomaly: number;      // -1 (severe drought) to +1 (extreme wet/flood)
  cropYieldWeatherFactor: number; // ~0.5..1.2
  ecosystemRegenerationRate: number;
}

export interface PolicySettings {
  taxRate: number;                  // 0.10 .. 0.60
  educationBudgetShare: number;     // 0.05 .. 0.35 of gov spending
  healthcareBudgetShare: number;    // 0.05 .. 0.35
  researchBudgetShare: number;      // 0.02 .. 0.30
  infrastructureBudgetShare: number;// 0.05 .. 0.35
  welfareBudgetShare: number;       // 0.05 .. 0.35
  energyPriority: 'balanced' | 'renewables' | 'fossil_bridge' | 'nuclear_push';
  environmentalRegulation: number;  // 0 .. 1
  housingPolicy: 'market' | 'subsidized' | 'public_massive';
  automationPolicy: 'unrestricted' | 'retraining_ubi' | 'regulated_slow';
  populationPolicy: 'neutral' | 'pro_natalist' | 'family_planning';
  governanceOverride: GovernanceType | null;
}

export type ShockType =
  | 'drought_crop_failure'
  | 'pandemic_outbreak'
  | 'mineral_shortage'
  | 'grid_cyber_solar_storm'
  | 'severe_flood'
  | 'ai_disruption_wave';

export interface SimEvent {
  id: string;
  tick: number;
  year: number;
  quarter: number;
  category: 'economic' | 'demographic' | 'environmental' | 'political' | 'technological' | 'infrastructure' | 'cultural' | 'crisis';
  severity: 'info' | 'positive' | 'warning' | 'critical';
  title: string;
  cause: string;
  consequences: string;
  recoveryMechanism: string;
  settlementId?: string;
}

export interface ChronicleEntry {
  id: string;
  yearRange: string;
  year: number;
  headline: string;
  era: DevelopmentEra;
  narrative: string;
  keyStats: {
    population: number;
    gdpPerCapita: number;
    lifeExpectancy: number;
    envHealth: number;
    techCount: number;
  };
}

export interface MetricDriver {
  factor: string;
  impact: number; // signed contribution or percentage
  unit: string;
  direction: 'positive' | 'negative' | 'neutral';
  detail: string;
}

export interface MetricBreakdown {
  metricId: string;
  title: string;
  currentValueFormatted: string;
  summary: string;
  drivers: MetricDriver[];
  affectedSettlements?: { name: string; value: string }[];
}

export interface HistoryPoint {
  year: number;
  quarter: number;
  population: number;
  births: number;
  deaths: number;
  gdp: number;
  gdpPerCapita: number;
  inflation: number;
  unemployment: number;
  gini: number;
  debtToGdp: number;
  lifeExpectancy: number;
  literacy: number;
  happiness: number;
  stability: number;
  foodReservesDays: number;
  waterReservesDays: number;
  energyGenerationGWh: number;
  energyDemandGWh: number;
  industrialOutput: number;
  techUnlocked: number;
  aiAdoption: number;
  envHealth: number;
  infraCondition: number;
  survivalRisk: number;
  forestCover: number;
  carbonEmissions: number;
}

export interface ScenarioModifiers {
  id: string;
  name: string;
  description: string;
  resourceRichnessMultiplier: number; // 0.4 .. 2.0
  researchEfficiencyMultiplier: number; // 0.5 .. 1.8
  envRegenerationMultiplier: number; // 0.5 .. 1.8
  equipmentDurabilityMultiplier: number; // 0.5 .. 1.8
  fertilityResponseMultiplier: number; // 0.7 .. 1.4
  initialTrustMultiplier: number; // 0.5 .. 1.4
  initialGovernance: GovernanceType;
  initialPolicyOverrides?: Partial<PolicySettings>;
}

export interface Checkpoint {
  id: string;
  label: string;
  year: number;
  quarter: number;
  branchName: string;
  parentBranchId: string | null;
  population: number;
  gdpPerCapita: number;
  stateJson: string; // complete serialized SimulationState (excluding history checkpoints to prevent nesting blowup)
}

export interface SimulationState {
  seed: number;
  scenarioId: string;
  scenarioName: string;
  modifiers: ScenarioModifiers;
  mode: 'observer' | 'intervention';
  tick: number;            // 0 = 2050 Q1, 800 = 2250 Q1
  year: number;            // 2050 .. 2250
  quarter: number;         // 1 .. 4
  era: DevelopmentEra;
  status: 'running' | 'completed_success' | 'completed_stagnated' | 'collapsed' | 'extinct';
  statusReason: string;
  survivalRisk: number;    // 0..100%
  rngState: RNGState;
  world: WorldGrid;
  demographics: DemographicsState;
  resources: ResourceFlowSummary;
  economy: EconomyState;
  energy: EnergyState;
  tech: TechNode[];
  ai: AIState;
  politics: PoliticsState;
  environment: EnvironmentState;
  policies: PolicySettings;
  settlements: Settlement[];
  transportEdges: TransportEdge[];
  events: SimEvent[];
  chronicle: ChronicleEntry[];
  history: HistoryPoint[];
  activeShocks: { type: ShockType; remainingQuarters: number; intensity: number }[];
  lastDrivers: Record<string, MetricBreakdown>;
  initialMineralTotals: {
    iron: number;
    copper: number;
    aluminium: number;
    silicon: number;
    limestone: number;
    fuels: number;
    uranium: number;
  };
  initialEnvBaselines: {
    forest: number;
    soil: number;
    bio: number;
  };
  lastTransportKey: string;
  nextSettlementSeq: number;
  nextEventSeq: number;
  branchId: string;
  branchName: string;
}

export type MapOverlayMode =
  | 'living_world'
  | 'population'
  | 'economy'
  | 'agriculture'
  | 'minerals'
  | 'pollution'
  | 'energy'
  | 'elevation'
  | 'climate_flood';
