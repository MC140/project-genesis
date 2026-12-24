import React, { useState } from 'react';
import {
  Activity,
  BarChart3,
  BookMarked,
  Cpu,
  MapPin,
  X,
} from 'lucide-react';
import { CityViewCanvas } from '../renderer/CityViewCanvas';
import type { ResourceKey, Settlement, SimulationState } from '../sim/types';
import { DemographicPyramid, MultiLineChart } from './SvgCharts';

export type RightTab = 'intel' | 'charts' | 'tech' | 'chronicle' | 'inspect';

interface RightPanelProps {
  state: SimulationState;
  activeTab: RightTab;
  onTabChange: (tab: RightTab) => void;
  selectedMetricId: string | null;
  onSelectMetric: (metricId: string | null) => void;
  selectedSettlementId: string | null;
  selectedCellIndex: number | null;
  onSelectSettlement: (id: string) => void;
  isDark: boolean;
}

function fmtPop(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 10_000) return `${(n / 1_000).toFixed(1)}k`;
  return Math.round(n).toLocaleString();
}

function fmtMoney(m: number): string {
  if (m >= 1_000_000) return `$${(m / 1_000_000).toFixed(2)}T`;
  if (m >= 1_000) return `$${(m / 1_000).toFixed(1)}B`;
  return `$${m.toFixed(0)}M`;
}

const RESOURCE_LABELS: Record<ResourceKey, { label: string; unit: string }> = {
  freshWater: { label: 'Fresh Water', unit: 'Mm³' },
  food: { label: 'Food', unit: 'kt' },
  timber: { label: 'Timber', unit: 'km³' },
  iron: { label: 'Iron', unit: 'kt' },
  copper: { label: 'Copper', unit: 'kt' },
  aluminium: { label: 'Aluminium', unit: 'kt' },
  silicon: { label: 'Silicon', unit: 'kt' },
  limestone: { label: 'Limestone', unit: 'kt' },
  constructionMaterials: { label: 'Construction Mat.', unit: 'kt' },
  fertilizer: { label: 'Fertilizer', unit: 'kt' },
  fuels: { label: 'Fuels', unit: 'TJ' },
  electricity: { label: 'Electricity (Stor.)', unit: 'GWh' },
  industrialMachinery: { label: 'Machinery', unit: 'units' },
  medicalSupplies: { label: 'Medical Supplies', unit: 'k-u' },
  electronicComponents: { label: 'Electronics', unit: 'k-u' },
};

export const RightPanel: React.FC<RightPanelProps> = ({
  state,
  activeTab,
  onTabChange,
  selectedMetricId,
  onSelectMetric,
  selectedSettlementId,
  selectedCellIndex,
  onSelectSettlement,
  isDark,
}) => {
  const [chronicleSub, setChronicleSub] = useState<'chronicle' | 'events'>('chronicle');
  const [techTierFilter, setTechTierFilter] = useState<number>(0);

  const { demographics, economy, energy, resources, environment, politics, ai } = state;
  const driverBreakdown = selectedMetricId ? state.lastDrivers[selectedMetricId] ?? null : null;
  const years = state.history.map((h) => h.year);

  const selectedSettlement: Settlement | null =
    (selectedSettlementId ? state.settlements.find((s) => s.id === selectedSettlementId) : null) ??
    state.settlements[0] ??
    null;

  const selectedCell = selectedCellIndex !== null ? state.world.cells[selectedCellIndex] : null;
  const unlockedTechCount = state.tech.filter((t) => t.unlocked).length;

  const kpiCards: { id: string; driverKey: string; label: string; value: string; sub: string; tone?: 'good' | 'warn' | 'crit' }[] = [
    {
      id: 'population',
      driverKey: 'population',
      label: 'Population',
      value: fmtPop(demographics.totalPopulation),
      sub: `${demographics.populationGrowthRate >= 0 ? '+' : ''}${(demographics.populationGrowthRate * 100).toFixed(2)}%/yr · TFR ${demographics.totalFertilityRate.toFixed(2)}`,
      tone: demographics.populationGrowthRate >= 0.01 ? 'good' : demographics.populationGrowthRate < 0 ? 'crit' : 'warn',
    },
    {
      id: 'births_deaths',
      driverKey: 'population',
      label: 'Births / Deaths',
      value: `${demographics.birthRatePer1000.toFixed(1)} / ${demographics.deathRatePer1000.toFixed(1)}`,
      sub: `per 1,000 · +${fmtPop(demographics.annualBirths)} / -${fmtPop(demographics.annualDeaths)}`,
    },
    {
      id: 'gdp',
      driverKey: 'gdp',
      label: 'GDP / Capita',
      value: `$${Math.round(economy.gdpPerCapita).toLocaleString()}`,
      sub: `Total ${fmtMoney(economy.gdp)} (${economy.gdpGrowthRate >= 0 ? '+' : ''}${(economy.gdpGrowthRate * 100).toFixed(1)}%)`,
      tone: economy.inRecession ? 'crit' : economy.gdpPerCapita > 65000 ? 'good' : undefined,
    },
    {
      id: 'unemployment',
      driverKey: 'unemployment',
      label: 'Unemployment',
      value: `${(economy.unemploymentRate * 100).toFixed(1)}%`,
      sub: `AI share ${Math.round(economy.automationUnemploymentShare * 100)}% · Gini ${economy.giniCoefficient.toFixed(2)}`,
      tone: economy.unemploymentRate > 0.14 ? 'crit' : economy.unemploymentRate > 0.08 ? 'warn' : 'good',
    },
    {
      id: 'inflation',
      driverKey: 'inflation',
      label: 'Inflation & Debt',
      value: `${(economy.inflationRate * 100).toFixed(1)}%`,
      sub: `Debt/GDP ${(economy.debtToGdp * 100).toFixed(0)}% · Curr ${Math.round(economy.currencyStability * 100)}%`,
      tone: economy.inflationRate > 0.1 ? 'crit' : economy.inflationRate > 0.05 ? 'warn' : 'good',
    },
    {
      id: 'lifeExpectancy',
      driverKey: 'lifeExpectancy',
      label: 'Life Expectancy',
      value: `${demographics.lifeExpectancy.toFixed(1)} yrs`,
      sub: `Literacy ${(demographics.literacyRate * 100).toFixed(1)}% · STEM ${(demographics.tertiaryStemShare * 100).toFixed(0)}%`,
      tone: demographics.lifeExpectancy >= 82 ? 'good' : demographics.lifeExpectancy < 68 ? 'crit' : undefined,
    },
    {
      id: 'stability',
      driverKey: 'stability',
      label: 'Stability & Trust',
      value: `${Math.round(politics.politicalStability * 100)}%`,
      sub: `Trust ${Math.round(politics.publicTrust * 100)}% · Happy ${Math.round(demographics.happiness * 100)}%`,
      tone: politics.politicalStability > 0.7 ? 'good' : politics.politicalStability < 0.45 ? 'crit' : 'warn',
    },
    {
      id: 'food_water',
      driverKey: 'population',
      label: 'Food / Water Res.',
      value: `${resources.reservesDays.food.toFixed(0)}d / ${resources.reservesDays.freshWater.toFixed(0)}d`,
      sub: `Deficit F:${Math.round(resources.shortageRatio.food * 100)}% W:${Math.round(resources.shortageRatio.freshWater * 100)}%`,
      tone: resources.shortageRatio.food > 0.08 || resources.shortageRatio.freshWater > 0.08 ? 'crit' : 'good',
    },
    {
      id: 'energy',
      driverKey: 'energy',
      label: 'Energy Balance',
      value: `${energy.totalGenerationGWh.toFixed(0)} / ${energy.totalDemandGWh.toFixed(0)}`,
      sub: `GWh/qtr · ${Math.round(energy.totalCapacityMW)} MW · Infra ${Math.round(energy.infrastructureCondition * 100)}%`,
      tone: energy.shortageRatio > 0.08 ? 'crit' : energy.shortageRatio > 0.02 ? 'warn' : 'good',
    },
    {
      id: 'ai',
      driverKey: 'ai',
      label: 'Tech & AI',
      value: `${unlockedTechCount}/24 · ${Math.round(ai.adoptionOverall * 100)}% AI`,
      sub: `${ai.computeCapacityTFlops.toFixed(0)} TFLOPS · Prod ×${ai.productivityBoost.toFixed(2)}`,
    },
    {
      id: 'environment',
      driverKey: 'environment',
      label: 'Env. Health',
      value: `${Math.round(environment.overallHealth * 100)}%`,
      sub: `Forest ${Math.round(environment.forestCoverFraction * 100)}% · +${environment.localWarmingC.toFixed(2)}°C`,
      tone: environment.overallHealth > 0.7 ? 'good' : environment.overallHealth < 0.48 ? 'crit' : 'warn',
    },
    {
      id: 'survivalRisk',
      driverKey: 'survivalRisk',
      label: 'Survival Risk',
      value: `${state.survivalRisk.toFixed(1)}%`,
      sub: `2050 Gear ${Math.round(resources.importedEquipmentHealth * 100)}% · ${state.settlements.filter((s) => s.tier !== 'abandoned').length} towns`,
      tone: state.survivalRisk > 45 ? 'crit' : state.survivalRisk > 25 ? 'warn' : 'good',
    },
  ];

  return (
    <div className="side-panel right">
      <div className="panel-tabs">
        <button id="right-tab-intel" className={`panel-tab ${activeTab === 'intel' ? 'active' : ''}`} onClick={() => onTabChange('intel')}>
          <Activity size={12} /> Intel
        </button>
        <button id="right-tab-charts" className={`panel-tab ${activeTab === 'charts' ? 'active' : ''}`} onClick={() => onTabChange('charts')}>
          <BarChart3 size={12} /> Data
        </button>
        <button id="right-tab-tech" className={`panel-tab ${activeTab === 'tech' ? 'active' : ''}`} onClick={() => onTabChange('tech')}>
          <Cpu size={12} /> Tech/AI
        </button>
        <button id="right-tab-chronicle" className={`panel-tab ${activeTab === 'chronicle' ? 'active' : ''}`} onClick={() => onTabChange('chronicle')}>
          <BookMarked size={12} /> History
        </button>
        <button id="right-tab-inspect" className={`panel-tab ${activeTab === 'inspect' ? 'active' : ''}`} onClick={() => onTabChange('inspect')}>
          <MapPin size={12} /> Inspect
        </button>
      </div>

      <div className="panel-scroll">
        {activeTab === 'intel' && (
          <>
            {driverBreakdown && (
              <div className="driver-box" id="metric-driver-panel">
                <div className="section-header">
                  <div>
                    <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--accent-primary)' }}>{driverBreakdown.title}</div>
                    <div className="mono" style={{ fontSize: 13, fontWeight: 600 }}>{driverBreakdown.currentValueFormatted}</div>
                  </div>
                  <button className="btn btn-icon btn-sm" onClick={() => onSelectMetric(null)} aria-label="Close driver panel">
                    <X size={12} />
                  </button>
                </div>
                <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>{driverBreakdown.summary}</div>
                {driverBreakdown.drivers.map((d) => (
                  <div key={d.factor} className="driver-row">
                    <div className="driver-row-top">
                      <span>{d.factor}</span>
                      <span className={`mono ${d.direction === 'positive' ? 'good' : d.direction === 'negative' ? 'crit' : ''}`}>
                        {d.impact}{d.unit.startsWith('%') ? d.unit : ` ${d.unit}`}
                      </span>
                    </div>
                    <div className="driver-detail">{d.detail}</div>
                  </div>
                ))}
                {driverBreakdown.affectedSettlements && driverBreakdown.affectedSettlements.length > 0 && (
                  <div style={{ paddingTop: 6, borderTop: '1px solid var(--border-subtle)', fontSize: 11 }}>
                    <span className="muted">Key Regions: </span>
                    {driverBreakdown.affectedSettlements.map((s) => `${s.name} (${s.value})`).join(' · ')}
                  </div>
                )}
              </div>
            )}

            <div className="section-block">
              <div className="section-header">
                <h2 className="section-title">Live Telemetry (Click Metric for Drivers)</h2>
              </div>
              <div className="kpi-grid">
                {kpiCards.map((card) => (
                  <button
                    key={card.id}
                    id={`kpi-${card.id}`}
                    className={`kpi-tile ${selectedMetricId === card.driverKey ? 'selected' : ''}`}
                    onClick={() => onSelectMetric(card.driverKey)}
                  >
                    <span className="kpi-tile-label">{card.label}</span>
                    <span className={`kpi-tile-value ${card.tone ?? ''}`}>{card.value}</span>
                    <span className="kpi-tile-sub">{card.sub}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="section-block">
              <h2 className="section-title">Governance & Society</h2>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, fontSize: 11.5 }}>
                <div>
                  <span className="muted">Regime: </span>
                  <strong>{politics.governance.replace(/_/g, ' ')}</strong>
                </div>
                <div>
                  <span className="muted">Leader: </span>
                  <strong>{politics.leader.name}</strong>
                </div>
                <div>
                  <span className="muted">Civil Liberties: </span>
                  <span className="mono">{Math.round(politics.civilLiberties * 100)}%</span>
                </div>
                <div>
                  <span className="muted">Corruption: </span>
                  <span className="mono">{Math.round(politics.corruption * 100)}%</span>
                </div>
                <div>
                  <span className="muted">Polarization: </span>
                  <span className="mono">{Math.round(politics.polarization * 100)}%</span>
                </div>
                <div>
                  <span className="muted">Protests: </span>
                  <span className="mono">{Math.round(politics.protestIntensity * 100)}%</span>
                </div>
              </div>
            </div>

            <div className="section-block">
              <h2 className="section-title">10-Sector Input-Output Economy</h2>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Sector</th>
                    <th>Jobs</th>
                    <th>Util.</th>
                    <th>Bottleneck</th>
                  </tr>
                </thead>
                <tbody>
                  {Object.values(economy.sectors).map((sec) => (
                    <tr key={sec.key}>
                      <td>{sec.label.split(' ')[0]}</td>
                      <td className="mono">{fmtPop(sec.employment)}</td>
                      <td className="mono">{Math.round(sec.capacityUtilization * 100)}%</td>
                      <td className={sec.limitingFactor === 'none' ? 'good' : 'warn'}>{sec.limitingFactor}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}

        {activeTab === 'charts' && (
          <>
            <div className="section-block">
              <h2 className="section-title">Historical Trajectories (2050–{state.year})</h2>
              <MultiLineChart
                title="Population (Millions)"
                years={years}
                series={[{ label: 'Pop', color: '#e0a441', values: state.history.map((h) => h.population / 1e6) }]}
                formatValue={(v) => `${v.toFixed(2)}M`}
              />
              <MultiLineChart
                title="GDP per Capita ($k)"
                years={years}
                series={[{ label: 'GDP/c', color: '#43b5ab', values: state.history.map((h) => h.gdpPerCapita / 1000) }]}
                formatValue={(v) => `$${v.toFixed(0)}k`}
              />
              <MultiLineChart
                title="Energy Supply vs Demand (GWh/qtr)"
                years={years}
                series={[
                  { label: 'Gen', color: '#45b87c', values: state.history.map((h) => h.energyGenerationGWh) },
                  { label: 'Demand', color: '#e05a4f', values: state.history.map((h) => h.energyDemandGWh) },
                ]}
                formatValue={(v) => `${v.toFixed(0)}`}
              />
              <MultiLineChart
                title="Env. Health & Forest Cover (%)"
                years={years}
                series={[
                  { label: 'Env', color: '#45b87c', values: state.history.map((h) => h.envHealth * 100) },
                  { label: 'Forest', color: '#4ea8de', values: state.history.map((h) => h.forestCover * 100) },
                  { label: 'Risk', color: '#e05a4f', values: state.history.map((h) => h.survivalRisk) },
                ]}
                formatValue={(v) => `${v.toFixed(0)}%`}
              />
            </div>

            <div className="section-block">
              <div className="section-header">
                <h2 className="section-title">Demographic Age Pyramid</h2>
                <span className="mono muted" style={{ fontSize: 10 }}>Dep. Ratio {demographics.dependencyRatio.toFixed(2)}</span>
              </div>
              <DemographicPyramid cohorts={demographics.cohorts} />
            </div>

            <div className="section-block">
              <div className="section-header">
                <h2 className="section-title">Physical Resources & Conservation</h2>
                <span className="mono muted" style={{ fontSize: 10 }}>Recycled {Math.round(environment.recyclingRate * 100)}%</span>
              </div>
              <div style={{ fontSize: 11, color: 'var(--text-secondary)', display: 'flex', justifyContent: 'space-between' }}>
                <span>2050 Imported Gear: <strong className="mono">{Math.round(resources.importedEquipmentHealth * 100)}%</strong></span>
                <span>2050 Chips: <strong className="mono">{resources.importedChipsRemaining.toFixed(0)}k</strong></span>
              </div>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Resource</th>
                    <th>Stock</th>
                    <th>Prod/Cons</th>
                    <th>Deficit</th>
                  </tr>
                </thead>
                <tbody>
                  {(Object.keys(RESOURCE_LABELS) as ResourceKey[]).map((k) => {
                    const meta = RESOURCE_LABELS[k];
                    const sh = resources.shortageRatio[k];
                    return (
                      <tr key={k}>
                        <td>{meta.label}</td>
                        <td className="mono">{resources.inventory[k].toFixed(0)} {meta.unit}</td>
                        <td className="mono">
                          {resources.production[k].toFixed(0)}/{resources.consumption[k].toFixed(0)}
                        </td>
                        <td className={`mono ${sh > 0.12 ? 'crit' : sh > 0.02 ? 'warn' : 'good'}`}>
                          {Math.round(sh * 100)}%
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="section-block">
              <h2 className="section-title">Behavioural Psychology & Sample Citizens</h2>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 5 }}>
                {(Object.entries(demographics.behaviouralIndices) as [string, number][]).map(([k, v]) => (
                  <div key={k} style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10.5 }}>
                      <span style={{ textTransform: 'capitalize' }}>{k.replace(/([A-Z])/g, ' $1')}</span>
                      <span className="mono">{Math.round(v * 100)}%</span>
                    </div>
                    <div className="bar-track">
                      <div
                        className="bar-fill"
                        style={{
                          width: `${Math.round(v * 100)}%`,
                          background: k === 'fear' || k === 'tribalism' || k === 'socialConflict' || k === 'loneliness' ? 'var(--status-crit)' : 'var(--accent-secondary)',
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
              <div style={{ fontSize: 10.5, color: 'var(--text-secondary)', marginTop: 4 }}>
                Sample Representative Agents (60 tracked):
              </div>
              {demographics.agents.slice(0, 4).map((ag) => (
                <div key={ag.id} style={{ fontSize: 10.5, padding: '4px 6px', background: 'var(--bg-elevated)', borderRadius: 4, border: '1px solid var(--border-subtle)' }}>
                  <strong>{ag.name}</strong> (Age {Math.floor(ag.age)}, {ag.education}) · {ag.occupation} ·{' '}
                  <span className="mono">${Math.round(ag.income).toLocaleString()}</span> · Happy {Math.round(ag.happiness * 100)}%
                </div>
              ))}
            </div>
          </>
        )}

        {activeTab === 'tech' && (
          <>
            <div className="section-block">
              <div className="section-header">
                <h2 className="section-title">Artificial Intelligence & Compute</h2>
                <span className="mono" style={{ fontSize: 11 }}>{ai.computeCapacityTFlops.toFixed(0)} TFLOPS</span>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, fontSize: 11 }}>
                <div>Imported Silicon: <strong className="mono">{Math.round(ai.importedComputeShare * 100)}%</strong></div>
                <div>Energy Draw: <strong className="mono">{ai.energyDemandGWh.toFixed(1)} GWh</strong></div>
                <div>Prod. Boost: <strong className="mono good">×{ai.productivityBoost.toFixed(2)}</strong></div>
                <div>Power Conc.: <strong className={`mono ${ai.powerConcentration > 0.55 ? 'crit' : ''}`}>{Math.round(ai.powerConcentration * 100)}%</strong></div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 5 }}>
                {(Object.entries(ai.adoptionByDomain) as [string, number][]).map(([dom, val]) => (
                  <div key={dom} style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10 }}>
                      <span style={{ textTransform: 'capitalize' }}>{dom.replace(/([A-Z])/g, ' $1')}</span>
                      <span className="mono">{Math.round(val * 100)}%</span>
                    </div>
                    <div className="bar-track">
                      <div className="bar-fill" style={{ width: `${Math.round(val * 100)}%`, background: 'var(--accent-primary)' }} />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="section-block">
              <div className="section-header">
                <h2 className="section-title">Technology Dependency Tree ({unlockedTechCount}/{state.tech.length})</h2>
              </div>
              <div className="segmented" style={{ width: '100%' }}>
                {[0, 1, 2, 3, 4, 5].map((tier) => (
                  <button
                    key={tier}
                    style={{ flex: 1 }}
                    className={techTierFilter === tier ? 'active' : ''}
                    onClick={() => setTechTierFilter(tier)}
                  >
                    {tier === 0 ? 'All' : `T${tier}`}
                  </button>
                ))}
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {state.tech
                  .filter((t) => techTierFilter === 0 || t.tier === techTierFilter)
                  .map((t) => (
                    <div key={t.id} className={`tech-item ${t.regressed ? 'regressed' : t.unlocked ? 'unlocked' : ''}`}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                        <strong style={{ fontSize: 11.5 }}>{t.name}</strong>
                        <span className="mono muted" style={{ fontSize: 10 }}>
                          T{t.tier} · {t.regressed ? 'REGRESSED' : t.unlocked ? `${t.unlockedYear} (${Math.round(t.mastery * 100)}%)` : `${Math.round(t.progress * 100)}%`}
                        </span>
                      </div>
                      <div className="bar-track">
                        <div
                          className="bar-fill"
                          style={{
                            width: `${Math.round((t.unlocked ? t.mastery : t.progress) * 100)}%`,
                            background: t.regressed ? 'var(--status-crit)' : t.unlocked ? 'var(--status-good)' : 'var(--accent-primary)',
                          }}
                        />
                      </div>
                      <div style={{ fontSize: 10.5, color: 'var(--text-secondary)' }}>{t.description}</div>
                      {t.prerequisites.length > 0 && (
                        <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>
                          Prereqs: {t.prerequisites.join(', ')}
                        </div>
                      )}
                      {!t.unlocked && t.blockerReason && (
                        <div style={{ fontSize: 10, color: 'var(--status-warn)' }}>Blocker: {t.blockerReason}</div>
                      )}
                    </div>
                  ))}
              </div>
            </div>
          </>
        )}

        {activeTab === 'chronicle' && (
          <>
            <div className="segmented" style={{ width: '100%' }}>
              <button style={{ flex: 1 }} className={chronicleSub === 'chronicle' ? 'active' : ''} onClick={() => setChronicleSub('chronicle')}>
                Historian Chronicle ({state.chronicle.length})
              </button>
              <button style={{ flex: 1 }} className={chronicleSub === 'events' ? 'active' : ''} onClick={() => setChronicleSub('events')}>
                Emergent Events ({state.events.length})
              </button>
            </div>

            {chronicleSub === 'chronicle' ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {[...state.chronicle].reverse().map((c) => (
                  <article key={c.id} className="chronicle-entry">
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10, color: 'var(--accent-primary)' }} className="mono">
                      <span>{c.yearRange}</span>
                      <span>{c.era.replace(/_/g, ' ').toUpperCase()}</span>
                    </div>
                    <h3 className="chronicle-headline">{c.headline}</h3>
                    <p className="chronicle-body">{c.narrative}</p>
                    <div className="mono muted" style={{ fontSize: 10, display: 'flex', justifyContent: 'space-between', borderTop: '1px solid var(--border-subtle)', paddingTop: 5 }}>
                      <span>Pop {fmtPop(c.keyStats.population)}</span>
                      <span>${c.keyStats.gdpPerCapita.toLocaleString()}/c</span>
                      <span>LE {c.keyStats.lifeExpectancy}y</span>
                      <span>Env {c.keyStats.envHealth}%</span>
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {state.events.map((ev) => (
                  <div key={ev.id} className={`event-entry ${ev.severity}`}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10 }} className="mono muted">
                      <span>{ev.year} Q{ev.quarter} · {ev.category.toUpperCase()}</span>
                      <span>{ev.severity.toUpperCase()}</span>
                    </div>
                    <strong style={{ fontSize: 12 }}>{ev.title}</strong>
                    <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
                      <strong>Cause:</strong> {ev.cause}
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
                      <strong>Impact:</strong> {ev.consequences}
                    </div>
                    <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
                      <strong>Recovery:</strong> {ev.recoveryMechanism}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}

        {activeTab === 'inspect' && (
          <>
            {selectedSettlement && (
              <div className="section-block">
                <div className="section-header">
                  <h2 className="section-title">City Observatory: {selectedSettlement.name}</h2>
                  <span className="mono muted" style={{ fontSize: 10 }}>Est. {selectedSettlement.foundedYear}</span>
                </div>
                <CityViewCanvas settlement={selectedSettlement} state={state} isDark={isDark} />
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, fontSize: 11.5 }}>
                  <div>Population: <strong className="mono">{fmtPop(selectedSettlement.population)}</strong></div>
                  <div>Peak Pop: <strong className="mono">{fmtPop(selectedSettlement.peakPopulation)}</strong></div>
                  <div>Housing Cap: <strong className="mono">{fmtPop(selectedSettlement.housingCapacity)}</strong></div>
                  <div>Specialization: <strong>{selectedSettlement.specialization.replace(/_/g, ' ')}</strong></div>
                  <div>Unemployment: <strong className="mono">{(selectedSettlement.localUnemployment * 100).toFixed(1)}%</strong></div>
                  <div>Health / AQI+: <strong className="mono">{Math.round(selectedSettlement.localHealth * 100)}% / +{Math.round(selectedSettlement.localPollution)}</strong></div>
                </div>
                {selectedSettlement.facilities.length > 0 && (
                  <div style={{ fontSize: 10.5, color: 'var(--text-secondary)' }}>
                    Facilities: {selectedSettlement.facilities.map((f) => f.replace(/_/g, ' ')).join(', ')}
                  </div>
                )}
              </div>
            )}

            {selectedCell && (
              <div className="section-block">
                <h2 className="section-title">
                  Terrain Cell ({(selectedCell.x * state.world.cellSizeKm).toFixed(0)}km, {(selectedCell.y * state.world.cellSizeKm).toFixed(0)}km)
                </h2>
                {selectedCell.isLand ? (
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 4, fontSize: 11 }}>
                    <div>Biome: <strong>{selectedCell.biome.replace(/_/g, ' ')}</strong></div>
                    <div>Climate: <strong>{selectedCell.climateZone.replace(/_/g, ' ')}</strong></div>
                    <div>Elevation: <span className="mono">{Math.round(selectedCell.elevation)}m</span></div>
                    <div>Temp / Rain: <span className="mono">{selectedCell.temperature.toFixed(1)}°C · {Math.round(selectedCell.precipitation)}mm</span></div>
                    <div>Soil Fertility: <span className="mono">{Math.round(selectedCell.soilFertility * 100)}%</span></div>
                    <div>Forest / Farm: <span className="mono">{Math.round(selectedCell.forestCover * 100)}% / {Math.round(selectedCell.farmland * 100)}%</span></div>
                    <div>Flood Risk: <span className="mono">{Math.round(selectedCell.floodRisk * 100)}%</span></div>
                    <div>River Flow: <span className="mono">{selectedCell.riverFlow.toFixed(1)} m³/s</span></div>
                    <div style={{ gridColumn: '1 / -1', marginTop: 3, color: 'var(--text-secondary)' }}>
                      Minerals: Fe {Math.round(selectedCell.minerals.iron)}kt · Cu {Math.round(selectedCell.minerals.copper)}kt · Al {Math.round(selectedCell.minerals.aluminium)}kt · Si {Math.round(selectedCell.minerals.silicon)}kt · Fuels {Math.round(selectedCell.minerals.fuels)}TJ
                    </div>
                  </div>
                ) : (
                  <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
                    Ocean cell · Depth {Math.round(-selectedCell.elevation)}m
                  </div>
                )}
              </div>
            )}

            <div className="section-block">
              <h2 className="section-title">Settlement Comparison ({state.settlements.length})</h2>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Tier</th>
                    <th>Pop</th>
                    <th>Housing</th>
                    <th>Unemp</th>
                  </tr>
                </thead>
                <tbody>
                  {[...state.settlements]
                    .sort((a, b) => b.population - a.population)
                    .map((s) => (
                      <tr
                        key={s.id}
                        className="clickable"
                        style={s.id === selectedSettlementId ? { background: 'var(--accent-primary-soft)' } : undefined}
                        onClick={() => onSelectSettlement(s.id)}
                      >
                        <td>{s.name}{s.isCapital ? ' ★' : ''}</td>
                        <td>{s.tier}</td>
                        <td className="mono">{fmtPop(s.population)}</td>
                        <td className="mono">{Math.round((s.housingCapacity / Math.max(1, s.population)) * 100)}%</td>
                        <td className="mono">{(s.localUnemployment * 100).toFixed(0)}%</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
