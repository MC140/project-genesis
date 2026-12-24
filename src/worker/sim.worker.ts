import {
  createInitialSimulation,
  deserializeState,
  serializeState,
  stepQuarter,
  TOTAL_TICKS,
  triggerShock,
} from '../sim/engine';
import { runComparativeExperiment, runSensitivityAnalysis } from '../sim/experiments';
import type { PolicySettings, ShockType, SimulationState } from '../sim/types';

export type WorkerRequest =
  | { type: 'INIT'; seed: number; scenarioId: string }
  | { type: 'STEP'; count: number }
  | { type: 'SET_MODE'; mode: 'observer' | 'intervention' }
  | { type: 'UPDATE_POLICY'; patch: Partial<PolicySettings> }
  | { type: 'TRIGGER_SHOCK'; shock: ShockType; intensity?: number }
  | { type: 'LOAD_SNAPSHOT'; json: string; branchId?: string; branchName?: string }
  | { type: 'REQUEST_SERIALIZE'; requestId: string }
  | { type: 'RUN_COMPARE'; requestId: string; scenarioA: string; scenarioB: string; seed: number }
  | { type: 'RUN_SENSITIVITY'; requestId: string; seed: number };

export type WorkerResponse =
  | { type: 'STATE'; state: SimulationState }
  | { type: 'SERIALIZED'; requestId: string; json: string }
  | { type: 'COMPARE_RESULT'; requestId: string; result: ReturnType<typeof runComparativeExperiment> }
  | { type: 'SENSITIVITY_RESULT'; requestId: string; result: ReturnType<typeof runSensitivityAnalysis> }
  | { type: 'ERROR'; message: string };

let currentState: SimulationState | null = null;

self.onmessage = (ev: MessageEvent<WorkerRequest>) => {
  const msg = ev.data;
  try {
    switch (msg.type) {
      case 'INIT': {
        currentState = createInitialSimulation(msg.seed, msg.scenarioId);
        postMessage({ type: 'STATE', state: currentState } satisfies WorkerResponse);
        break;
      }
      case 'STEP': {
        if (!currentState) return;
        const steps = Math.max(1, Math.min(200, msg.count));
        for (let i = 0; i < steps; i++) {
          if (currentState.status === 'extinct' || currentState.tick >= TOTAL_TICKS) break;
          stepQuarter(currentState);
        }
        postMessage({ type: 'STATE', state: currentState } satisfies WorkerResponse);
        break;
      }
      case 'SET_MODE': {
        if (!currentState) return;
        currentState.mode = msg.mode;
        postMessage({ type: 'STATE', state: currentState } satisfies WorkerResponse);
        break;
      }
      case 'UPDATE_POLICY': {
        if (!currentState) return;
        currentState.policies = { ...currentState.policies, ...msg.patch };
        postMessage({ type: 'STATE', state: currentState } satisfies WorkerResponse);
        break;
      }
      case 'TRIGGER_SHOCK': {
        if (!currentState) return;
        triggerShock(currentState, msg.shock, msg.intensity ?? 1.0);
        postMessage({ type: 'STATE', state: currentState } satisfies WorkerResponse);
        break;
      }
      case 'LOAD_SNAPSHOT': {
        currentState = deserializeState(msg.json);
        if (msg.branchId) currentState.branchId = msg.branchId;
        if (msg.branchName) currentState.branchName = msg.branchName;
        postMessage({ type: 'STATE', state: currentState } satisfies WorkerResponse);
        break;
      }
      case 'REQUEST_SERIALIZE': {
        if (!currentState) return;
        postMessage({
          type: 'SERIALIZED',
          requestId: msg.requestId,
          json: serializeState(currentState),
        } satisfies WorkerResponse);
        break;
      }
      case 'RUN_COMPARE': {
        const result = runComparativeExperiment(msg.scenarioA, msg.scenarioB, msg.seed, TOTAL_TICKS);
        postMessage({ type: 'COMPARE_RESULT', requestId: msg.requestId, result } satisfies WorkerResponse);
        break;
      }
      case 'RUN_SENSITIVITY': {
        const result = runSensitivityAnalysis(msg.seed, TOTAL_TICKS);
        postMessage({ type: 'SENSITIVITY_RESULT', requestId: msg.requestId, result } satisfies WorkerResponse);
        break;
      }
    }
  } catch (err) {
    postMessage({
      type: 'ERROR',
      message: err instanceof Error ? err.message : String(err),
    } satisfies WorkerResponse);
  }
};
