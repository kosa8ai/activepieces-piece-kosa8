import {
  ActionContext,
  AppConnectionType,
  AppConnectionValueForAuthProperty,
  InputPropertyMap,
  StaticPropsValue,
  createMockActionContext,
} from '@activepieces/pieces-framework';
import { vi } from 'vitest';
import type { kosa8Auth } from '../src/lib/auth';

export const sendRequest = vi.fn();

export function mockHttpClient() {
  return {
    httpClient: { sendRequest: (...args: unknown[]) => sendRequest(...args) },
  };
}

export function authFor(secret: string): AppConnectionValueForAuthProperty<typeof kosa8Auth> {
  return { type: AppConnectionType.SECRET_TEXT, secret_text: secret };
}

export function ok({ body, status = 200 }: { body: unknown; status?: number }) {
  sendRequest.mockResolvedValueOnce({ status, headers: {}, body });
}

export function fail({ status, body = { error: 'nope' } }: { status: number; body?: unknown }) {
  sendRequest.mockRejectedValueOnce(Object.assign(new Error(`status ${status}`), { response: { status, body } }));
}

export function requestAt(index: number) {
  return sendRequest.mock.calls[index][0];
}

export function runAction<Props extends InputPropertyMap>({
  action,
  propsValue,
  secret = 'k8c_live_test',
}: {
  action: { props: Props; run: (context: ActionContext<typeof kosa8Auth, Props>) => Promise<unknown> };
  propsValue: StaticPropsValue<Props>;
  secret?: string;
}): Promise<unknown> {
  const base = createMockActionContext<Props>({ propsValue });
  return action.run({ ...base, auth: authFor(secret) });
}
