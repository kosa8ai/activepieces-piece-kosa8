import { createAction, Property } from '@activepieces/pieces-framework';
import { HttpMethod } from '@activepieces/pieces-common';
import { kosa8Auth } from '../auth';
import { kosa8Api, kosa8Input } from '../common/client';

export const runCodeAction = createAction({
  auth: kosa8Auth,
  name: 'run_code',
  displayName: 'Run Code',
  description: 'Run Python, JavaScript, TypeScript or a shell script in a fresh kosa8 sandbox that is deleted afterwards.',
  audience: 'human',
  classification: 'WRITE',
  aiMetadata: {
    description:
      'Runs a snippet of Python, JavaScript (Node), TypeScript or bash in a new, isolated kosa8 microVM sandbox and returns its stdout, stderr and exit code. The sandbox is created for this call and deleted when the code finishes, so nothing persists between calls. Use it to compute, transform data or test code safely. A non-zero exit is returned as status "failed", not thrown.',
    idempotent: false,
  },
  props: {
    language: Property.StaticDropdown({
      displayName: 'Language',
      required: true,
      defaultValue: 'python',
      options: {
        options: [
          { label: 'Python', value: 'python' },
          { label: 'JavaScript (Node)', value: 'node' },
          { label: 'TypeScript', value: 'typescript' },
          { label: 'Shell (bash)', value: 'bash' },
        ],
      },
    }),
    code: Property.LongText({
      displayName: 'Code',
      description: 'The source to run. It is saved as /workspace/main.<ext> and run with the language\'s own command.',
      required: true,
    }),
    timeoutSeconds: Property.Number({
      displayName: 'Timeout (seconds)',
      description: 'Stop the code after this many seconds (1 to 3600). Default 60.',
      required: false,
      defaultValue: 60,
    }),
    env: Property.Object({
      displayName: 'Environment Variables',
      description: 'Name and value pairs the code can read.',
      required: false,
    }),
    template: Property.ShortText({
      displayName: 'Template',
      description: 'A kosa8 template key, e.g. python, node or base. Default: the language\'s template.',
      required: false,
    }),
  },
  async run(context) {
    const { language, code, timeoutSeconds, env, template } = context.propsValue;
    const response = await kosa8Api.call<{ run: RunResult }>({
      apiKey: context.auth.secret_text,
      method: HttpMethod.POST,
      path: '/v1/run',
      body: {
        language,
        code,
        timeout_s: kosa8Input.boundedInteger({ value: timeoutSeconds, name: 'Timeout', min: 1, max: 3600, fallback: 60 }),
        env: kosa8Input.envObject(env),
        template: kosa8Input.optionalText(template),
      },
      timeoutMs: 3700000,
    });
    const run = response.body.run;
    return {
      status: run.status,
      exitCode: run.exit,
      stdout: run.stdout,
      stderr: run.stderr,
      durationMs: run.duration_ms,
      runId: run.id,
      sandboxId: run.sandbox_id,
      viewUrl: run.view_url,
    };
  },
});

type RunResult = {
  id: string;
  sandbox_id: string;
  status: string;
  exit: number | null;
  stdout: string;
  stderr: string;
  duration_ms: number;
  view_url?: string;
};
