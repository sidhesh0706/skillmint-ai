export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export async function readJson(request: Request, limit = 24_000): Promise<Record<string, unknown>> {
  if (Number(request.headers.get("content-length")) > limit) {
    throw new HttpError(413, "This request is too large.");
  }
  const reader = request.body?.getReader();
  if (!reader) throw new HttpError(400, "Send a JSON object.");
  const decoder = new TextDecoder();
  let size = 0;
  let input = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > limit) {
        await reader.cancel();
        throw new HttpError(413, "This request is too large.");
      }
      input += decoder.decode(value, { stream: true });
    }
    const value: unknown = JSON.parse(input + decoder.decode());
    if (value && typeof value === "object" && !Array.isArray(value)) {
      return value as Record<string, unknown>;
    }
  } catch (error) {
    if (error instanceof HttpError) throw error;
  } finally {
    reader.releaseLock();
  }
  throw new HttpError(400, "Send a valid JSON object.");
}

const windows = new Map<string, { expires: number; count: number }>();

export function limitRequests(request: Request, scope: string, maximum: number) {
  const now = Date.now();
  const address = request.headers.get("x-vercel-forwarded-for")?.split(",")[0].trim() || "local";
  const key = `${scope}:${address.slice(0, 96)}`;
  for (const [id, entry] of windows) {
    if (entry.expires <= now) windows.delete(id);
  }
  const current = windows.get(key) ?? { expires: now + 60_000, count: 0 };
  if (windows.size >= 4096 && !windows.has(key) || current.count >= maximum) {
    throw new HttpError(429, "Too many requests. Try again in a minute.");
  }
  current.count++;
  windows.set(key, current);
}

export function errorResponse(error: unknown) {
  const status = error instanceof HttpError ? error.status : 500;
  const message = error instanceof HttpError ? error.message : "The request could not be completed.";
  return Response.json({ error: message }, {
    status,
    headers: status === 429 ? { "Retry-After": "60" } : undefined,
  });
}
