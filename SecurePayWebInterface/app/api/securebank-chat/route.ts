const API_URL = process.env.NEXT_PUBLIC_API_URL ?? (process.env.NODE_ENV === "development" ? "http://localhost:5091/api" : "");
const RAG_URL = process.env.RAG_SERVICE_URL ?? (process.env.NODE_ENV === "development" ? "http://127.0.0.1:8001/ask" : "");
const RAG_TOKEN = process.env.RAG_SERVICE_TOKEN ?? "";

function sessionCookie(request: Request) {
  return request.headers.get("cookie")?.split(";").map((part) => part.trim()).find((part) => part.startsWith("SecurePay.Session="));
}

export async function POST(request: Request) {
  if (!API_URL || !RAG_URL) return Response.json({ message: "Help assistant is not configured for this deployment." }, { status: 503 });
  if (process.env.NODE_ENV === "production") {
    try {
      if (new URL(API_URL).protocol !== "https:" || new URL(RAG_URL).protocol !== "https:") {
        return Response.json({ message: "Help assistant is not configured for secure production access." }, { status: 503 });
      }
    } catch {
      return Response.json({ message: "Help assistant is not configured for this deployment." }, { status: 503 });
    }
  }

  const cookie = sessionCookie(request);
  if (!cookie) return Response.json({ message: "Sign in to use the help assistant." }, { status: 401 });

  let question: unknown;
  try {
    const body = await request.json() as { question?: unknown };
    question = body.question;
  } catch {
    return Response.json({ message: "Invalid request." }, { status: 400 });
  }
  if (typeof question !== "string" || question.trim().length < 2 || question.trim().length > 500) {
    return Response.json({ message: "Question must contain 2 to 500 characters." }, { status: 400 });
  }

  try {
    const session = await fetch(`${API_URL}/Auth/session`, {
      headers: { Cookie: cookie },
      cache: "no-store",
      signal: AbortSignal.timeout(5_000)
    });
    if (!session.ok) return Response.json({ message: "Sign in to use the help assistant." }, { status: 401 });
    if (process.env.NODE_ENV === "production" && !RAG_TOKEN) {
      return Response.json({ message: "Help assistant is not configured for this deployment." }, { status: 503 });
    }

    const response = await fetch(RAG_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(RAG_TOKEN ? { Authorization: `Bearer ${RAG_TOKEN}` } : {})
      },
      body: JSON.stringify({ question: question.trim() }),
      cache: "no-store",
      signal: AbortSignal.timeout(20_000)
    });
    if (!response.ok) return Response.json({ message: "Help assistant is temporarily unavailable." }, { status: 503 });
    const result = await response.json() as { answer?: unknown; sources?: unknown };
    return Response.json({
      answer: typeof result.answer === "string" ? result.answer : "Is ka jawab meri knowledge me nahi hai.",
      sources: Array.isArray(result.sources) ? result.sources.filter((source): source is string => typeof source === "string") : []
    }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ message: "Help assistant is temporarily unavailable." }, { status: 503 });
  }
}
