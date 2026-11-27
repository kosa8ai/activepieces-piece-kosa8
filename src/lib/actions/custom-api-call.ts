import { createAction } from '@activepieces/pieces-framework';
import { createCustomApiCallAction } from '@activepieces/pieces-common';
import { kosa8Auth } from '../auth';
import { BASE_URL } from '../common/client';

const baseAction = createCustomApiCallAction({
  auth: kosa8Auth,
  baseUrl: () => BASE_URL,
  authMapping: async (auth, propsValue) => {
    assertKosa8Url(propsValue['url']?.['url']);
    if (propsValue['followRedirects'] === true) {
      throw new Error('Follow redirects is not supported for kosa8: a redirect could carry your API key to another host.');
    }
    return { Authorization: `Bearer ${auth.secret_text}` };
  },
});

export const kosa8CustomApiCallAction = createAction({
  auth: kosa8Auth,
  name: 'custom_api_call',
  displayName: 'Custom API Call',
  description: 'Make a custom API call to a specific endpoint',
  props: baseAction.props,
  requireAuth: baseAction.requireAuth,
  errorHandlingOptions: baseAction.errorHandlingOptions,
  audience: 'human',
  classification: 'WRITE',
  aiMetadata: {
    description:
      'Sends an authenticated request to any kosa8 API path on https://api.kosa8.com (see https://api.kosa8.com/openapi.json), for endpoints the other kosa8 actions do not cover, such as snapshots, background commands or listing files. Not idempotent in general.',
    idempotent: false,
  },
  run: async (context) =>
    baseAction.run({
      ...context,
      propsValue: { ...context.propsValue, followRedirects: context.propsValue.followRedirects ?? false },
    }),
});

function assertKosa8Url(url: unknown): void {
  if (typeof url !== 'string' || !/^https?:\/\//i.test(url.trim())) {
    return;
  }
  const parsed = parseUrl(url.trim());
  const allowed = new URL(BASE_URL);
  if (
    parsed === undefined ||
    parsed.protocol !== allowed.protocol ||
    parsed.hostname !== allowed.hostname ||
    parsed.port !== '' ||
    parsed.username !== '' ||
    parsed.password !== ''
  ) {
    throw new Error(`Custom API Call only sends your kosa8 API key to ${BASE_URL}. Use a path such as /v1/sandboxes.`);
  }
}

function parseUrl(url: string): URL | undefined {
  try {
    return new URL(url);
  } catch {
    return undefined;
  }
}
