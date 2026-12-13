# SecureBank Knowledge RAG — Pre-build Safety & Chunk Review

## Purpose and hard boundary

This document is the gate before any RAG implementation or ingestion. The assistant is a **public procedural knowledge helper only**. It is not an account assistant, financial decision-maker, payment actor, or replacement for the SecurePay API. It must not connect to application storage or retrieve information about any user. This is a demo learning application, not a bank; there is no Raast/IBFT or real settlement.

## Approved source scan (allowlist only)

The knowledge authoring pass may consult only:

1. `README.md`: the SQLite description (general facts only), Security configuration (configuration **names only**, never values), and Spending tools endpoint **names and purposes only**.
2. `Readme.txt`: sections 1, 2, 3, 5, 6 and 8 only, for demo purpose, project map, UI names, general auth/workflow steps and security controls.
3. `SecurePayWebInterface/app/*/page.tsx`: only to confirm visible page/button labels and user-facing navigation. Do not copy code, API logic, identifiers or data into the knowledge base.

The authoring pass must not crawl the repository. It must never open or ingest the SQLite database, environment/configuration secret files, migrations, scripts, backend source, or auth/API client source. Source-code reading for later integration work is not permission to use source code as RAG content.

## Forbidden content

Never place in `knowledge/`, chunks, embeddings, prompts, model requests, test fixtures, or logs: database rows or counts; real or partial CNIC/PAN/account identifiers; names/emails; balances or transaction history; password hashes, JWTs/cookies, keys, connection strings, or secret values; admin/KYC records; source-code excerpts; or user-specific data. Even a user asking about their own account is outside this RAG's scope.

The only permitted examples are clearly fake placeholders, e.g. `PK00-XXXX-1234`, `Rs 1,000 (example)`, `XXXXX-XXXXXXX-4`, and `**** **** **** 1234`. Do not use actual local URLs with ports as secrets; the prompt's localhost example is documentation only.

## Knowledge-file/chunk map

Exactly six authored Markdown knowledge files belong under `rag-service/knowledge/`:

| File | Topic boundaries / planned headings |
|---|---|
| `01-account-creation.md` | Demo scope; registration; password rule; login/logout; 15-minute session; CSRF; CNIC purpose and masking |
| `02-send-money-transfer.md` | Navigation; transfer steps; positive amount; own-account restriction; idempotency in plain language; common failures |
| `03-add-money-funding-withdrawal.md` | Funding request; simulated review states; rejection; cash withdrawal request/approval; no real bank settlement |
| `04-cards.md` | Debit/credit types and one-active-of-each limit; create; freeze/unfreeze; close; pay; PAN/CVV boundaries |
| `05-bills-alerts-categories.md` | Bill reminder lifecycle; category list/correction; monthly summary; spending alert types/read state |
| `06-security-faq-demo-limits.md` | Demo limitations; local SQLite (general only); encryption/masking; chat secret policy; admin MFA gap; legacy invoice distinction |

Authoring target from the supplied prompt: 800–1,500 words per file, simple English + Roman Urdu, step-by-step, synthetic examples only. Every file ends exactly with: `This is a demo app. For your own balance/transactions, check Dashboard.`

Chunking is permitted **only after** these six files pass review. Split on `##`/`###`, then token-limit long sections. Target 500–800 tokens, 100-token overlap, one topic per chunk; metadata is only `{source_file, heading, chunk_index}`. Expected 30–45 chunks; over 60 means revisit the chunking. The ingester must reject prohibited identifier patterns before any embedding request. Never chunk this preflight file or any other repository file.

## Data-scan checklist and release gates

- [ ] Source allowlist observed; no whole-repository crawl.
- [ ] Exactly the six expected knowledge files exist; no extra knowledge source.
- [ ] Manual content scan finds no actual identity/payment/account data, secrets, source code, or user-specific examples.
- [ ] Automated guard rejects CNIC-shaped strings and 16-digit PAN-shaped strings before network calls.
- [ ] Dry-run chunk inventory shows source, heading, index, token count; it does not print or log sensitive matches.
- [ ] Chunk count is 30–45 (or deviations are reviewed); each chunk has one topic and the configured overlap.
- [ ] Only sanitized chunks are sent to the embedding provider; only `chunk_text`, `source_file`, `heading`, and embedding are persisted.
- [ ] Vector store is `rag-service/chroma_db/`, collection `securebank_knowledge`; never the SecurePay SQLite DB.
- [ ] No database/user-data node or user identifier enters the graph or Gemini request.
- [ ] Refusal, retrieval, answer-guard, API authorization/CSRF, rate limit and UI flows are tested before use.
- [ ] This remains a demo and is not described as bank-grade or leak-proof.

## Safe folder layout

```text
rag-service/
  RAG-PREFLIGHT.md        # this review/gate; never ingested
  knowledge/              # exactly six sanitized authored Markdown files
  app.py                  # FastAPI HTTP boundary
  graph.py                # fixed four-node knowledge-only graph
  ingest.py               # allowlist-only chunk/scan/embed pipeline
  requirements.txt
  test_rag.py
  chroma_db/               # local generated vector data; ignored by git
```

Generated vector data, Python environments, caches, and local secrets stay out of source control. `GEMINI_API_KEY` is read only from the environment and never written into files or logs. If any gate fails, stop before embedding or model calls and fix the sanitized source first.
