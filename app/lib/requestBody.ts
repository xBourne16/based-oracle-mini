// Bound the actual bytes read, not only the untrusted Content-Length header.
type JsonResult =
  | { ok: true; value: unknown }
  | { ok: false; status: 400 | 413 | 415; error: string };

export async function readBoundedJson(request: Request, maxBytes: number): Promise<JsonResult> {
  const type = request.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
  if (type !== "application/json") return { ok: false, status: 415, error: "Expected application/json." };
  const length = request.headers.get("content-length");
  if (length !== null && Number(length) > maxBytes) {
    return { ok: false, status: 413, error: "Request is too large." };
  }
  if (!request.body) return { ok: false, status: 400, error: "Invalid JSON request." };
  const reader = request.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let bytes = 0, raw = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > maxBytes) {
        void reader.cancel().catch(() => {});
        return { ok: false, status: 413, error: "Request is too large." };
      }
      raw += decoder.decode(value, { stream: true });
    }
    return { ok: true, value: JSON.parse(raw + decoder.decode()) };
  } catch {
    void reader.cancel().catch(() => {});
    return { ok: false, status: 400, error: "Invalid JSON request." };
  } finally {
    reader.releaseLock();
  }
}
