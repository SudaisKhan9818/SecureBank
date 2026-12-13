FROM python:3.14-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    CHROMA_DB_DIR=/data/chroma_db

WORKDIR /app

COPY requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt \
    && useradd --system --create-home --uid 10001 ragapp \
    && mkdir -p /data/chroma_db \
    && chown -R ragapp:ragapp /app /data

COPY app.py graph.py state.py ingest.py ./
COPY nodes/ ./nodes/
COPY knowledge/ ./knowledge/

USER ragapp
EXPOSE 8001

CMD ["sh", "-c", "exec uvicorn app:app --host 0.0.0.0 --port ${PORT:-8001}"]
