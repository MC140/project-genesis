import React, { useState } from 'react';
import {
  BookOpen,
  Download,
  FlaskConical,
  GitBranch,
  History,
  RefreshCw,
  Save,
  Sliders,
  Upload,
  Zap,
} from 'lucide-react';
import { COMPARATIVE_PAIRS, exportHistoryToCSV, SCENARIO_PRESETS } from '../sim/scenarios';
import type { ExperimentSummary, SensitivityResult } from '../sim/experiments';
import type {
  Checkpoint,
  GovernanceType,
  PolicySettings,
  ShockType,
  SimulationState,
} from '../sim/types';
import { MultiLineChart, TornadoSensitivityChart } from './SvgCharts';

export type LeftTab = 'policy' | 'timeline' | 'lab' | 'science';

interface LeftPanelProps {
  state: SimulationState;
  activeTab: LeftTab;
  onTabChange: (tab: LeftTab) => void;
  onUpdatePolicy: (patch: Partial<PolicySettings>) => void;
  onTriggerShock: (shock: ShockType) => void;
  onRestart: (seed: number, scenarioId: string) => void;
  checkpoints: Checkpoint[];
  branchSnapshots: { branchId: string; branchName: string; year: number; population: number; gdpPerCapita: number; survivalRisk: number }[];
  onCreateCheckpoint: (label?: string) => void;
  onRestoreCheckpoint: (cp: Checkpoint, forkNewBranch: boolean) => void;
  onSaveLocal: () => void;
  onLoadLocal: () => void;
  hasLocalSave: boolean;
  onExportJson: () => void;
  onImportJson: (file: File) => void;
  onRunCompare: (scenarioA: string, scenarioB: string, seed: number) => void;
  compareResult: { a: ExperimentSummary; b: ExperimentSummary } | null;
  compareLoading: boolean;
  onRunSensitivity: (seed: number) => void;
  sensitivityResult: SensitivityResult[] | null;
  sensitivityLoading: boolean;
}

function downloadText(filename: string, content: string, mime = 'text/plain') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export const LeftPanel: React.FC<LeftPanelProps> = ({
  state,
  activeTab,
  onTabChange,
  onUpdatePolicy,
  onTriggerShock,
  onRestart,
  checkpoints,
  branchSnapshots,
  onCreateCheckpoint,
  onRestoreCheckpoint,
  onSaveLocal,
  onLoadLocal,
  hasLocalSave,
  onExportJson,
  onImportJson,
  onRunCompare,
  compareResult,
  compareLoading,
  onRunSensitivity,
  sensitivityResult,
  sensitivityLoading,
}) => {
  const [seedInput, setSeedInput] = useState<number>(state.seed);
  const [scenarioInput, setScenarioInput] = useState<string>(state.scenarioId);
  const [labPairA, setLabPairA] = useState<string>('high_automation');
  const [labPairB, setLabPairB] = useState<string>('low_automation');
  const [labSeed, setLabSeed] = useState<number>(state.seed);

  const isIntervention = state.mode === 'intervention';
  const p = state.policies;

  const shocks: { id: ShockType; label: string }[] = [
    { id: 'drought_crop_failure', label: 'Severe Drought' },
    { id: 'pandemic_outbreak', label: 'Pandemic Outbreak' },
    { id: 'mineral_shortage', label: 'Mineral Disruption' },
    { id: 'grid_cyber_solar_storm', label: 'Solar Grid Storm' },
    { id: 'severe_flood', label: 'Watershed Flood' },
    { id: 'ai_disruption_wave', label: 'AI Disruption Wave' },
  ];

  return (
    <div className="side-panel left">
      <div className="panel-tabs">
        <button id="left-tab-policy" className={`panel-tab ${activeTab === 'policy' ? 'active' : ''}`} onClick={() => onTabChange('policy')}>
          <Sliders size={12} /> Policy
        </button>
        <button id="left-tab-timeline" className={`panel-tab ${activeTab === 'timeline' ? 'active' : ''}`} onClick={() => onTabChange('timeline')}>
          <History size={12} /> Timeline
        </button>
        <button id="left-tab-lab" className={`panel-tab ${activeTab === 'lab' ? 'active' : ''}`} onClick={() => onTabChange('lab')}>
          <FlaskConical size={12} /> Lab
        </button>
        <button id="left-tab-science" className={`panel-tab ${activeTab === 'science' ? 'active' : ''}`} onClick={() => onTabChange('science')}>
          <BookOpen size={12} /> Model
        </button>
      </div>

      <div className="panel-scroll">
        {activeTab === 'policy' && (
          <>
            <div className="section-block">
              <div className="section-header">
                <h2 className="section-title">Experiment Setup</h2>
                <span className="mono muted" style={{ fontSize: 10 }}>Seed #{state.seed}</span>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <select
                  id="scenario-select"
                  value={scenarioInput}
                  onChange={(e) => setScenarioInput(e.target.value)}
                >
                  {SCENARIO_PRESETS.map((sc) => (
                    <option key={sc.id} value={sc.id}>
                      {sc.name}
                    </option>
                  ))}
                </select>
                <div style={{ display: 'flex', gap: 6 }}>
                  <input
                    id="seed-input"
                    type="number"
                    value={seedInput}
                    onChange={(e) => setSeedInput(Number(e.target.value) || 2050)}
                    style={{ width: 92 }}
                    aria-label="World Seed"
                  />
                  <button
                    id="btn-restart-same"
                    className="btn btn-sm"
                    style={{ flex: 1 }}
                    onClick={() => onRestart(seedInput, scenarioInput)}
                  >
                    <RefreshCw size={11} /> Run Seed
                  </button>
                  <button
                    id="btn-restart-random"
                    className="btn btn-sm"
                    onClick={() => {
                      const nextSeed = Math.floor(1000 + Math.random() * 89999);
                      setSeedInput(nextSeed);
                      onRestart(nextSeed, scenarioInput);
                    }}
                  >
                    New Seed
                  </button>
                </div>
              </div>
            </div>

            <div className="section-block">
              <div className="section-header">
                <h2 className="section-title">
                  {isIntervention ? 'Policymaker Controls' : 'Autonomous Government Policy'}
                </h2>
                <span className={`mono ${isIntervention ? 'warn' : 'muted'}`} style={{ fontSize: 10 }}>
                  {isIntervention ? 'EDITABLE' : 'OBSERVER'}
                </span>
              </div>
              {!isIntervention && (
                <div style={{ fontSize: 11, color: 'var(--text-secondary)', background: 'var(--bg-elevated)', padding: '6px 8px', borderRadius: 4, border: '1px solid var(--border-subtle)' }}>
                  Ruled by <strong>{state.politics.leader.name}</strong> ({state.politics.leader.faction}). Switch to <strong>Intervention</strong> mode in the top bar to modify policies or trigger shocks.
                </div>
              )}

              <div className="slider-row">
                <div className="slider-label">
                  <span>Tax Rate</span>
                  <span className="mono">{Math.round(p.taxRate * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={12}
                  max={58}
                  value={Math.round(p.taxRate * 100)}
                  disabled={!isIntervention}
                  onChange={(e) => onUpdatePolicy({ taxRate: Number(e.target.value) / 100 })}
                />
              </div>

              <div className="slider-row">
                <div className="slider-label">
                  <span>Education Budget</span>
                  <span className="mono">{Math.round(p.educationBudgetShare * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={5}
                  max={35}
                  value={Math.round(p.educationBudgetShare * 100)}
                  disabled={!isIntervention}
                  onChange={(e) => onUpdatePolicy({ educationBudgetShare: Number(e.target.value) / 100 })}
                />
              </div>

              <div className="slider-row">
                <div className="slider-label">
                  <span>Healthcare Budget</span>
                  <span className="mono">{Math.round(p.healthcareBudgetShare * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={5}
                  max={35}
                  value={Math.round(p.healthcareBudgetShare * 100)}
                  disabled={!isIntervention}
                  onChange={(e) => onUpdatePolicy({ healthcareBudgetShare: Number(e.target.value) / 100 })}
                />
              </div>

              <div className="slider-row">
                <div className="slider-label">
                  <span>Research & Science Budget</span>
                  <span className="mono">{Math.round(p.researchBudgetShare * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={2}
                  max={30}
                  value={Math.round(p.researchBudgetShare * 100)}
                  disabled={!isIntervention}
                  onChange={(e) => onUpdatePolicy({ researchBudgetShare: Number(e.target.value) / 100 })}
                />
              </div>

              <div className="slider-row">
                <div className="slider-label">
                  <span>Infrastructure & Energy Budget</span>
                  <span className="mono">{Math.round(p.infrastructureBudgetShare * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={5}
                  max={35}
                  value={Math.round(p.infrastructureBudgetShare * 100)}
                  disabled={!isIntervention}
                  onChange={(e) => onUpdatePolicy({ infrastructureBudgetShare: Number(e.target.value) / 100 })}
                />
              </div>

              <div className="slider-row">
                <div className="slider-label">
                  <span>Social Welfare Budget</span>
                  <span className="mono">{Math.round(p.welfareBudgetShare * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={4}
                  max={35}
                  value={Math.round(p.welfareBudgetShare * 100)}
                  disabled={!isIntervention}
                  onChange={(e) => onUpdatePolicy({ welfareBudgetShare: Number(e.target.value) / 100 })}
                />
              </div>

              <div className="slider-row">
                <div className="slider-label">
                  <span>Environmental Regulation</span>
                  <span className="mono">{Math.round(p.environmentalRegulation * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={Math.round(p.environmentalRegulation * 100)}
                  disabled={!isIntervention}
                  onChange={(e) => onUpdatePolicy({ environmentalRegulation: Number(e.target.value) / 100 })}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, marginTop: 4 }}>
                <label style={{ display: 'flex', flexDirection: 'column', gap: 2, fontSize: 10.5, color: 'var(--text-secondary)' }}>
                  Energy Strategy
                  <select
                    value={p.energyPriority}
                    disabled={!isIntervention}
                    onChange={(e) => onUpdatePolicy({ energyPriority: e.target.value as PolicySettings['energyPriority'] })}
                  >
                    <option value="balanced">Balanced Mix</option>
                    <option value="renewables">Renewables First</option>
                    <option value="fossil_bridge">Fossil Bridge</option>
                    <option value="nuclear_push">Nuclear Push</option>
                  </select>
                </label>

                <label style={{ display: 'flex', flexDirection: 'column', gap: 2, fontSize: 10.5, color: 'var(--text-secondary)' }}>
                  Housing Policy
                  <select
                    value={p.housingPolicy}
                    disabled={!isIntervention}
                    onChange={(e) => onUpdatePolicy({ housingPolicy: e.target.value as PolicySettings['housingPolicy'] })}
                  >
                    <option value="market">Market-Led</option>
                    <option value="subsidized">Subsidized</option>
                    <option value="public_massive">Public Massive</option>
                  </select>
                </label>

                <label style={{ display: 'flex', flexDirection: 'column', gap: 2, fontSize: 10.5, color: 'var(--text-secondary)' }}>
                  AI & Automation
                  <select
                    value={p.automationPolicy}
                    disabled={!isIntervention}
                    onChange={(e) => onUpdatePolicy({ automationPolicy: e.target.value as PolicySettings['automationPolicy'] })}
                  >
                    <option value="unrestricted">Unrestricted</option>
                    <option value="retraining_ubi">Retraining + UBI</option>
                    <option value="regulated_slow">Regulated Slow</option>
                  </select>
                </label>

                <label style={{ display: 'flex', flexDirection: 'column', gap: 2, fontSize: 10.5, color: 'var(--text-secondary)' }}>
                  Population Policy
                  <select
                    value={p.populationPolicy}
                    disabled={!isIntervention}
                    onChange={(e) => onUpdatePolicy({ populationPolicy: e.target.value as PolicySettings['populationPolicy'] })}
                  >
                    <option value="neutral">Neutral</option>
                    <option value="pro_natalist">Pro-Natalist</option>
                    <option value="family_planning">Family Planning</option>
                  </select>
                </label>
              </div>

              <label style={{ display: 'flex', flexDirection: 'column', gap: 2, fontSize: 10.5, color: 'var(--text-secondary)' }}>
                Governance Structure
                <select
                  value={state.politics.governance}
                  disabled={!isIntervention}
                  onChange={(e) => onUpdatePolicy({ governanceOverride: e.target.value as GovernanceType })}
                >
                  <option value="representative_democracy">Representative Democracy</option>
                  <option value="technocratic_council">Technocratic Council</option>
                  <option value="decentralized_federation">Decentralized Federation</option>
                  <option value="centralized_state">Centralized State</option>
                  <option value="authoritarian_autocracy">Authoritarian Autocracy</option>
                </select>
              </label>
            </div>

            <div className="section-block">
              <div className="section-header">
                <h2 className="section-title">Hypothetical Shocks</h2>
                <Zap size={12} className="warn" />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 5 }}>
                {shocks.map((sh) => (
                  <button
                    key={sh.id}
                    id={`shock-${sh.id}`}
                    className="btn btn-sm btn-danger"
                    disabled={!isIntervention}
                    onClick={() => onTriggerShock(sh.id)}
                  >
                    {sh.label}
                  </button>
                ))}
              </div>
              {state.activeShocks.length > 0 && (
                <div style={{ fontSize: 11, color: 'var(--status-crit)' }}>
                  Active shocks: {state.activeShocks.map((s) => `${s.type.replace(/_/g, ' ')} (${s.remainingQuarters}Q)`).join(', ')}
                </div>
              )}
            </div>
          </>
        )}

        {activeTab === 'timeline' && (
          <>
            <div className="section-block">
              <h2 className="section-title">Persistence & Data Export</h2>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                <button id="btn-save-local" className="btn btn-sm" onClick={onSaveLocal}>
                  <Save size={12} /> Save Local
                </button>
                <button id="btn-load-local" className="btn btn-sm" disabled={!hasLocalSave} onClick={onLoadLocal}>
                  <Upload size={12} /> Load Local
                </button>
                <button id="btn-export-json" className="btn btn-sm" onClick={onExportJson}>
                  <Download size={12} /> Export JSON
                </button>
                <button
                  id="btn-export-csv"
                  className="btn btn-sm"
                  onClick={() => downloadText(`genesis_seed${state.seed}_${state.year}.csv`, exportHistoryToCSV(state), 'text/csv')}
                >
                  <Download size={12} /> Export CSV
                </button>
              </div>
              <label className="btn btn-sm" style={{ width: '100%' }}>
                <Upload size={12} /> Import Save Snapshot (.json)
                <input
                  type="file"
                  accept=".json"
                  style={{ display: 'none' }}
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) onImportJson(f);
                    e.target.value = '';
                  }}
                />
              </label>
            </div>

            <div className="section-block">
              <div className="section-header">
                <h2 className="section-title">Historical Checkpoints & Branching</h2>
                <button id="btn-create-checkpoint" className="btn btn-sm btn-accent" onClick={() => onCreateCheckpoint()}>
                  <GitBranch size={11} /> Snapshot
                </button>
              </div>
              <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
                Active Branch: <strong>{state.branchName}</strong>. Jump back to any checkpoint and fork an alternate future to compare policy outcomes.
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                {checkpoints.length === 0 && (
                  <div className="muted" style={{ fontSize: 11 }}>
                    Checkpoints are recorded automatically every 10 years or manually via Snapshot.
                  </div>
                )}
                {[...checkpoints].reverse().map((cp) => (
                  <div
                    key={cp.id}
                    style={{
                      padding: '6px 8px',
                      background: 'var(--bg-elevated)',
                      border: '1px solid var(--border-subtle)',
                      borderRadius: 4,
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 4,
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <strong className="mono" style={{ fontSize: 11.5 }}>{cp.year} Q{cp.quarter} · {cp.label}</strong>
                      <span className="mono muted" style={{ fontSize: 10 }}>{(cp.population / 1000).toFixed(0)}k</span>
                    </div>
                    <div style={{ display: 'flex', gap: 5 }}>
                      <button className="btn btn-sm" style={{ flex: 1 }} onClick={() => onRestoreCheckpoint(cp, false)}>
                        Rewind
                      </button>
                      <button className="btn btn-sm btn-accent" style={{ flex: 1 }} onClick={() => onRestoreCheckpoint(cp, true)}>
                        <GitBranch size={10} /> Fork Future
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {branchSnapshots.length > 0 && (
              <div className="section-block">
                <h2 className="section-title">Branch Comparison</h2>
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Branch</th>
                      <th>Year</th>
                      <th>Pop</th>
                      <th>GDP/c</th>
                    </tr>
                  </thead>
                  <tbody>
                    {branchSnapshots.map((b) => (
                      <tr key={b.branchId}>
                        <td>{b.branchName}</td>
                        <td className="mono">{b.year}</td>
                        <td className="mono">{(b.population / 1e6).toFixed(2)}M</td>
                        <td className="mono">${(b.gdpPerCapita / 1000).toFixed(0)}k</td>
                      </tr>
                    ))}
                    <tr style={{ fontWeight: 600 }}>
                      <td>{state.branchName} (Live)</td>
                      <td className="mono">{state.year}</td>
                      <td className="mono">{(state.demographics.totalPopulation / 1e6).toFixed(2)}M</td>
                      <td className="mono">${(state.economy.gdpPerCapita / 1000).toFixed(0)}k</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}

        {activeTab === 'lab' && (
          <>
            <div className="section-block">
              <h2 className="section-title">Comparative Scenario Lab</h2>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                {COMPARATIVE_PAIRS.map((pair) => (
                  <button
                    key={pair.id}
                    className="btn btn-sm"
                    style={{ justifyContent: 'flex-start', textAlign: 'left', whiteSpace: 'normal', lineHeight: 1.3 }}
                    onClick={() => {
                      setLabPairA(pair.a);
                      setLabPairB(pair.b);
                      onRunCompare(pair.a, pair.b, labSeed);
                    }}
                  >
                    {pair.title}
                  </button>
                ))}
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 5, marginTop: 6 }}>
                <select value={labPairA} onChange={(e) => setLabPairA(e.target.value)}>
                  {SCENARIO_PRESETS.map((s) => (
                    <option key={s.id} value={s.id}>A: {s.name}</option>
                  ))}
                </select>
                <select value={labPairB} onChange={(e) => setLabPairB(e.target.value)}>
                  {SCENARIO_PRESETS.map((s) => (
                    <option key={s.id} value={s.id}>B: {s.name}</option>
                  ))}
                </select>
                <div style={{ display: 'flex', gap: 6 }}>
                  <input
                    type="number"
                    value={labSeed}
                    onChange={(e) => setLabSeed(Number(e.target.value) || 2050)}
                    style={{ width: 84 }}
                  />
                  <button
                    id="btn-run-compare"
                    className="btn btn-primary btn-sm"
                    style={{ flex: 1 }}
                    disabled={compareLoading}
                    onClick={() => onRunCompare(labPairA, labPairB, labSeed)}
                  >
                    {compareLoading ? 'Simulating 2×200y…' : 'Run 200-Yr Comparison'}
                  </button>
                </div>
              </div>

              {compareResult && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 6 }}>
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Metric (2250)</th>
                        <th>Scenario A</th>
                        <th>Scenario B</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td>Status</td>
                        <td>{compareResult.a.status === 'completed_success' ? 'Succeeded' : compareResult.a.status === 'completed_stagnated' ? 'Survived' : compareResult.a.status === 'collapsed' ? 'Collapsed' : 'Extinct'}</td>
                        <td>{compareResult.b.status === 'completed_success' ? 'Succeeded' : compareResult.b.status === 'completed_stagnated' ? 'Survived' : compareResult.b.status === 'collapsed' ? 'Collapsed' : 'Extinct'}</td>
                      </tr>
                      <tr>
                        <td>Population</td>
                        <td className="mono">{(compareResult.a.finalPopulation / 1e6).toFixed(2)}M</td>
                        <td className="mono">{(compareResult.b.finalPopulation / 1e6).toFixed(2)}M</td>
                      </tr>
                      <tr>
                        <td>GDP / Capita</td>
                        <td className="mono">${compareResult.a.finalGdpPerCapita.toLocaleString()}</td>
                        <td className="mono">${compareResult.b.finalGdpPerCapita.toLocaleString()}</td>
                      </tr>
                      <tr>
                        <td>Life Exp.</td>
                        <td className="mono">{compareResult.a.finalLifeExpectancy}y</td>
                        <td className="mono">{compareResult.b.finalLifeExpectancy}y</td>
                      </tr>
                      <tr>
                        <td>Env Health</td>
                        <td className="mono">{compareResult.a.finalEnvHealth}%</td>
                        <td className="mono">{compareResult.b.finalEnvHealth}%</td>
                      </tr>
                      <tr>
                        <td>Tech / AI</td>
                        <td className="mono">{compareResult.a.finalTechCount}/24 · {compareResult.a.finalAiAdoption}%</td>
                        <td className="mono">{compareResult.b.finalTechCount}/24 · {compareResult.b.finalAiAdoption}%</td>
                      </tr>
                      <tr>
                        <td>Survival Risk</td>
                        <td className="mono">{compareResult.a.finalSurvivalRisk}%</td>
                        <td className="mono">{compareResult.b.finalSurvivalRisk}%</td>
                      </tr>
                    </tbody>
                  </table>

                  <MultiLineChart
                    title="Population Comparison (Millions)"
                    years={compareResult.a.history.map((h) => h.year)}
                    series={[
                      { label: 'A', color: '#e0a441', values: compareResult.a.history.map((h) => h.population / 1e6) },
                      { label: 'B', color: '#43b5ab', values: compareResult.b.history.map((h) => h.population / 1e6) },
                    ]}
                    formatValue={(v) => `${v.toFixed(1)}M`}
                  />

                  <button
                    className="btn btn-sm"
                    onClick={() =>
                      downloadText(
                        `genesis_compare_${compareResult.a.scenarioId}_vs_${compareResult.b.scenarioId}.json`,
                        JSON.stringify(compareResult, null, 2),
                        'application/json'
                      )
                    }
                  >
                    <Download size={11} /> Export Experiment JSON
                  </button>
                </div>
              )}
            </div>

            <div className="section-block">
              <div className="section-header">
                <h2 className="section-title">Sensitivity Analysis</h2>
                <button
                  id="btn-run-sensitivity"
                  className="btn btn-sm btn-accent"
                  disabled={sensitivityLoading}
                  onClick={() => onRunSensitivity(labSeed)}
                >
                  {sensitivityLoading ? 'Running 12×200y…' : 'Run Tornado'}
                </button>
              </div>
              <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
                Varies each structural assumption one-at-a-time over 200 years to identify the highest-leverage survival drivers.
              </div>
              {sensitivityResult && <TornadoSensitivityChart results={sensitivityResult} />}
            </div>
          </>
        )}

        {activeTab === 'science' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, fontSize: 11.5, color: 'var(--text-secondary)' }}>
            <div className="section-block">
              <h2 className="section-title">Epistemic Scope & Disclaimer</h2>
              <p style={{ margin: 0 }}>
                Project Genesis is an exploratory coupled-systems scientific model, not a prophecy of 200 years of real human history. It explicitly separates physical conservation laws from engineering estimates and speculative behavioural equations.
              </p>
            </div>

            <div className="section-block">
              <h2 className="section-title">1. Spatial Geography & Hydrology</h2>
              <p style={{ margin: 0 }}>
                <strong>Domain:</strong> 128×96 cells at 1.25 km/cell, calibrated via binary search to ~10,000 km² landmass.
                <br />
                <strong>Physics:</strong> Orographic westerly rainout + 6.5 °C/km lapse rate; D8 watershed flow accumulation; alluvial fertility and geological mineral placement.
              </p>
            </div>

            <div className="section-block">
              <h2 className="section-title">2. Physical Resource Conservation</h2>
              <p style={{ margin: 0 }}>
                <strong>Identity:</strong> <span className="mono">I(t+1) = max(0, I(t) + Prod + Rec − Cons − Spoil)</span>.
                <br />
                All 7 primary minerals are deducted strictly from cell deposits. Secondary output (machinery, construction materials, semiconductors) uses Leontief limiting-input throttling. Imported 2050 gear decays (~1%/qtr), creating an authentic Spare Parts Cliff unless domestic Metallurgy, Mechanical Engineering, and Silicon Fabs are established.
              </p>
            </div>

            <div className="section-block">
              <h2 className="section-title">3. Energy & Thermodynamics</h2>
              <p style={{ margin: 0 }}>
                <strong>Units:</strong> <span className="mono">GWh/qtr = MW × 2.19 × CF × Health</span> (2,190 hrs/quarter). Thermal plants consume 9.2 TJ fuel per GWh; hydro is physically capped by island river power; intermittent solar/wind lose surplus without grid storage.
              </p>
            </div>

            <div className="section-block">
              <h2 className="section-title">4. Demographics & Behavioural Agents</h2>
              <p style={{ margin: 0 }}>
                18 five-year age cohorts projected via cohort-component aging + Gompertz-Makeham age mortality scaled by life expectancy, nutrition, water, sanitation, pollution, and healthcare. 60 tracked representative agents model bounded rationality (fear, tribalism, ambition, cooperation, loneliness, innovation) feeding into fertility, trust, protests, and R&D.
              </p>
            </div>

            <div className="section-block">
              <h2 className="section-title">5. Known Limitations</h2>
              <p style={{ margin: 0 }}>
                Spatial transport abstracts intra-city congestion; demographic cohorts assume 50/50 sex balance; international trade is absent by premise; behavioural parameters carry high structural uncertainty (explore via Sensitivity Analysis in the Lab tab). Full documentation in <span className="mono">docs/SCIENTIFIC_MODEL.md</span>.
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
