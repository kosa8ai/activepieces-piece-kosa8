import { createAction, Property } from '@activepieces/pieces-framework';
import { HttpMethod } from '@activepieces/pieces-common';
import { kosa8Auth } from '../auth';
import { kosa8Api, kosa8Input } from '../common/client';

export const readFileAction = createAction({
  auth: kosa8Auth,
  name: 'read_file',
  displayName: 'Read File',
  description: 'Read a file from a kosa8 sandbox.',
  audience: 'human',
  classification: 'READ',
  aiMetadata: {
    description:
      'Downloads one file from a kosa8 sandbox by absolute path and returns it as UTF-8 text or base64. Read-only and idempotent.',
    idempotent: true,
  },
  props: {
    sandboxId: Property.ShortText({
      displayName: 'Sandbox ID',
      required: true,
    }),
    path: Property.ShortText({
      displayName: 'File Path',
      description: 'Absolute path in the sandbox, e.g. /workspace/output.csv.',
      required: true,
    }),
    encoding: Property.StaticDropdown({
      displayName: 'Return As',
      required: false,
      defaultValue: 'utf8',
      options: {
        options: [
          { label: 'Text (UTF-8)', value: 'utf8' },
          { label: 'Base64', value: 'base64' },
        ],
      },
    }),
  },
  async run(context) {
    const { sandboxId, path, encoding } = context.propsValue;
    const filePath = kosa8Input.absolutePath(path);
    const response = await kosa8Api.call<ArrayBuffer>({
      apiKey: context.auth.secret_text,
      method: HttpMethod.GET,
      path: kosa8Api.sandboxPath({ sandboxId, suffix: '/files' }),
      query: { path: filePath },
      responseType: 'arraybuffer',
    });
    const bytes = Buffer.from(response.body);
    const asBase64 = encoding === 'base64';
    return {
      path: filePath,
      size: bytes.length,
      encoding: asBase64 ? 'base64' : 'utf8',
      content: bytes.toString(asBase64 ? 'base64' : 'utf8'),
    };
  },
});
