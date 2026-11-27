import { createAction, Property } from '@activepieces/pieces-framework';
import { HttpMethod } from '@activepieces/pieces-common';
import { kosa8Auth } from '../auth';
import { kosa8Api, kosa8Input } from '../common/client';

export const writeFileAction = createAction({
  auth: kosa8Auth,
  name: 'write_file',
  displayName: 'Write File',
  description: 'Write a file into a kosa8 sandbox, replacing it if it exists.',
  audience: 'human',
  classification: 'WRITE',
  aiMetadata: {
    description:
      'Uploads text or base64 content to an absolute path in a kosa8 sandbox, creating or replacing the file. Writing the same content twice gives the same file.',
    idempotent: true,
  },
  props: {
    sandboxId: Property.ShortText({
      displayName: 'Sandbox ID',
      required: true,
    }),
    path: Property.ShortText({
      displayName: 'File Path',
      description: 'Absolute path in the sandbox, e.g. /workspace/input.json.',
      required: true,
    }),
    content: Property.LongText({
      displayName: 'Content',
      required: true,
    }),
    encoding: Property.StaticDropdown({
      displayName: 'Content Is',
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
    const { sandboxId, path, content, encoding } = context.propsValue;
    const filePath = kosa8Input.absolutePath(path);
    const bytes = Buffer.from(content ?? '', encoding === 'base64' ? 'base64' : 'utf8');
    const response = await kosa8Api.call<{ size?: number; sha256?: string }>({
      apiKey: context.auth.secret_text,
      method: HttpMethod.PUT,
      path: kosa8Api.sandboxPath({ sandboxId, suffix: '/files' }),
      query: { path: filePath },
      body: bytes,
      headers: { 'Content-Type': 'application/octet-stream' },
    });
    return {
      path: filePath,
      size: response.body.size ?? bytes.length,
      sha256: response.body.sha256,
    };
  },
});
