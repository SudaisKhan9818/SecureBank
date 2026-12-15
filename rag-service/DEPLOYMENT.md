# Deploying SecurePay RAG with a Vercel frontend

The LangGraph/FastAPI RAG service is a separate process. Vercel hosts the Next.js frontend and its route handler; it does not start this FastAPI app or provide a persistent local Chroma directory. Deploy the RAG container to a service that supports a persistent disk, then point Vercel at that HTTPS service.

## RAG service

Build the image using `rag-service/` as the Docker build context. Mount a persistent disk at `/data`. Configure these runtime variables in the RAG host's secret/configuration settings:

- `GEMINI_API_KEY`: Gemini API key; never put it in the image or repository.
- `RAG_SERVICE_TOKEN`: a long random shared secret used only between the Next.js server route and this RAG service.
- `CHROMA_PATH=/data/chroma`: persistent Chroma data directory. The image defaults to this absolute path. For compatibility, `CHROMA_DB_PATH`, `PERSIST_DIRECTORY`, and the older `CHROMA_DB_DIR` name are also accepted, in that order after `CHROMA_PATH`.
- `PORT`: set by SnapDeploy/managed container platforms; otherwise the service listens on `10000`.

Before serving traffic on a new/empty persistent disk, run `python ingest.py --rebuild` once as a deployment/release job with the same `GEMINI_API_KEY` and mounted `/data` volume. This builds the `securebank_knowledge` collection from only the six allowlisted Markdown files. **Ingestion is not run at service startup**; run the rebuild manually when approved knowledge changes. The local `chroma_db/` is intentionally excluded from the image and Git.

The RAG `/ask` endpoint requires `Authorization: Bearer <RAG_SERVICE_TOKEN>` when that token is configured. Without a token, it only accepts loopback/local test traffic. `/health` reports process health without checking API keys or Chroma; if Gemini credentials or knowledge are unavailable, `/ask` returns the safe fallback. RAG is called server-to-server by the Next.js route, so browser CORS configuration is not needed on this service. Keep the RAG service on HTTPS and do not expose its secrets in client-side variables.

## .NET API service on Render

The repository now includes `SecurePay.API/Dockerfile`. In Render, create a Docker Web Service with the repository root as its Docker build context and `SecurePay.API/Dockerfile` as its Dockerfile path. The image listens on port `10000`.

The current API code still uses SQLite. For a single-instance CV/demo service, attach a **paid persistent disk** to the API service and set `ConnectionStrings__DefaultConnection=Data Source=/var/data/securepay.db`. Set `Database__ApplyMigrationsAtStartup=true` only while running one API instance; do not scale that SQLite-backed service horizontally. Production JWT/CNIC encryption keys and exact CORS origins must be configured as Render secrets/environment variables as described in the root README.

The Postgres resource shown in the dashboard is **not plug-and-play with the current API**: the API project uses EF Core SQLite. To use Render Postgres, first replace the SQLite provider with Npgsql, add/test provider-appropriate migrations, and update the connection configuration. Do not point the existing SQLite provider at a Postgres URL.

## Vercel frontend

Set the Vercel project's **Root Directory** to `SecurePayWebInterface`.

Set these server/project environment variables in Vercel (Production, Preview as needed):

- `NEXT_PUBLIC_API_URL=https://<your-api-host>/api`
- `RAG_SERVICE_URL=https://<your-rag-host>/ask`
- `RAG_SERVICE_TOKEN=<the-same-secret-configured-on-the-rag-host>`

`RAG_SERVICE_TOKEN` is server-side only; do not prefix it with `NEXT_PUBLIC_`. The frontend route first validates the signed-in session with the .NET API, then forwards only the question to RAG. The .NET API must also be separately deployed with its production secrets, exact HTTPS CORS origin, and persistent database storage.

After configuring the environment, redeploy Vercel and verify `/health` on the RAG host, then sign in on the deployed site and ask a documented SecurePay help question. Vercel deployment alone is not sufficient to make RAG work.

## Local development

Run .NET, Next.js, and `uvicorn app:app --host 127.0.0.1 --port 8001` in separate terminals. Local development may omit `RAG_SERVICE_TOKEN`; the RAG API then accepts only loopback requests. Keep valid Gemini credentials in the ignored local `rag-service/.env` file, never in Git.
