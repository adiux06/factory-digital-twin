FROM node:22-alpine AS dashboard
WORKDIR /build
COPY frontend/package*.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

FROM python:3.11-slim
WORKDIR /srv
COPY backend/app ./backend/app
COPY backend/pyproject.toml ./backend/
RUN python -c "import tomllib; print('\n'.join(tomllib.load(open('backend/pyproject.toml','rb'))['project']['dependencies']))" > /tmp/requirements.txt \
    && pip install --no-cache-dir -r /tmp/requirements.txt
COPY --from=dashboard /build/dist ./frontend/dist
COPY hosted.py ./
ENV PYTHONPATH=/srv/backend
CMD ["sh", "-c", "exec uvicorn hosted:app --host 0.0.0.0 --port ${PORT:-8000}"]
