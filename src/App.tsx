import { useCallback, useEffect, useRef, useState } from 'react';
import {
  FastForward,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  Pause,
  Play,
  SkipForward,
  Sun,
} from 'lucide-react';
import { createInitialSimulation, END_YEAR, serializeState, START_YEAR, TOTAL_TICKS } from './sim/engine';
import type { ExperimentSummary, SensitivityResult } from './sim/experiments';
import type { Checkpoint, MapOverlayMode, SimulationState } from './sim/types';
import type { WorkerRequest, WorkerResponse } from './worker/sim.worker';
import { LeftPanel, type LeftTab } from './components/LeftPanel';
import { RightPanel, type RightTab } from './components/RightPanel';
import { WorldCanvas } from './components/WorldCanvas';

type SimSpeed = 1 | 10 | 100 | 400;

const LOCAL_SAVE_KEY = 'project_genesis_save_v1';

function fmtPopCompact(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 10_000) return `${(n / 1_000).toFixed(1)}k`;
  return Math.round(n).toLocaleString();
}

export function App() {
  const [simState, setSimState] = useState<SimulationState>(() => createInitialSimulation(2187, 'baseline_2050'));
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [speed, setSpeed] = useState<SimSpeed>(10);
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');
  const [overlay, setOverlay] = useState<MapOverlayMode>('living_world');

  const [leftOpen, setLeftOpen] = useState<boolean>(true);
  const [rightOpen, setRightOpen] = useState<boolean>(true);
  const [leftTab, setLeftTab] = useState<LeftTab>('policy');
  const [rightTab, setRightTab] = useState<RightTab>('intel');

  const [selectedMetricId, setSelectedMetricId] = useState<string | null>(null);
  const [selectedSettlementId, setSelectedSettlementId] = useState<string | null>('stl_1');
  const [selectedCellIndex, setSelectedCellIndex] = useState<number | null>(null);

  const [checkpoints, setCheckpoints] = useState<Checkpoint[]>([]);
  const [branchSnapshots, setBranchSnapshots] = useState<
    { branchId: string; branchName: string; year: number; population: number; gdpPerCapita: number; survivalRisk: number }[]
  >([]);
  const [branchCounter, setBranchCounter] = useState<number>(1);
  const [hasLocalSave, setHasLocalSave] = useState<boolean>(() => Boolean(localStorage.getItem(LOCAL_SAVE_KEY)));
  const [toast, setToast] = useState<string | null>(null);

  const [compareResult, setCompareResult] = useState<{ a: ExperimentSummary; b: ExperimentSummary } | null>(null);
  const [compareLoading, setCompareLoading] = useState<boolean>(false);
  const [sensitivityResult, setSensitivityResult] = useState<SensitivityResult[] | null>(null);
  const [sensitivityLoading, setSensitivityLoading] = useState<boolean>(false);

  const workerRef = useRef<Worker | null>(null);
  const pendingStepRef = useRef<boolean>(false);
  const lastAutoCpYearRef = useRef<number>(2050);
  const simStateRef = useRef<SimulationState>(simState);
  simStateRef.current = simState;

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((cur) => (cur === msg ? null : cur));
    }, 3200);
  }, []);

  // Theme sync
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  // Spawn dedicated Web Worker for simulation engine
  useEffect(() => {
    const worker = new Worker(new URL('./worker/sim.worker.ts', import.meta.url), { type: 'module' });
    workerRef.current = worker;

    worker.onmessage = (ev: MessageEvent<WorkerResponse>) => {
      const msg = ev.data;
      if (msg.type === 'STATE') {
        pendingStepRef.current = false;
        setSimState(msg.state);

        // Automatic decadal checkpoints
        if (msg.state.year >= lastAutoCpYearRef.current + 10 && msg.state.year <= END_YEAR) {
          lastAutoCpYearRef.current = Math.floor(msg.state.year / 10) * 10;
          const cp: Checkpoint = {
            id: `cp_${msg.state.branchId}_${msg.state.tick}_${Date.now()}`,
            label: `Auto ${msg.state.year}`,
            year: msg.state.year,
            quarter: msg.state.quarter,
            branchName: msg.state.branchName,
            parentBranchId: msg.state.branchId,
            population: msg.state.demographics.totalPopulation,
            gdpPerCapita: msg.state.economy.gdpPerCapita,
            stateJson: serializeState(msg.state),
          };
          setCheckpoints((prev) => [...prev.slice(-24), cp]);
        }

        if (msg.state.status !== 'running') {
          setIsPlaying(false);
        }
      } else if (msg.type === 'COMPARE_RESULT') {
        setCompareResult(msg.result);
        setCompareLoading(false);
      } else if (msg.type === 'SENSITIVITY_RESULT') {
        setSensitivityResult(msg.result);
        setSensitivityLoading(false);
      } else if (msg.type === 'ERROR') {
        pendingStepRef.current = false;
        setCompareLoading(false);
        setSensitivityLoading(false);
        showToast(`Simulation error: ${msg.message}`);
      }
    };

    worker.postMessage({ type: 'INIT', seed: 2187, scenarioId: 'baseline_2050' } satisfies WorkerRequest);

    return () => {
      worker.terminate();
      workerRef.current = null;
    };
  }, [showToast]);

  // Fixed-step scheduler driving the Web Worker at 1x, 10x, 100x, or MAX speed
  useEffect(() => {
    if (!isPlaying) return;
    const intervalMs = speed === 1 ? 450 : speed === 10 ? 110 : speed === 100 ? 60 : 40;
    const stepsPerTick = speed === 1 ? 1 : speed === 10 ? 1 : speed === 100 ? 4 : 16;

    const timer = window.setInterval(() => {
      if (!workerRef.current || pendingStepRef.current) return;
      if (simStateRef.current.status !== 'running' || simStateRef.current.tick >= TOTAL_TICKS) {
        setIsPlaying(false);
        return;
      }
      pendingStepRef.current = true;
      workerRef.current.postMessage({ type: 'STEP', count: stepsPerTick } satisfies WorkerRequest);
    }, intervalMs);

    return () => window.clearInterval(timer);
  }, [isPlaying, speed]);

  // Keyboard shortcuts: Space = Play/Pause, . = Step
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
      if (e.code === 'Space') {
        e.preventDefault();
        setIsPlaying((p) => !p);
      } else if (e.key === '.') {
        e.preventDefault();
        if (workerRef.current && !pendingStepRef.current) {
          pendingStepRef.current = true;
          workerRef.current.postMessage({ type: 'STEP', count: 1 } satisfies WorkerRequest);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const post = (req: WorkerRequest) => {
    workerRef.current?.postMessage(req);
  };

  const handleStep = (count = 1) => {
    if (pendingStepRef.current || simState.status !== 'running') return;
    pendingStepRef.current = true;
    post({ type: 'STEP', count });
  };

  const handleRestart = (seed: number, scenarioId: string) => {
    setIsPlaying(false);
    pendingStepRef.current = false;
    lastAutoCpYearRef.current = START_YEAR;
    setCheckpoints([]);
    setBranchSnapshots([]);
    setBranchCounter(1);
    setSelectedSettlementId('stl_1');
    setSelectedCellIndex(null);
    post({ type: 'INIT', seed, scenarioId });
    showToast(`Initialized Seed #${seed}`);
  };

  const handleCreateCheckpoint = (label?: string) => {
    const s = simStateRef.current;
    const cp: Checkpoint = {
      id: `cp_manual_${s.tick}_${Date.now()}`,
      label: label ?? `Manual (${s.branchName})`,
      year: s.year,
      quarter: s.quarter,
      branchName: s.branchName,
      parentBranchId: s.branchId,
      population: s.demographics.totalPopulation,
      gdpPerCapita: s.economy.gdpPerCapita,
      stateJson: serializeState(s),
    };
    setCheckpoints((prev) => [...prev, cp]);
    showToast(`Checkpoint saved at ${s.year} Q${s.quarter}`);
  };

  const handleRestoreCheckpoint = (cp: Checkpoint, forkNewBranch: boolean) => {
    setIsPlaying(false);
    const cur = simStateRef.current;
    if (forkNewBranch) {
      // Record current timeline before branching so user can compare futures
      setBranchSnapshots((prev) => [
        ...prev.filter((b) => b.branchId !== cur.branchId),
        {
          branchId: cur.branchId,
          branchName: cur.branchName,
          year: cur.year,
          population: cur.demographics.totalPopulation,
          gdpPerCapita: cur.economy.gdpPerCapita,
          survivalRisk: cur.survivalRisk,
        },
      ]);
      const nextNum = branchCounter + 1;
      setBranchCounter(nextNum);
      const newId = `branch_${nextNum}`;
      const newName = `Branch #${nextNum} (from ${cp.year})`;
      lastAutoCpYearRef.current = cp.year;
      post({ type: 'LOAD_SNAPSHOT', json: cp.stateJson, branchId: newId, branchName: newName });
      showToast(`Forked ${newName}`);
    } else {
      lastAutoCpYearRef.current = cp.year;
      post({ type: 'LOAD_SNAPSHOT', json: cp.stateJson });
      showToast(`Rewound to ${cp.year} Q${cp.quarter}`);
    }
  };

  const handleSaveLocal = () => {
    try {
      localStorage.setItem(LOCAL_SAVE_KEY, serializeState(simStateRef.current));
      setHasLocalSave(true);
      showToast(`Saved ${simStateRef.current.year} Q${simStateRef.current.quarter} to local storage`);
    } catch {
      showToast('Local storage quota exceeded — use Export JSON instead');
    }
  };

  const handleLoadLocal = () => {
    const raw = localStorage.getItem(LOCAL_SAVE_KEY);
    if (!raw) return;
    setIsPlaying(false);
    post({ type: 'LOAD_SNAPSHOT', json: raw });
    showToast('Loaded simulation from local storage');
  };

  const handleExportJson = () => {
    const json = serializeState(simStateRef.current);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `project_genesis_seed${simStateRef.current.seed}_${simStateRef.current.year}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportJson = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setIsPlaying(false);
        post({ type: 'LOAD_SNAPSHOT', json: reader.result });
        showToast(`Imported ${file.name}`);
      }
    };
    reader.readAsText(file);
  };

  const handleOpenDriver = (metricKey: string) => {
    setSelectedMetricId(metricKey);
    setRightOpen(true);
    setRightTab('intel');
  };

  const progressPct = Math.min(100, (simState.tick / TOTAL_TICKS) * 100);

  return (
    <div className="app-shell">
      {/* Compact Observatory Top Bar */}
      <header className="top-bar">
        <div className="top-group">
          <button
            id="toggle-left-panel"
            className="btn btn-icon"
            title="Toggle Control Panel"
            onClick={() => setLeftOpen((v) => !v)}
          >
            {leftOpen ? <PanelLeftClose size={15} /> : <PanelLeftOpen size={15} />}
          </button>

          <div className="brand-block">
            <h1 className="brand-title">PROJECT GENESIS</h1>
            <span className="brand-sub">2050–2250</span>
          </div>

          <div className="clock-box">
            <span id="sim-year-display" className="clock-year">
              {simState.year} Q{simState.quarter}
            </span>
            <span className="era-tag">{simState.era.replace(/_/g, ' ')}</span>
          </div>

          <div className="time-controls">
            <button
              id="btn-play-pause"
              className={`btn btn-icon ${isPlaying ? 'btn-accent' : 'btn-primary'}`}
              title="Play / Pause (Space)"
              onClick={() => setIsPlaying((p) => !p)}
            >
              {isPlaying ? <Pause size={14} /> : <Play size={14} />}
            </button>
            <button id="btn-step" className="btn btn-icon" title="Step +1 Quarter (.)" onClick={() => handleStep(1)}>
              <SkipForward size={14} />
            </button>
            <div className="segmented" aria-label="Simulation Speed">
              {([1, 10, 100, 400] as SimSpeed[]).map((sp) => (
                <button
                  key={sp}
                  id={`speed-${sp}`}
                  className={speed === sp ? 'active' : ''}
                  onClick={() => setSpeed(sp)}
                >
                  {sp === 400 ? 'MAX' : `${sp}×`}
                </button>
              ))}
            </div>
            <button
              id="btn-jump-10y"
              className="btn btn-sm"
              title="Advance 10 Years"
              onClick={() => handleStep(40)}
            >
              <FastForward size={11} /> +10y
            </button>
          </div>
        </div>

        {/* Clickable Live Headline KPIs */}
        <div className="top-kpis">
          <button className="top-kpi-btn" onClick={() => handleOpenDriver('population')}>
            <span className="top-kpi-label">Population</span>
            <span className="top-kpi-val">{fmtPopCompact(simState.demographics.totalPopulation)}</span>
          </button>
          <button className="top-kpi-btn" onClick={() => handleOpenDriver('gdp')}>
            <span className="top-kpi-label">GDP / Cap</span>
            <span className="top-kpi-val">${Math.round(simState.economy.gdpPerCapita).toLocaleString()}</span>
          </button>
          <button className="top-kpi-btn" onClick={() => handleOpenDriver('energy')}>
            <span className="top-kpi-label">Grid</span>
            <span className={`top-kpi-val ${simState.energy.shortageRatio > 0.08 ? 'crit' : 'good'}`}>
              {Math.round(simState.energy.gridReliability * 100)}%
            </span>
          </button>
          <button className="top-kpi-btn" onClick={() => handleOpenDriver('environment')}>
            <span className="top-kpi-label">Biosphere</span>
            <span className={`top-kpi-val ${simState.environment.overallHealth < 0.5 ? 'crit' : 'good'}`}>
              {Math.round(simState.environment.overallHealth * 100)}%
            </span>
          </button>
          <button className="top-kpi-btn" onClick={() => handleOpenDriver('survivalRisk')}>
            <span className="top-kpi-label">Risk</span>
            <span className={`top-kpi-val ${simState.survivalRisk > 40 ? 'crit' : simState.survivalRisk > 22 ? 'warn' : 'good'}`}>
              {simState.survivalRisk.toFixed(0)}%
            </span>
          </button>
        </div>

        <div className="top-group">
          <div className="segmented" role="group" aria-label="Simulation Mode">
            <button
              id="mode-observer"
              className={simState.mode === 'observer' ? 'active' : ''}
              onClick={() => post({ type: 'SET_MODE', mode: 'observer' })}
            >
              Observer
            </button>
            <button
              id="mode-intervention"
              className={simState.mode === 'intervention' ? 'active' : ''}
              onClick={() => {
                post({ type: 'SET_MODE', mode: 'intervention' });
                setLeftOpen(true);
                setLeftTab('policy');
              }}
            >
              Intervention
            </button>
          </div>

          <button
            id="toggle-theme"
            className="btn btn-icon"
            title="Toggle Dark / Light Display"
            onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
          >
            {theme === 'dark' ? <Sun size={14} /> : <Moon size={14} />}
          </button>

          <button
            id="toggle-right-panel"
            className="btn btn-icon"
            title="Toggle Intelligence Panel"
            onClick={() => setRightOpen((v) => !v)}
          >
            {rightOpen ? <PanelRightClose size={15} /> : <PanelRightOpen size={15} />}
          </button>
        </div>
      </header>

      {/* Main 3-Column Observatory Workspace */}
      <main className="workspace-body">
        {leftOpen && (
          <LeftPanel
            state={simState}
            activeTab={leftTab}
            onTabChange={setLeftTab}
            onUpdatePolicy={(patch) => post({ type: 'UPDATE_POLICY', patch })}
            onTriggerShock={(shock) => post({ type: 'TRIGGER_SHOCK', shock, intensity: 1.0 })}
            onRestart={handleRestart}
            checkpoints={checkpoints}
            branchSnapshots={branchSnapshots}
            onCreateCheckpoint={handleCreateCheckpoint}
            onRestoreCheckpoint={handleRestoreCheckpoint}
            onSaveLocal={handleSaveLocal}
            onLoadLocal={handleLoadLocal}
            hasLocalSave={hasLocalSave}
            onExportJson={handleExportJson}
            onImportJson={handleImportJson}
            onRunCompare={(scenarioA, scenarioB, seed) => {
              setCompareLoading(true);
              post({ type: 'RUN_COMPARE', requestId: String(Date.now()), scenarioA, scenarioB, seed });
            }}
            compareResult={compareResult}
            compareLoading={compareLoading}
            onRunSensitivity={(seed) => {
              setSensitivityLoading(true);
              post({ type: 'RUN_SENSITIVITY', requestId: String(Date.now()), seed });
            }}
            sensitivityResult={sensitivityResult}
            sensitivityLoading={sensitivityLoading}
          />
        )}

        <div style={{ flex: 1, position: 'relative', display: 'flex', minWidth: 0 }}>
          <WorldCanvas
            state={simState}
            overlay={overlay}
            onChangeOverlay={setOverlay}
            isDark={theme === 'dark'}
            selectedSettlementId={selectedSettlementId}
            selectedCellIndex={selectedCellIndex}
            onSelectSettlement={(id) => {
              setSelectedSettlementId(id);
              const stl = simState.settlements.find((s) => s.id === id);
              if (stl) setSelectedCellIndex(stl.cellIndex);
              setRightOpen(true);
              setRightTab('inspect');
            }}
            onSelectCell={(idx) => {
              setSelectedCellIndex(idx);
              const cell = simState.world.cells[idx];
              if (cell?.settlementId) setSelectedSettlementId(cell.settlementId);
              setRightOpen(true);
              setRightTab('inspect');
            }}
          />

          {/* Completion / Extinction / Toast Overlay */}
          {(simState.status !== 'running' || toast) && (
            <div className="status-banner">
              <span>{toast ?? simState.statusReason}</span>
              {simState.status !== 'running' && (
                <button className="btn btn-sm btn-primary" onClick={() => handleRestart(simState.seed + 1, simState.scenarioId)}>
                  New Run
                </button>
              )}
            </div>
          )}
        </div>

        {rightOpen && (
          <RightPanel
            state={simState}
            activeTab={rightTab}
            onTabChange={setRightTab}
            selectedMetricId={selectedMetricId}
            onSelectMetric={setSelectedMetricId}
            selectedSettlementId={selectedSettlementId}
            selectedCellIndex={selectedCellIndex}
            onSelectSettlement={(id) => {
              setSelectedSettlementId(id);
              const stl = simState.settlements.find((s) => s.id === id);
              if (stl) setSelectedCellIndex(stl.cellIndex);
            }}
            isDark={theme === 'dark'}
          />
        )}
      </main>

      {/* Bottom Historical Timeline & Checkpoint Track */}
      <footer className="timeline-footer">
        <span className="mono muted">{START_YEAR}</span>
        <div className="timeline-track" title="Historical Progress (2050–2250)">
          <div className="timeline-fill" style={{ width: `${progressPct}%` }} />
          {checkpoints.map((cp) => {
            const pct = ((cp.year - START_YEAR) / (END_YEAR - START_YEAR)) * 100;
            return (
              <button
                key={cp.id}
                className="timeline-cp-dot"
                style={{ left: `${pct}%` }}
                title={`Checkpoint ${cp.year} (${fmtPopCompact(cp.population)}) — Click to Rewind`}
                onClick={() => handleRestoreCheckpoint(cp, false)}
              />
            );
          })}
        </div>
        <span className="mono muted">{END_YEAR}</span>
        <span className="mono" style={{ color: 'var(--text-secondary)' }}>
          {simState.branchName} · {simState.world.landAreaKm2.toLocaleString()} km² · {simState.settlements.filter((s) => s.tier !== 'abandoned').length} settlements
        </span>
      </footer>
    </div>
  );
}

export default App;
