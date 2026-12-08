import { AisleExperiment } from "./features/simulation/AisleExperiment";
import { useState, useEffect, useRef } from 'react';
import { useSimulationSocket } from './hooks/useSimulationSocket';
import { api } from './services/api';
import { FactoryMapCanvas } from './features/simulation/FactoryMapCanvas';
import { RobotStatusCards } from './features/robots/RobotStatusCards';
import { TaskManagementPanel } from './features/tasks/TaskManagementPanel';
import { EventFeed } from './features/simulation/EventFeed';
import { InspectionWorkstation } from './features/inspection/InspectionWorkstation';
import { AnalyticsDashboard } from './features/analytics/AnalyticsDashboard';
import type { Position } from './types';
import {
  Play,
  Pause,
  SkipForward,
  RotateCcw,
  Zap,
  Bot,
  ShieldCheck,
  Microscope,
  BarChart2,
  AlertTriangle,
  BookOpen,
  Layers,
  Route,
  Check,
  Sun,
  Moon,
} from 'lucide-react';

export default function App() {
  const [simulationId, setSimulationId] = useState<string | null>(null);
  const [theme, setTheme] = useState<'dark' | 'light'>(() => localStorage.getItem('factory-twin-theme') === 'light' ? 'light' : 'dark');
  const [activeTab, setActiveTab] = useState<'factory' | 'inspection' | 'analytics' | 'docs'>('factory');
  const [selectedRobotId, setSelectedRobotId] = useState<string | null>(null);
  const [speedMultiplier, setSpeedMultiplier] = useState<number>(1.0);
  const [selectedCellAction, setSelectedCellAction] = useState<Position | null>(null);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem('factory-twin-theme', theme);
  }, [theme]);

  // Connect WebSocket & State hook
  const { state, isConnected, eventFeed, sendCommand } = useSimulationSocket(simulationId);

  const [demoId, setDemoId] = useState<string | null>(null);
  const [launchingDemo, setLaunchingDemo] = useState(false);
  const [demoError, setDemoError] = useState('');
  const demo = demoId ? state?.tasks[demoId] : undefined;
  const demoRobot = demo?.assigned_robot_id;
  const demoFinished = demo && ['COMPLETED', 'FAILED', 'CANCELLED'].includes(demo.status);

  useEffect(() => {
    if (demoRobot) setSelectedRobotId(demoRobot);
  }, [demoRobot, demoId]);

  const runDemo = async () => {
    if (!state || launchingDemo || (demoId && !demoFinished)) return;
    setLaunchingDemo(true);
    setDemoError('');
    try {
      if (state.is_running) await handlePause();
      const created = await api.createSimulation('NEAREST_ROBOT', 3, 'default_factory', true);
      if (!created.simulation_id) throw new Error('Simulation could not be created');
      setSimulationId(created.simulation_id);
      setSelectedRobotId(null);
      setDemoId(null);

      const pickup = created.state.grid.pickup_stations.PICKUP_A;
      const bay = created.state.grid.delivery_stations.BAY_OUT_1;
      const result = await api.createTask(created.simulation_id, {
        pickup_x: pickup.x, pickup_y: pickup.y, dest_x: bay.x, dest_y: bay.y,
        priority: 'HIGH', requires_inspection: false, item_type: 'Guided delivery',
      });
      if (!result.task_id) throw new Error('Task creation failed');
      setDemoId(result.task_id);
      const run = await api.startSimulation(created.simulation_id);
      if (!['started', 'already_running'].includes(run.status)) throw new Error('Start failed');
    } catch (error) {
      console.error('Could not start guided delivery', error);
      setDemoError('Could not start the delivery. Please try again.');
    } finally {
      setLaunchingDemo(false);
    }
  };
  const pending = useRef<Promise<void> | null>(null);

  // Initialize simulation on load
  useEffect(() => {
    initSimulation();
  }, []);

  const initSimulation = () => {
    if (!pending.current) {
      pending.current = api.createSimulation('NEAREST_ROBOT', 3, 'default_factory', true)
        .then(({ simulation_id }) => {
          if (!simulation_id) throw new Error('Simulation could not be created');
          setSimulationId(simulation_id);
        })
        .catch(err => console.error('Failed to create simulation', err))
        .finally(() => { pending.current = null; });
    }
    return pending.current;
  };

  const handleStart = async () => {
    if (!simulationId) return;
    if (sendCommand('start')) return;
    await api.startSimulation(simulationId);
  };

  const handlePause = async () => {
    if (!simulationId) return;
    if (sendCommand('pause')) return;
    await api.pauseSimulation(simulationId);
  };

  const handleStep = async () => {
    if (!simulationId) return;
    if (sendCommand('step')) return;
    await api.stepSimulation(simulationId);
  };

  const handleReset = async () => {
    if (!simulationId) return;
    setDemoId(null);
    setDemoError('');
    if (sendCommand('reset')) return;
    await api.resetSimulation(simulationId);
  };

  const handleSpeedChange = async (speed: number) => {
    setSpeedMultiplier(speed);
    if (!simulationId) return;
    if (sendCommand('speed', speed)) return;
    await api.setSpeed(simulationId, speed);
  };

  const handleCreateTask = async (taskData: any) => {
    if (!simulationId) return;
    await api.createTask(simulationId, taskData);
  };

  const handleTriggerFault = async (robotId: string) => {
    if (!simulationId) return;
    await api.triggerFault(simulationId, robotId, 'Sensor occlusion / Motor drive stall');
  };

  const handleRecoverRobot = async (robotId: string) => {
    if (!simulationId) return;
    await api.recoverRobot(simulationId, robotId);
  };

  const handleCellClick = async (pos: Position) => {
    if (!state || !simulationId) return;

    const existingObs = state.grid.dynamic_obstacles.find((o) => o.x === pos.x && o.y === pos.y);
    if (existingObs) {
      await api.removeObstacle(simulationId, existingObs.id);
    } else {
      setSelectedCellAction(pos);
    }
  };

  const addObstacleAtPos = async (pos: Position) => {
    if (!simulationId) return;
    await api.addObstacle(simulationId, pos.x, pos.y);
    setSelectedCellAction(null);
  };

  return (
    <div className={`studio-shell min-h-screen font-sans flex flex-col transition-colors duration-300 ${theme === "dark" ? "bg-[var(--page)] text-[var(--copy)]" : "bg-slate-100 text-slate-900"}`}>
      {/* Top Main Navigation Header */}
      <header className="studio-nav app-header border-b sticky top-0 z-50 px-6 py-3 backdrop-blur transition-colors duration-300">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center space-x-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-cyan-600 to-sky-400 flex items-center justify-center shadow-lg shadow-cyan-500/20">
              <Bot className="w-5 h-5 text-white" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <h1 className="text-lg font-extrabold tracking-tight text-[var(--copy)] m-0">
                  FACTORY<span className="text-cyan-400">TWIN</span>
                </h1>

              </div>
              <p className="text-[11px] text-[var(--muted)] m-0">
                Factory simulation & inspection
              </p>
            </div>
          </div>

          <nav className="flex items-center space-x-1 bg-[var(--panel-muted)] p-1 rounded-lg border border-[var(--line)] text-xs">
            <button
              onClick={() => setActiveTab('factory')}
              className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-md font-medium transition-colors ${
                activeTab === 'factory'
                  ? 'bg-cyan-600 text-white shadow-sm'
                  : 'text-[var(--muted)] hover:text-[var(--copy)]'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Factory floor</span>
            </button>
            <button
              onClick={() => setActiveTab('inspection')}
              className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-md font-medium transition-colors ${
                activeTab === 'inspection'
                  ? 'bg-purple-600 text-white shadow-sm'
                  : 'text-[var(--muted)] hover:text-[var(--copy)]'
              }`}
            >
              <Microscope className="w-3.5 h-3.5" />
              <span>Inspection</span>
            </button>
            <button
              onClick={() => setActiveTab('analytics')}
              className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-md font-medium transition-colors ${
                activeTab === 'analytics'
                  ? 'bg-cyan-600 text-white shadow-sm'
                  : 'text-[var(--muted)] hover:text-[var(--copy)]'
              }`}
            >
              <BarChart2 className="w-3.5 h-3.5" />
              <span>Benchmarks</span>
            </button>
            <button
              onClick={() => setActiveTab('docs')}
              className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-md font-medium transition-colors ${
                activeTab === 'docs'
                  ? 'bg-slate-700 text-white shadow-sm'
                  : 'text-[var(--muted)] hover:text-[var(--copy)]'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>Architecture</span>
            </button>
          </nav>

          <div className="flex items-center gap-3">
            <button type="button" aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"} onClick={() => setTheme(theme === "dark" ? "light" : "dark")} className="theme-toggle inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium transition-all duration-200 hover:-translate-y-0.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-500">
              {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              <span>{theme === "dark" ? "Light mode" : "Dark mode"}</span>
            </button>
            <div className="flex items-center space-x-2 text-xs">
            <span
              className={`w-2 h-2 rounded-full ${
                isConnected ? 'bg-emerald-400 animate-pulse' : 'bg-rose-500'
              }`}
            ></span>
            <span className="font-mono text-[11px] text-[var(--muted)]">
              {isConnected ? 'Live connection' : 'Connecting'}
            </span>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-4 md:p-6 space-y-5">
        <section key={activeTab} className="studio-banner" aria-label="Current workspace">
          <img src={`/scenes/${activeTab}.webp`} alt="" />
          <h2>{{ factory: 'Factory floor', inspection: 'Optical inspection', analytics: 'Scheduler benchmarks', docs: 'System architecture' }[activeTab]}</h2>
        </section>
        {!state && activeTab === 'factory' && (
          <div className="flex flex-col items-center justify-center py-28 space-y-4">
            <div className="w-12 h-12 border-4 border-cyan-500/20 border-t-cyan-400 rounded-full animate-spin"></div>
            <div className="text-center space-y-1">
              <p className="text-[var(--copy)] font-semibold text-sm">Connecting to FactoryTwin Simulation Engine...</p>
              <p className="text-[var(--muted)] text-xs">Initializing multi-agent AGV fleet and digital twin floor</p>
            </div>
            <button
              onClick={() => initSimulation()}
              className="mt-2 text-xs bg-[var(--panel-muted)] hover:bg-slate-800 text-cyan-400 border border-slate-700 px-3.5 py-1.5 rounded-lg transition-colors shadow-sm"
            >
              Retry Connection
            </button>
          </div>
        )}

        {state && (
          <div className="floor-metrics grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6">
            <div className="bg-[var(--panel)] border border-[var(--line)] p-3 rounded-xl shadow-lg">
              <span className="text-[10px] text-[var(--muted)] font-mono uppercase tracking-wider block">Simulation Clock</span>
              <span className="text-xl font-bold font-mono text-cyan-400">
                TICK {state.tick.toString().padStart(3, '0')}
              </span>
            </div>

            <div className="bg-[var(--panel)] border border-[var(--line)] p-3 rounded-xl shadow-lg">
              <span className="text-[10px] text-[var(--muted)] font-mono uppercase tracking-wider block">Fleet Status</span>
              <span className="text-xl font-bold font-mono text-[var(--copy)]">
                {Object.values(state.robots).filter((r) => r.status === 'MOVING').length} / {Object.keys(state.robots).length} Active
              </span>
            </div>

            <div className="bg-[var(--panel)] border border-[var(--line)] p-3 rounded-xl shadow-lg">
              <span className="text-[10px] text-[var(--muted)] font-mono uppercase tracking-wider block">Tasks Completed</span>
              <span className="text-xl font-bold font-mono text-emerald-400">
                {state.metrics.tasks_completed} <span className="text-xs text-[var(--muted)] font-normal">({state.metrics.tasks_created} total)</span>
              </span>
            </div>

            <div className="bg-[var(--panel)] border border-[var(--line)] p-3 rounded-xl shadow-lg">
              <span className="text-[10px] text-[var(--muted)] font-mono uppercase tracking-wider block">Throughput</span>
              <span className="text-xl font-bold font-mono text-cyan-300">
                {state.metrics.throughput_per_100_ticks.toFixed(1)} <span className="text-xs text-[var(--muted)]">/100t</span>
              </span>
            </div>

            <div className="bg-[var(--panel)] border border-[var(--line)] p-3 rounded-xl shadow-lg">
              <span className="text-[10px] text-[var(--muted)] font-mono uppercase tracking-wider block">Conflicts Prevented</span>
              <span className="text-xl font-bold font-mono text-amber-400">
                {state.metrics.conflicts_prevented}
              </span>
            </div>

            <div className="bg-[var(--panel)] border border-emerald-900/50 p-3 rounded-xl shadow-lg bg-emerald-950/10">
              <span className="text-[10px] text-[var(--muted)] font-mono uppercase tracking-wider block">Actual Collisions</span>
              <span className="text-xl font-bold font-mono text-emerald-400 flex items-center space-x-1">
                <ShieldCheck className="w-4 h-4 text-emerald-400 inline" />
                <span>{state.metrics.actual_collisions}</span>
              </span>
            </div>
          </div>
        )}

        {/* TAB 1: Digital Twin Floor */}
        {activeTab === 'factory' && state && (
          <div className="space-y-4">
            <div className="bg-[var(--panel)] border border-[var(--line)] rounded-xl p-3.5 shadow-xl flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center space-x-2">
                {state.is_running ? (
                  <button
                    onClick={handlePause}
                    className="flex items-center space-x-1.5 bg-amber-600 hover:bg-amber-500 text-white font-semibold text-xs px-3.5 py-1.5 rounded-lg shadow-md transition-colors"
                  >
                    <Pause className="w-3.5 h-3.5" />
                    <span>Pause</span>
                  </button>
                ) : (
                  <button
                    onClick={handleStart}
                    className="flex items-center space-x-1.5 bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs px-3.5 py-1.5 rounded-lg shadow-md transition-colors"
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>Run Simulation</span>
                  </button>
                )}

                <button
                  onClick={handleStep}
                  disabled={state.is_running}
                  className="flex items-center space-x-1 bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-[var(--copy)] text-xs px-3 py-1.5 rounded-lg border border-slate-700 transition-colors"
                  title="Advance single discrete tick"
                >
                  <SkipForward className="w-3.5 h-3.5 text-cyan-400" />
                  <span>Step (+1 Tick)</span>
                </button>

                <button
                  onClick={handleReset}
                  className="flex items-center space-x-1 bg-slate-800 hover:bg-slate-700 text-[var(--copy)] text-xs px-3 py-1.5 rounded-lg border border-slate-700 transition-colors"
                  title="Reset clock and fleet state"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset</span>
                </button>
              </div>

              <div className="flex items-center space-x-4 text-xs">
                <div className="flex items-center space-x-1 bg-[var(--panel-muted)] border border-[var(--line)] p-1 rounded-lg">
                  <span className="text-[11px] text-[var(--muted)] px-1 font-mono">Speed:</span>
                  {[0.5, 1.0, 2.0, 5.0].map((s) => (
                    <button
                      key={s}
                      onClick={() => handleSpeedChange(s)}
                      className={`px-2 py-0.5 rounded font-mono text-[10px] ${
                        speedMultiplier === s
                          ? 'bg-cyan-600 text-white font-bold'
                          : 'text-[var(--muted)] hover:text-[var(--copy)]'
                      }`}
                    >
                      {s}x
                    </button>
                  ))}
                </div>

                <div className="bg-[var(--panel-muted)] border border-[var(--line)] px-2.5 py-1 rounded-lg flex items-center space-x-1.5">
                  <span className="text-[11px] text-[var(--muted)] font-mono">Policy:</span>
                  <span className="text-cyan-400 font-bold font-mono text-[11px]">
                    {state.scheduling_policy}
                  </span>
                </div>
              </div>
            </div>

            <div className="floor-workspace">
            <FactoryMapCanvas
              grid={state.grid}
              running={state.is_running}
              completedDelivery={demo?.status === 'COMPLETED' ? demo : undefined}
              robots={state.robots}
              tasks={state.tasks}
              selectedRobotId={selectedRobotId}
              onSelectRobot={setSelectedRobotId}
              onCellClick={handleCellClick}
            />
            <section aria-label="Guided robot delivery" className="delivery-card" data-complete={demo?.status === 'COMPLETED'}>
              <div className="delivery-heading">
                <span className="delivery-emblem" aria-hidden="true">
                  {demo?.status === 'COMPLETED' ? <Check className="delivery-check" /> : <Route />}
                </span>
                <h2>Guided delivery</h2>
              </div>
              <ol className="delivery-stops" aria-label="Delivery route">
                <li><small>Pickup</small><strong>Pickup A</strong></li>
                <li><small>Destination</small><strong>Outbound Bay 1</strong></li>
              </ol>
              <div className="delivery-outcome">
                {demoId && (
                  <p aria-live="polite" className="delivery-status">
                    {demoRobot && <strong>{demoRobot} · </strong>}
                    {demo ? ({
                      PENDING: 'Waiting for a robot', ASSIGNED: 'Heading to Pickup A',
                      PICKING_UP: 'Picking up the shipment', DELIVERING: 'Delivering to Outbound Bay 1',
                      INSPECTION_PENDING: 'Waiting for inspection', COMPLETED: 'Delivery complete',
                      FAILED: demo.failure_reason || 'Delivery failed', CANCELLED: 'Delivery cancelled',
                    })[demo.status] : 'Waiting for dispatch'}
                    {demo?.status === 'COMPLETED' && demo.completed_at_tick != null && (
                      <span> · {demo.completed_at_tick - demo.created_at_tick} ticks from dispatch</span>
                    )}
                  </p>
                )}
                {demoError && <p role="alert" className="mt-1 text-xs text-amber-300">{demoError}</p>}
              </div>
              <button onClick={runDemo} disabled={launchingDemo || Boolean(demoId && !demoFinished)}
                className="delivery-action">
                {demoFinished ? <RotateCcw size={15} /> : <Play size={15} />}
                {launchingDemo ? 'Starting…' : demoFinished ? 'Run again' : demoId ? 'Demo in progress' : 'Run a demo'}
              </button>
            </section>
            </div>

            <AisleExperiment />

            {selectedCellAction && (
              <div className="bg-[var(--panel-muted)] border border-cyan-800 p-3 rounded-lg flex items-center justify-between text-xs animate-fadeIn">
                <div className="flex items-center space-x-2">
                  <AlertTriangle className="w-4 h-4 text-amber-400" />
                  <span>
                    Selected Coordinate: <strong className="font-mono text-cyan-400">({selectedCellAction.x}, {selectedCellAction.y})</strong>
                  </span>
                </div>
                <div className="flex items-center space-x-2">
                  <button
                    onClick={() => addObstacleAtPos(selectedCellAction)}
                    className="bg-rose-600 hover:bg-rose-500 text-white px-3 py-1 rounded text-xs font-semibold"
                  >
                    Place Temporary Blockage
                  </button>
                  <button
                    onClick={() => setSelectedCellAction(null)}
                    className="text-[var(--muted)] hover:text-[var(--copy)] px-2"
                  >
                    Dismiss
                  </button>
                </div>
              </div>
            )}

            <RobotStatusCards
              robots={state.robots}
              selectedRobotId={selectedRobotId}
              onSelectRobot={setSelectedRobotId}
              onTriggerFault={handleTriggerFault}
              onRecoverRobot={handleRecoverRobot}
            />

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <TaskManagementPanel tasks={state.tasks} onCreateTask={handleCreateTask} />
              <EventFeed events={eventFeed.length > 0 ? eventFeed : state.recent_events} />
            </div>
          </div>
        )}

        {/* TAB 2: AI Vision QC Workstation */}
        {activeTab === 'inspection' && <InspectionWorkstation />}

        {/* TAB 3: Algorithm Benchmarks */}
        {activeTab === 'analytics' && <AnalyticsDashboard />}

        {/* TAB 4: Architecture & Engineering Guide */}
        {activeTab === 'docs' && (
          <div className="bg-[var(--panel)] border border-[var(--line)] rounded-xl p-6 shadow-2xl text-[var(--copy)] text-sm space-y-6">
            <div>
              <h2 className="text-xl font-bold text-white mb-2">FactoryTwin Engineering & System Architecture</h2>
              <p className="text-[var(--muted)] text-xs">
                A deterministic digital twin simulation engine paired with real computer vision defect classification.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
              <div className="p-4 bg-[var(--panel-muted)] border border-[var(--line)] rounded-lg space-y-2">
                <h3 className="font-bold text-cyan-400 text-sm flex items-center space-x-1.5">
                  <Zap className="w-4 h-4" />
                  <span>A* Pathfinding & Heuristics</span>
                </h3>
                <p className="text-xs text-[var(--muted)] leading-relaxed">
                  Pure Python implementation with admissible Manhattan distance heuristic <code className="text-cyan-300">h(n) = |&Delta;x| + |&Delta;y|</code>.
                  Tested against BFS baseline to verify optimal path cost on unweighted grid. Supports dynamic coordinate exclusions.
                </p>
              </div>

              <div className="p-4 bg-[var(--panel-muted)] border border-[var(--line)] rounded-lg space-y-2">
                <h3 className="font-bold text-purple-400 text-sm flex items-center space-x-1.5">
                  <ShieldCheck className="w-4 h-4" />
                  <span>Multi-Agent Collision Safety</span>
                </h3>
                <p className="text-xs text-[var(--muted)] leading-relaxed">
                  Centralized Movement Coordinator enforces two critical invariants:
                  zero simultaneous vertex occupancy (two AGVs in same cell), and zero head-on edge swaps.
                  Bounded waiting triggers dynamic route replanning around stalled blockers.
                </p>
              </div>

              <div className="p-4 bg-[var(--panel-muted)] border border-[var(--line)] rounded-lg space-y-2">
                <h3 className="font-bold text-emerald-400 text-sm flex items-center space-x-1.5">
                  <Microscope className="w-4 h-4" />
                  <span>Automated Optical Inspection (AOI)</span>
                </h3>
                <p className="text-xs text-[var(--muted)] leading-relaxed">
                  Real OpenCV differential analysis against nominal Golden CAD templates. Extracts morphological fissure contours,
                  calculates defect area, and produces localized visual bounding box annotations with calibrated anomaly scores.
                </p>
              </div>
            </div>

            <div className="p-4 bg-[var(--panel-muted)] border border-[var(--line)] rounded-lg space-y-2 text-xs">
              <h4 className="font-semibold text-[var(--copy)]">Pluggable Task Scheduling Strategies</h4>
              <ul className="list-disc pl-5 space-y-1 text-[var(--muted)]">
                <li>
                  <strong className="text-[var(--copy)]">FIFO (First-In, First-Out):</strong> Dispatches tasks strictly in order of creation timestamp to the first idle AGV in fleet order.
                </li>
                <li>
                  <strong className="text-cyan-400">Nearest Available Robot (Shortest-Path Distance):</strong> Computes true topological route distance via A* from all idle AGVs to pickup points, minimizing fleet travel latency by ~24%.
                </li>
              </ul>
            </div>
          </div>
        )}
      </main>

      {/* Footer */}
      <footer className="border-t border-[var(--line)] py-4 px-6 text-center text-xs text-[var(--muted)]">
        FactoryTwin &bull; Intelligent Manufacturing Simulation & AI Inspection Platform &bull; Built with FastAPI, WebSockets, OpenCV, React, and Tailwind CSS.
      </footer>
    </div>
  );
}

