import { HttpMethod, QueryParams, httpClient } from '@activepieces/pieces-common';

async function call<T>({
  apiKey,
  method,
  path,
  body,
  query,
  headers,
  responseType,
  timeoutMs,
}: {
  apiKey: string;
  method: HttpMethod;
  path: string;
  body?: unknown;
  query?: QueryParams;
  headers?: Record<string, string>;
  responseType?: 'json' | 'arraybuffer';
  timeoutMs?: number;
}): Promise<{ status: number; body: T }> {
  try {
    const response = await httpClient.sendRequest<T>({
      method,
      url: `${BASE_URL}${path}`,
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'User-Agent': USER_AGENT,
        ...(body !== undefined && headers === undefined ? { 'Content-Type': 'application/json' } : {}),
        ...headers,
      },
      queryParams: query,
      body,
      responseType,
      timeout: timeoutMs ?? DEFAULT_TIMEOUT_MS,
      followRedirects: false,
    });
    if (response.status >= 300) {
      throw new Kosa8ApiError({
        message: `kosa8 answered with a redirect (${response.status}), which is not followed so the API key stays on ${BASE_URL}.`,
        status: response.status,
      });
    }
    return { status: response.status, body: response.body };
  } catch (error) {
    throw toError(error);
  }
}

function sandboxPath({ sandboxId, suffix }: { sandboxId: unknown; suffix?: string }): string {
  const id = typeof sandboxId === 'string' ? sandboxId.trim() : '';
  if (!/^sbx_[A-Za-z0-9_-]+$/.test(id)) {
    throw new Error('Sandbox ID must look like sbx_… (the id that Create Sandbox returns).');
  }
  return `/v1/sandboxes/${id}${suffix ?? ''}`;
}

function absolutePath(value: unknown): string {
  const path = typeof value === 'string' ? value.trim() : '';
  if (!path.startsWith('/')) {
    throw new Error('File path must be absolute, for example /workspace/notes.txt.');
  }
  return path;
}

function envList(value: unknown): string[] | undefined {
  const entries = envEntries(value);
  return entries === undefined ? undefined : entries.map(([name, text]) => `${name}=${text}`);
}

function envObject(value: unknown): Record<string, string> | undefined {
  const entries = envEntries(value);
  return entries === undefined ? undefined : Object.fromEntries(entries);
}

function optionalText(value: unknown): string | undefined {
  if (typeof value !== 'string') {
    return undefined;
  }
  const trimmed = value.trim();
  return trimmed.length === 0 ? undefined : trimmed;
}

function boundedInteger({
  value,
  name,
  min,
  max,
  fallback,
}: {
  value: unknown;
  name: string;
  min: number;
  max: number;
  fallback: number;
}): number {
  if (value === undefined || value === null || value === '') {
    return fallback;
  }
  const parsed = typeof value === 'number' ? value : Number(value);
  if (!Number.isInteger(parsed) || parsed < min || parsed > max) {
    throw new Error(`${name} must be a whole number between ${min} and ${max}.`);
  }
  return parsed;
}

function statusOf(error: unknown): number | undefined {
  if (error instanceof Kosa8ApiError) {
    return error.status;
  }
  return responseOf(error)?.status;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function envEntries(value: unknown): [string, string][] | undefined {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return undefined;
  }
  const entries = Object.entries(value)
    .filter(([name]) => name.trim().length > 0)
    .map(([name, text]): [string, string] => [name.trim(), typeof text === 'string' ? text : JSON.stringify(text)]);
  const invalid = entries.find(([name]) => !/^[A-Za-z_][A-Za-z0-9_]*$/.test(name));
  if (invalid !== undefined) {
    throw new Error(`Environment variable name "${invalid[0]}" is not valid: use letters, digits and _.`);
  }
  return entries.length === 0 ? undefined : entries;
}

function toError(error: unknown): Kosa8ApiError {
  if (error instanceof Kosa8ApiError) {
    return error;
  }
  const response = responseOf(error);
  if (response === undefined) {
    return new Kosa8ApiError({
      message: error instanceof Error ? error.message : String(error),
      status: undefined,
    });
  }
  return new Kosa8ApiError({ message: messageFor(response), status: response.status });
}

function responseOf(error: unknown): { status: number; body: unknown } | undefined {
  if (typeof error !== 'object' || error === null) {
    return undefined;
  }
  const response: unknown = Reflect.get(error, 'response');
  if (typeof response !== 'object' || response === null) {
    return undefined;
  }
  const status: unknown = Reflect.get(response, 'status');
  if (typeof status !== 'number') {
    return undefined;
  }
  return { status, body: Reflect.get(response, 'body') };
}

function messageFor({ status, body }: { status: number; body: unknown }): string {
  const detail = detailOf(body);
  const suffix = detail === undefined ? '' : `: ${detail}`;
  switch (status) {
    case 401:
      return `kosa8 rejected the API key (401)${suffix}. Make a new key at https://app.kosa8.com.`;
    case 402:
      return `kosa8 needs a plan or more credit (402)${suffix}. Open https://app.kosa8.com to pick a plan.`;
    case 403:
      return `kosa8 refused the request (403)${suffix}. The API key may lack the sandboxes scope.`;
    case 404:
      return `kosa8 could not find it (404)${suffix}. Check the sandbox ID or path.`;
    case 429:
      return `kosa8 rate or running-sandbox limit reached (429)${suffix}. Delete idle sandboxes or wait.`;
    case 504:
      return `The command ran past its time limit (504)${suffix}.`;
    default:
      return `kosa8 request failed (${status})${suffix}`;
  }
}

function detailOf(body: unknown): string | undefined {
  if (typeof body === 'string') {
    return body.slice(0, 500);
  }
  if (typeof body !== 'object' || body === null) {
    return undefined;
  }
  const code: unknown = Reflect.get(body, 'error');
  const message: unknown = Reflect.get(body, 'message');
  const hint: unknown = Reflect.get(body, 'hint');
  const parts = [code, message, hint].filter((part): part is string => typeof part === 'string' && part.length > 0);
  return parts.length === 0 ? undefined : parts.join(' ');
}

class Kosa8ApiError extends Error {
  readonly status: number | undefined;
  constructor({ message, status }: { message: string; status: number | undefined }) {
    super(message);
    this.name = 'Kosa8ApiError';
    this.status = status;
  }
}

const DEFAULT_TIMEOUT_MS = 120000;
const USER_AGENT = 'activepieces-piece-kosa8/0.1.0';

export const BASE_URL = 'https://api.kosa8.com';

export const kosa8Api = { call, statusOf, sandboxPath, sleep };

export const kosa8Input = { absolutePath, envList, envObject, optionalText, boundedInteger };
