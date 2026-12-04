import { createHash, timingSafeEqual } from 'node:crypto';

export const MAX_PAYLOAD_BYTES = 180 * 1024; // 180 KB strict ceiling

export function jsonError(
  status: number,
  error: string,
  code?: string,
  extraHeaders?: Record<string, string>,
  extraBody?: Record<string, unknown>
): Response {
  return new Response(
    JSON.stringify({
      error,
      ...(code ? { code } : {}),
      ...(extraBody ?? {}),
    }),
    {
      status,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        ...(extraHeaders ?? {}),
      },
    }
  );
}

function sha256Buffer(value: string): Buffer {
  return createHash('sha256').update(value, 'utf8').digest();
}

export function isPasscodeConfigured(): boolean {
  return Boolean((process.env.APP_ACCESS_CODE ?? '').trim());
}

export function isAccessCodeValid(providedCode: string | null | undefined): boolean {
  const configured = (process.env.APP_ACCESS_CODE ?? '').trim();
  if (!configured) return true;
  const candidate = (providedCode ?? '').trim();
  if (!candidate) return false;
  return timingSafeEqual(sha256Buffer(configured), sha256Buffer(candidate));
}

export function enforcePasscodeGate(request: Request): Response | null {
  if (!isPasscodeConfigured()) return null;
  const provided = request.headers.get('x-access-code');
  if (!isAccessCodeValid(provided)) {
    return jsonError(
      401,
      'Access code required or invalid. Please unlock with your friend group passcode.',
      'PASSCODE_REQUIRED'
    );
  }
  return null;
}

export async function readValidatedJsonBody<T>(
  request: Request,
  maxBytes = MAX_PAYLOAD_BYTES
): Promise<{ ok: true; data: T; bytes: number } | { ok: false; response: Response }> {
  const contentLengthHeader = request.headers.get('content-length');
  if (contentLengthHeader) {
    const declared = Number(contentLengthHeader);
    if (!Number.isNaN(declared) && declared > maxBytes) {
      return {
        ok: false,
        response: jsonError(
          413,
          `Payload too large (${Math.round(declared / 1024)} KB). Maximum allowed size is ${Math.round(maxBytes / 1024)} KB.`,
          'PAYLOAD_TOO_LARGE'
        ),
      };
    }
  }

  if (!request.body) {
    return {
      ok: false,
      response: jsonError(400, 'Request body is required.', 'EMPTY_BODY'),
    };
  }

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (!value) continue;
    totalBytes += value.byteLength;
    if (totalBytes > maxBytes) {
      await reader.cancel().catch(() => {});
      return {
        ok: false,
        response: jsonError(
          413,
          `Payload exceeds the ${Math.round(maxBytes / 1024)} KB privacy limit. Only summarized telemetry and sampled excerpts may be sent.`,
          'PAYLOAD_TOO_LARGE'
        ),
      };
    }
    chunks.push(value);
  }

  if (totalBytes === 0) {
    return {
      ok: false,
      response: jsonError(400, 'Request body cannot be empty.', 'EMPTY_BODY'),
    };
  }

  const combined = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    combined.set(chunk, offset);
    offset += chunk.byteLength;
  }

  const text = new TextDecoder('utf-8').decode(combined);
  try {
    const data = JSON.parse(text) as T;
    return { ok: true, data, bytes: totalBytes };
  } catch {
    return {
      ok: false,
      response: jsonError(400, 'Invalid JSON payload.', 'INVALID_JSON'),
    };
  }
}
