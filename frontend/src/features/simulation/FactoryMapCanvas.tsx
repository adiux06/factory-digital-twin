import React, { useState } from 'react';
import type { GridMapData, Robot, Position, Task } from '../../types';

interface FactoryMapProps {
  grid: GridMapData;
  robots: Record<string, Robot>;
  tasks: Record<string, Task>;
  running: boolean;
  completedDelivery?: Task;
  selectedRobotId: string | null;
  onSelectRobot: (robotId: string | null) => void;
  onCellClick: (pos: Position) => void;
}

export const FactoryMapCanvas: React.FC<FactoryMapProps> = ({
  grid,
  completedDelivery,
  tasks,
  running,
  robots,
  selectedRobotId,
  onSelectRobot,
  onCellClick,
}) => {
  const [hoveredCell, setHoveredCell] = useState<Position | null>(null);

  const cellSize = 38;
  const mapWidth = grid.width * cellSize;
  const mapHeight = grid.height * cellSize;

  const selected = selectedRobotId ? robots[selectedRobotId] : undefined;
  const job = selected?.task_id ? tasks[selected.task_id] : undefined;
  const collecting = job?.status === 'ASSIGNED' || job?.status === 'PICKING_UP';
  const nextStop = collecting ? job?.pickup_location : job?.status === 'DELIVERING' ? job.destination : undefined;
  const stations = collecting ? grid.pickup_stations : grid.delivery_stations;
  const station = Object.entries(stations).find(([, point]) => point.x === nextStop?.x && point.y === nextStop?.y);
  const stopLabel = station?.[0].replace(/_/g, ' ') ?? (nextStop && `(${nextStop.x}, ${nextStop.y})`);

  function activity(robot: Robot) {
    if (robot.status === 'FAULTED') return robot.current_fault || 'Robot fault. Recovery required.';
    if (!running) return 'Simulation paused. Use Run Simulation to advance the clock.';
    if (robot.status === 'WAITING') return 'Waiting for a clear route.';
    if (robot.status === 'INSPECTING') return 'Waiting for quality inspection.';
    if (robot.status === 'IDLE') return robot.tasks_completed ? 'Delivery complete. Available for another job.' : 'Available for a job.';
    if (robot.status === 'COMPLETED') return 'Arrived at the waypoint.';
    return collecting ? 'Travelling to collect the shipment.' : job?.status === 'DELIVERING' ? 'Carrying the shipment to its destination.' : 'Following the assigned route.';
  }

  // Static obstacle set for fast lookup
  const staticObstacleSet = new Set(
    grid.static_obstacles.map((p) => `${p.x},${p.y}`)
  );

  // Dynamic obstacle map
  const dynamicObstaclesMap = new Map<string, string>();
  grid.dynamic_obstacles.forEach((obs) => {
    dynamicObstaclesMap.set(`${obs.x},${obs.y}`, obs.id);
  });

  // Station lookups
  const isPickup = (x: number, y: number) =>
    Object.values(grid.pickup_stations).some((p) => p.x === x && p.y === y);
  const isDelivery = (x: number, y: number) =>
    Object.values(grid.delivery_stations).some((p) => p.x === x && p.y === y);
  const isInspection = (x: number, y: number) =>
    Object.values(grid.inspection_stations).some((p) => p.x === x && p.y === y);
  const isWorkstation = (x: number, y: number) =>
    Object.values(grid.workstations).some((p) => p.x === x && p.y === y);
  const isCharging = (x: number, y: number) =>
    Object.values(grid.charging_stations).some((p) => p.x === x && p.y === y);

  // Status colors for robots
  const getRobotColor = (status: string) => {
    switch (status) {
      case 'MOVING':
        return '#06b6d4'; // Cyan
      case 'WAITING':
        return '#f59e0b'; // Amber
      case 'INSPECTING':
        return '#a855f7'; // Purple
      case 'FAULTED':
        return '#ef4444'; // Red
      case 'COMPLETED':
        return '#10b981'; // Emerald
      default:
        return '#64748b'; // Slate
    }
  };

  return (
    <div className="floor-board relative bg-[var(--panel)] border border-[var(--line)] rounded-xl p-3 shadow-2xl overflow-auto select-none">
      {/* Top Map Header & Legend */}
      <div className="flex flex-wrap items-center justify-between pb-3 mb-2 border-b border-[var(--line)] text-xs text-[var(--muted)] gap-2">
        <div className="flex items-center space-x-2">
          <span className="font-mono font-medium text-cyan-400 uppercase tracking-wider">
            Factory floor
          </span>
          <span className="text-slate-600">|</span>
          <span>
            {grid.width} × {grid.height}
          </span>
          {hoveredCell && (
            <span className="bg-slate-800 text-[var(--copy)] px-2 py-0.5 rounded font-mono">
              X:{hoveredCell.x} Y:{hoveredCell.y}
            </span>
          )}
        </div>

        {/* Legend pills */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center space-x-1.5">
            <span className="w-3 h-3 rounded-sm bg-slate-800 border border-slate-600 inline-block"></span>
            <span>Shelving Rack</span>
          </div>
          <div className="flex items-center space-x-1.5">
            <span className="w-3 h-3 rounded-sm bg-amber-500/20 border border-amber-500 inline-block"></span>
            <span>Pickup Bay</span>
          </div>
          <div className="flex items-center space-x-1.5">
            <span className="w-3 h-3 rounded-sm bg-emerald-500/20 border border-emerald-500 inline-block"></span>
            <span>Delivery Bay</span>
          </div>
          <div className="flex items-center space-x-1.5">
            <span className="w-3 h-3 rounded-sm bg-purple-500/20 border border-purple-500 inline-block"></span>
            <span>QC Vision Bay</span>
          </div>
          <div className="flex items-center space-x-1.5">
            <span className="w-3 h-3 rounded-sm bg-rose-500/30 border border-rose-500 inline-block"></span>
            <span>Blockage</span>
          </div>
        </div>
      </div>

      {/* SVG Canvas Map */}
      <div className="floor-surface flex justify-center">
        <svg
          viewBox={`0 0 ${mapWidth} ${mapHeight}`}
          width={mapWidth}
          height={mapHeight}
          className="floor-map rounded-lg"
        >
          {/* Subtle Grid Lines & Background Cells */}
          {Array.from({ length: grid.height }).map((_, y) =>
            Array.from({ length: grid.width }).map((_, x) => {
              const key = `${x},${y}`;
              const isWall = staticObstacleSet.has(key);
              const isDynamic = dynamicObstaclesMap.has(key);
              const pickup = isPickup(x, y);
              const delivery = isDelivery(x, y);
              const inspection = isInspection(x, y);
              const workstation = isWorkstation(x, y);
              const charging = isCharging(x, y);

              let fillColor = 'var(--floor-cell)';
              let strokeColor = 'var(--floor-grid)';

              if (isWall) {
                fillColor = 'var(--rack-fill)';
                strokeColor = 'var(--rack-line)';
              } else if (isDynamic) {
                fillColor = '#881337'; // Rose hazard
                strokeColor = '#f43f5e';
              } else if (inspection) {
                fillColor = '#3b0764'; // Deep purple
                strokeColor = '#a855f7';
              } else if (pickup) {
                fillColor = '#451a03'; // Amber
                strokeColor = '#f59e0b';
              } else if (delivery) {
                fillColor = '#064e3b'; // Emerald
                strokeColor = '#10b981';
              } else if (workstation) {
                fillColor = '#172554'; // Blue
                strokeColor = '#3b82f6';
              } else if (charging) {
                fillColor = '#1c1917';
                strokeColor = '#eab308';
              }

              return (
                <g key={key}>
                  <rect
                    x={x * cellSize}
                    y={y * cellSize}
                    width={cellSize}
                    height={cellSize}
                    fill={fillColor}
                    stroke={strokeColor}
                    strokeWidth={0.7}
                    className="cursor-pointer transition-colors duration-150 hover:opacity-85"
                    onClick={() => onCellClick({ x, y })}
                    onMouseEnter={() => setHoveredCell({ x, y })}
                    onMouseLeave={() => setHoveredCell(null)}
                  />

                  {/* Icon overlays for stations */}
                  {isWall && (
                    <line
                      x1={x * cellSize + 4}
                      y1={y * cellSize + 4}
                      x2={(x + 1) * cellSize - 4}
                      y2={(y + 1) * cellSize - 4}
                      stroke="var(--rack-line)" pointerEvents="none"
                      strokeWidth={1.5}
                    />
                  )}

                  {isDynamic && (
                    <text
                      x={x * cellSize + cellSize / 2}
                      y={y * cellSize + cellSize / 2 + 4}
                      textAnchor="middle"
                      fill="#f43f5e"
                      fontSize="14"
                      fontWeight="bold"
                    >
                      &times;
                    </text>
                  )}

                  {inspection && (
                    <text
                      x={x * cellSize + cellSize / 2}
                      y={y * cellSize + cellSize / 2 + 3}
                      textAnchor="middle"
                      fill="#c084fc"
                      fontSize="10"
                      fontWeight="bold"
                    >
                      QC
                    </text>
                  )}

                  {pickup && (
                    <text
                      x={x * cellSize + cellSize / 2}
                      y={y * cellSize + cellSize / 2 + 3}
                      textAnchor="middle"
                      fill="#fbbf24"
                      fontSize="10"
                      fontWeight="bold"
                    >
                      IN
                    </text>
                  )}

                  {delivery && (
                    <text
                      x={x * cellSize + cellSize / 2}
                      y={y * cellSize + cellSize / 2 + 3}
                      textAnchor="middle"
                      fill="#34d399"
                      fontSize="10"
                      fontWeight="bold"
                    >
                      OUT
                    </text>
                  )}

                  {charging && (
                    <text
                      x={x * cellSize + cellSize / 2}
                      y={y * cellSize + cellSize / 2 + 3}
                      textAnchor="middle"
                      fill="#facc15"
                      fontSize="11"
                    >
                      ⚡
                    </text>
                  )}
                </g>
              );
            })
          )}

          {nextStop && (
            <rect pointerEvents="none" x={nextStop.x * cellSize + 2} y={nextStop.y * cellSize + 2}
              width={cellSize - 4} height={cellSize - 4} rx="5" fill="none"
              stroke="var(--accent)" strokeWidth="3" strokeDasharray="5 2" />
          )}

          {/* Planned Paths of Robots */}
          {Object.values(robots).map((robot) => {
            if (!robot.planned_path || robot.planned_path.length < 2) return null;
            const points = robot.planned_path
              .slice(robot.path_index)
              .map(
                (p) =>
                  `${p.x * cellSize + cellSize / 2},${p.y * cellSize + cellSize / 2}`
              )
              .join(' ');

            const isSelected = selectedRobotId === robot.id;
            return (
              <polyline
                key={`path-${robot.id}`}
                points={points}
                fill="none"
                stroke={isSelected ? '#38bdf8' : '#0284c7'}
                strokeWidth={isSelected ? 2.8 : 1.6}
                strokeDasharray="4 3"
                opacity={isSelected ? 0.95 : 0.6}
              />
            );
          })}

          {/* Robots Render */}
          {Object.values(robots).map((robot) => {
            const rx = robot.position.x * cellSize + cellSize / 2;
            const ry = robot.position.y * cellSize + cellSize / 2;
            const color = getRobotColor(robot.status);
            const isSelected = selectedRobotId === robot.id;

            return (
              <g
                key={robot.id}
                className="floor-robot cursor-pointer"
                style={{ transform: `translate(${rx}px, ${ry}px)` }}
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectRobot(robot.id);
                }}
              >
                {isSelected && (
                  <circle
                    cx={0}
                    cy={0}
                    r={cellSize / 2 + 4}
                    fill="none"
                    stroke="#38bdf8"
                    strokeWidth={2}
                    className="animate-pulse"
                    opacity={0.8}
                  />
                )}

                <circle
                  cx={0}
                  cy={0}
                  r={cellSize / 2 - 3}
                  fill="#0f172a"
                  stroke={color}
                  strokeWidth={2.4}
                />

                <circle cx={0} cy={0} r={cellSize / 2 - 7} fill={color} opacity={0.25} />

                <text
                  x={0}
                  y={3.5}
                  textAnchor="middle"
                  fill="#f8fafc"
                  fontSize="9"
                  fontFamily="monospace"
                  fontWeight="bold"
                >
                  {robot.id.replace('AGV-', '')}
                </text>
              </g>
            );
          })}
          {completedDelivery && (
            <g key={completedDelivery.id} pointerEvents="none" aria-hidden="true"
              transform={`translate(${(completedDelivery.destination.x + 0.5) * cellSize} ${(completedDelivery.destination.y + 0.5) * cellSize})`}>
              <circle className="arrival-ring" r={cellSize * 0.5} fill="none" stroke="var(--arrival)" strokeWidth="2" />
            </g>
          )}
        </svg>
      </div>

      <div className="mt-2 text-center text-[11px] text-[var(--muted)] font-sans">
        {selected ? (
          <p role="status"><strong>{selected.id}</strong> · {activity(selected)}
            {nextStop && <span> Next stop (outlined): {stopLabel}.</span>}
          </p>
        ) : 'Select a robot to see its activity and next stop. Select a floor cell to place a barrier.'}
      </div>
    </div>
  );
};
