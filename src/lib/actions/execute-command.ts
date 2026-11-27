import { createAction, Property } from '@activepieces/pieces-framework';
import { HttpMethod } from '@activepieces/pieces-common';
import { kosa8Auth } from '../auth';
import { kosa8Api, kosa8Input } from '../common/client';

export const executeCommandAction = createAction({
  auth: kosa8Auth,
  name: 'execute_command',
  displayName: 'Execute Command',
  description: 'Run a shell command in an existing kosa8 sandbox.',
  audience: 'human',
  classification: 'WRITE',
  aiMetadata: {
    description:
      'Runs a shell command (sh -c) in a kosa8 sandbox made by Create Sandbox and returns stdout, stderr and the exit code. Files the command writes stay in the sandbox for later steps. A sleeping sandbox wakes first. A command runs at most 90 seconds here.',
    idempotent: false,
  },
  props: {
    sandboxId: Property.ShortText({
      displayName: 'Sandbox ID',
      description: 'The sbx_… id from Create Sandbox.',
      required: true,
    }),
    command: Property.LongText({
      displayName: 'Command',
      description: 'Run with sh -c, e.g. `python3 -c "print(1+1)"` or `ls -la /workspace`.',
      required: true,
    }),
    timeoutSeconds: Property.Number({
      displayName: 'Timeout (seconds)',
      description: 'Stop the command after this many seconds (1 to 90). Default 60.',
      required: false,
      defaultValue: 60,
    }),
    env: Property.Object({
      displayName: 'Environment Variables',
      required: false,
    }),
  },
  async run(context) {
    const { sandboxId, command, timeoutSeconds, env } = context.propsValue;
    const response = await kosa8Api.call<ExecResult>({
      apiKey: context.auth.secret_text,
      method: HttpMethod.POST,
      path: kosa8Api.sandboxPath({ sandboxId, suffix: '/exec' }),
      body: {
        cmd: ['sh', '-c', command],
        timeout_s: kosa8Input.boundedInteger({ value: timeoutSeconds, name: 'Timeout', min: 1, max: 90, fallback: 60 }),
        env: kosa8Input.envList(env),
      },
    });
    const result = response.body;
    return {
      exitCode: result.exit,
      stdout: result.stdout,
      stderr: result.stderr,
      failureClass: result.failure_class,
    };
  },
});

type ExecResult = {
  exit: number | null;
  stdout: string;
  stderr: string;
  failure_class?: string;
};
