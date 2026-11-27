import { createAction, Property } from '@activepieces/pieces-framework';
import { HttpMethod } from '@activepieces/pieces-common';
import { kosa8Auth } from '../auth';
import { kosa8Api } from '../common/client';

export const deleteSandboxAction = createAction({
  auth: kosa8Auth,
  name: 'delete_sandbox',
  displayName: 'Delete Sandbox',
  description: 'Delete a kosa8 sandbox and stop its billing.',
  audience: 'human',
  classification: 'DESTRUCTIVE',
  aiMetadata: {
    description:
      'Deletes a kosa8 sandbox by id, with its files and processes. Deleting one that is already gone succeeds, so retrying is safe.',
    idempotent: true,
  },
  props: {
    sandboxId: Property.ShortText({
      displayName: 'Sandbox ID',
      required: true,
    }),
  },
  async run(context) {
    const path = kosa8Api.sandboxPath({ sandboxId: context.propsValue.sandboxId });
    const id = path.slice('/v1/sandboxes/'.length);
    try {
      await kosa8Api.call<unknown>({
        apiKey: context.auth.secret_text,
        method: HttpMethod.DELETE,
        path,
      });
      return { sandboxId: id, deleted: true };
    } catch (error) {
      if (kosa8Api.statusOf(error) === 404) {
        return { sandboxId: id, deleted: true, alreadyGone: true };
      }
      throw error;
    }
  },
});
