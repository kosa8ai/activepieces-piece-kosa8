import { PieceAuth } from '@activepieces/pieces-framework';
import { HttpMethod } from '@activepieces/pieces-common';
import { kosa8Api } from './common/client';

const markdownDescription = `
Make an API key in the kosa8 web app at [app.kosa8.com](https://app.kosa8.com) under **API keys** (it starts with \`k8c_live_\`).

kosa8 Cloud needs a paid plan: pick one at [kosa8.com/pricing](https://kosa8.com/pricing/).
`;

export const kosa8Auth = PieceAuth.SecretText({
  displayName: 'API Key',
  description: markdownDescription,
  required: true,
  validate: async ({ auth }) => {
    try {
      await kosa8Api.call<unknown>({
        apiKey: auth,
        method: HttpMethod.GET,
        path: '/v1/sandboxes',
        query: { limit: '1' },
      });
      return { valid: true };
    } catch (e) {
      const status = kosa8Api.statusOf(e);
      if (status === 401 || status === 403) {
        return { valid: false, error: 'Invalid API Key.' };
      }
      return {
        valid: false,
        error: `Could not verify the API key with kosa8${status ? ` (HTTP ${status})` : ''}. Try again in a moment.`,
      };
    }
  },
});
