import { describe, expect, it } from 'vitest';
import { kosa8Auth } from '../src/lib/auth';
import { runCodeAction } from '../src/lib/actions/run-code';
import { createSandboxAction } from '../src/lib/actions/create-sandbox';
import { executeCommandAction } from '../src/lib/actions/execute-command';
import { readFileAction } from '../src/lib/actions/read-file';
import { writeFileAction } from '../src/lib/actions/write-file';
import { deleteSandboxAction } from '../src/lib/actions/delete-sandbox';
import { runAction } from './helpers';

const secret = process.env['KOSA8_API_KEY'] ?? '';
const server = { apiUrl: 'http://localhost:3000', publicUrl: 'http://localhost:4200', mintOidcToken: async () => 'oidc' };

describe.skipIf(secret === '')('live against api.kosa8.com', () => {
  it('validates the key', async () => {
    await expect(kosa8Auth.validate?.({ auth: secret, server })).resolves.toEqual({ valid: true });
  });

  it('runs code in each language', async () => {
    const cases = [
      { language: 'python', code: 'print(6*7)', expected: '42' },
      { language: 'node', code: 'console.log(6*7)', expected: '42' },
      { language: 'bash', code: 'echo $((6*7))', expected: '42' },
    ];
    for (const item of cases) {
      const result = await runAction({
        action: runCodeAction,
        secret,
        propsValue: { language: item.language, code: item.code, timeoutSeconds: 60, env: undefined, template: undefined },
      });
      expect(result).toMatchObject({ status: 'ok', exitCode: 0 });
      expect(String(Reflect.get(Object(result), 'stdout')).trim()).toBe(item.expected);
    }
  }, 300000);

  it('creates a sandbox, runs commands, moves files and deletes it', async () => {
    const created = await runAction({
      action: createSandboxAction,
      secret,
      propsValue: { template: 'python', name: 'activepieces-live-test', lifetimeMinutes: 15, env: { GREETING: 'hi' } },
    });
    const sandboxId = String(Reflect.get(Object(created), 'sandboxId'));
    try {
      expect(created).toMatchObject({ state: 'running' });
      await runAction({
        action: writeFileAction,
        secret,
        propsValue: { sandboxId, path: '/workspace/in.txt', content: 'hello kosa8', encoding: 'utf8' },
      });
      const exec = await runAction({
        action: executeCommandAction,
        secret,
        propsValue: { sandboxId, command: 'tr a-z A-Z < /workspace/in.txt > /workspace/out.txt && echo $GREETING $X', timeoutSeconds: 30, env: { X: 'there' } },
      });
      expect(exec).toMatchObject({ exitCode: 0, stdout: 'hi there\n' });
      const failed = await runAction({
        action: executeCommandAction,
        secret,
        propsValue: { sandboxId, command: 'echo oops >&2; exit 7', timeoutSeconds: 30, env: undefined },
      });
      expect(failed).toMatchObject({ exitCode: 7, stderr: 'oops\n' });
      const read = await runAction({ action: readFileAction, secret, propsValue: { sandboxId, path: '/workspace/out.txt', encoding: 'utf8' } });
      expect(read).toMatchObject({ content: 'HELLO KOSA8', size: 11 });
      const binary = await runAction({
        action: writeFileAction,
        secret,
        propsValue: { sandboxId, path: '/tmp/b.bin', content: Buffer.from([0, 255, 1]).toString('base64'), encoding: 'base64' },
      });
      expect(binary).toMatchObject({ size: 3 });
      const readBinary = await runAction({ action: readFileAction, secret, propsValue: { sandboxId, path: '/tmp/b.bin', encoding: 'base64' } });
      expect(readBinary).toMatchObject({ content: 'AP8B', size: 3 });
    } finally {
      const deleted = await runAction({ action: deleteSandboxAction, secret, propsValue: { sandboxId } });
      expect(deleted).toMatchObject({ deleted: true });
    }
    const again = await runAction({ action: deleteSandboxAction, secret, propsValue: { sandboxId } });
    expect(again).toMatchObject({ deleted: true });
  }, 300000);
});
