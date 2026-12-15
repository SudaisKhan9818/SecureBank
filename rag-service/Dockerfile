FROM python:3.11-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    CHROMA_PATH=/data/chroma \
    PORT=10000

WORKDIR /app

COPY requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt \
    && useradd --system --create-home --uid 10001 ragapp \
    && mkdir -p /data/chroma \
    && chown -R ragapp:ragapp /app /data

COPY app.py main.py graph.py state.py ingest.py ./
COPY nodes/ ./nodes/
COPY knowledge/ ./knowledge/

USER ragapp
EXPOSE 10000

CMD ["sh", "-c", "exec uvicorn main:app --host 0.0.0.0 --port ${PORT:-10000}"]
