import { createAction, Property } from '@activepieces/pieces-framework';
import { HttpMethod } from '@activepieces/pieces-common';
import { kosa8Auth } from '../auth';
import { kosa8Api, kosa8Input } from '../common/client';

export const createSandboxAction = createAction({
  auth: kosa8Auth,
  name: 'create_sandbox',
  displayName: 'Create Sandbox',
  description: 'Start a kosa8 sandbox that later steps can run commands and files in.',
  audience: 'human',
  classification: 'WRITE',
  aiMetadata: {
    description:
      'Creates a new isolated kosa8 microVM sandbox from a template and waits until it is running. Returns the sandbox id (sbx_…) that Execute Command, Read File, Write File and Delete Sandbox take. The sandbox is billed per second while it runs and is deleted automatically when its lifetime ends.',
    idempotent: false,
  },
  props: {
    template: Property.ShortText({
      displayName: 'Template',
      description: 'A kosa8 template key: python, node, base (Alpine) or one from your organization.',
      required: true,
      defaultValue: 'python',
    }),
    name: Property.ShortText({
      displayName: 'Name',
      description: 'Your label for the sandbox.',
      required: false,
    }),
    lifetimeMinutes: Property.Number({
      displayName: 'Lifetime (minutes)',
      description: 'Delete the sandbox this many minutes from now (1 to 1440). Default 60.',
      required: false,
      defaultValue: 60,
    }),
    env: Property.Object({
      displayName: 'Environment Variables',
      description: 'Given to every command the sandbox runs.',
      required: false,
    }),
  },
  async run(context) {
    const { template, name, lifetimeMinutes, env } = context.propsValue;
    const apiKey = context.auth.secret_text;
    const minutes = kosa8Input.boundedInteger({ value: lifetimeMinutes, name: 'Lifetime', min: 1, max: 1440, fallback: 60 });
    const created = await kosa8Api.call<{ sandbox: Sandbox }>({
      apiKey,
      method: HttpMethod.POST,
      path: '/v1/sandboxes',
      body: {
        template: kosa8Input.optionalText(template) ?? 'python',
        name: kosa8Input.optionalText(name),
        ttl_s: Math.max(60, minutes * 60),
        on_timeout: 'delete',
        env: kosa8Input.envObject(env),
      },
    });
    const sandbox = await waitUntilRunning({ apiKey, sandbox: created.body.sandbox });
    return {
      sandboxId: sandbox.id,
      state: sandbox.state,
      template: sandbox.template,
      region: sandbox.region,
    };
  },
});

async function waitUntilRunning({ apiKey, sandbox }: { apiKey: string; sandbox: Sandbox }): Promise<Sandbox> {
  const deadline = Date.now() + 180000;
  let current = sandbox;
  while (current.state === 'creating' && Date.now() < deadline) {
    await kosa8Api.sleep(2000);
    const response = await kosa8Api.call<{ sandbox?: Sandbox } & Sandbox>({
      apiKey,
      method: HttpMethod.GET,
      path: kosa8Api.sandboxPath({ sandboxId: current.id }),
    });
    current = response.body.sandbox ?? response.body;
  }
  if (current.state === 'error') {
    throw new Error(`Sandbox ${current.id} failed to start.`);
  }
  return current;
}

type Sandbox = {
  id: string;
  state: string;
  template?: string;
  region?: string;
};
