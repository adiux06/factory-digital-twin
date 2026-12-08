from pathlib import Path

from fastapi.staticfiles import StaticFiles
from app.main import app

frontend = Path(__file__).resolve().parent / "frontend" / "dist"
app.mount("/", StaticFiles(directory=frontend, html=True), name="dashboard")
