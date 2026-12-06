from functools import lru_cache

from app.simulation.engine import SimulationEngine
from app.simulation.grid import Position
from app.simulation.task import Task


@lru_cache(maxsize=1)
def aisle_comparison():
    """Replay the same single-robot delivery with and without a blocked aisle."""
    def run(block=None):
        engine = SimulationEngine()
        pickup = engine.grid.pickup_stations["PICKUP_A"]
        bay = engine.grid.delivery_stations["BAY_OUT_1"]
        robot = engine.add_robot("Demo", Position(x=1, y=3))
        task = Task(id="Delivery", pickup_location=pickup, destination=bay)
        engine.add_task(task)
        if block is not None:
            engine.add_dynamic_obstacle("Barrier", block)
        trail = [robot.position]
        for _ in range(100):
            engine.step()
            trail.append(robot.position)
            if task.completed_at_tick is not None:
                return trail, engine.grid
        raise RuntimeError("Guided delivery did not finish")

    original, grid = run()
    block = original[len(original) // 2]
    detour, _ = run(block)
    return {
        "original": original, "detour": detour, "block": block,
        "walls": sorted(grid.static_obstacles, key=lambda p: (p.y, p.x)),
        "width": grid.width, "height": grid.height,
    }
