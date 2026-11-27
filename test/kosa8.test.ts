import { beforeEach, describe, expect, it, vi } from 'vitest';
import { kosa8 } from '../src/index';
import { kosa8Auth } from '../src/lib/auth';
import { runCodeAction } from '../src/lib/actions/run-code';
import { createSandboxAction } from '../src/lib/actions/create-sandbox';
import { executeCommandAction } from '../src/lib/actions/execute-command';
import { readFileAction } from '../src/lib/actions/read-file';
import { writeFileAction } from '../src/lib/actions/write-file';
import { deleteSandboxAction } from '../src/lib/actions/delete-sandbox';
import { fail, mockHttpClient, ok, requestAt, runAction, sendRequest } from './helpers';

vi.mock('@activepieces/pieces-common', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@activepieces/pieces-common')>();
  const { mockHttpClient: mock } = await import('./helpers');
  return { ...actual, ...mock() };
});

beforeEach(() => {
  sendRequest.mockReset();
  mockHttpClient();
});

describe('piece', () => {
  it('lists the sandbox actions', () => {
    expect(Object.keys(kosa8.actions())).toEqual([
      'run_code',
      'create_sandbox',
      'execute_command',
      'read_file',
      'write_file',
      'delete_sandbox',
      'custom_api_call',
    ]);
  });
});

describe('auth', () => {
  const server = { apiUrl: 'http://localhost:3000', publicUrl: 'http://localhost:4200', mintOidcToken: async () => 'oidc' };

  it('accepts a key the API accepts', async () => {
    ok({ body: { sandboxes: [] } });
    await expect(kosa8Auth.validate?.({ auth: 'k8c_live_ok', server })).resolves.toEqual({ valid: true });
    expect(requestAt(0).url).toBe('https://api.kosa8.com/v1/sandboxes');
    expect(requestAt(0).headers.Authorization).toBe('Bearer k8c_live_ok');
  });

  it('rejects a key the API rejects', async () => {
    fail({ status: 401, body: { error: 'unauthorized' } });
    await expect(kosa8Auth.validate?.({ auth: 'bad', server })).resolves.toEqual({ valid: false, error: 'Invalid API Key.' });
  });
});

describe('run_code', () => {
  it('posts to /v1/run and maps the result', async () => {
    ok({
      body: {
        run: { id: 'sr_1', sandbox_id: 'sbx_1', status: 'ok', exit: 0, stdout: '42\n', stderr: '', duration_ms: 400, view_url: 'u' },
      },
    });
    const result = await runAction({
      action: runCodeAction,
      propsValue: { language: 'python', code: 'print(42)', timeoutSeconds: 30, env: { A: '1' }, template: '' },
    });
    expect(requestAt(0).url).toBe('https://api.kosa8.com/v1/run');
    expect(requestAt(0).body).toEqual({ language: 'python', code: 'print(42)', timeout_s: 30, env: { A: '1' }, template: undefined });
    expect(result).toMatchObject({ status: 'ok', exitCode: 0, stdout: '42\n', sandboxId: 'sbx_1' });
  });

  it('refuses an out-of-range timeout before calling the API', async () => {
    await expect(
      runAction({ action: runCodeAction, propsValue: { language: 'python', code: 'x', timeoutSeconds: 0, env: undefined, template: undefined } }),
    ).rejects.toThrow('Timeout must be a whole number between 1 and 3600.');
    expect(sendRequest).not.toHaveBeenCalled();
  });

  it('turns 402 into a plan message', async () => {
    fail({ status: 402, body: { error: 'starter_limit', message: 'Starter limit reached' } });
    await expect(
      runAction({ action: runCodeAction, propsValue: { language: 'python', code: 'x', timeoutSeconds: 5, env: undefined, template: undefined } }),
    ).rejects.toThrow(/402.*starter_limit/);
  });
});

describe('create_sandbox', () => {
  it('waits while the sandbox is creating', async () => {
    vi.useFakeTimers();
    ok({ status: 202, body: { sandbox: { id: 'sbx_a', state: 'creating' } } });
    ok({ body: { sandbox: { id: 'sbx_a', state: 'running', template: 'python', region: 'us-ash1' } } });
    const pending = runAction({
      action: createSandboxAction,
      propsValue: { template: 'python', name: 'n', lifetimeMinutes: 10, env: undefined },
    });
    await vi.advanceTimersByTimeAsync(2500);
    await expect(pending).resolves.toEqual({ sandboxId: 'sbx_a', state: 'running', template: 'python', region: 'us-ash1' });
    expect(requestAt(0).body).toEqual({ template: 'python', name: 'n', ttl_s: 600, on_timeout: 'delete', env: undefined });
    expect(requestAt(1).url).toBe('https://api.kosa8.com/v1/sandboxes/sbx_a');
    vi.useRealTimers();
  });
});

describe('execute_command', () => {
  it('runs sh -c with env as NAME=value', async () => {
    ok({ body: { exit: 3, stdout: 'a', stderr: 'b', failure_class: 'exit_nonzero' } });
    const result = await runAction({
      action: executeCommandAction,
      propsValue: { sandboxId: 'sbx_a', command: 'exit 3', timeoutSeconds: 10, env: { X: 'y' } },
    });
    expect(requestAt(0).url).toBe('https://api.kosa8.com/v1/sandboxes/sbx_a/exec');
    expect(requestAt(0).body).toEqual({ cmd: ['sh', '-c', 'exit 3'], timeout_s: 10, env: ['X=y'] });
    expect(result).toEqual({ exitCode: 3, stdout: 'a', stderr: 'b', failureClass: 'exit_nonzero' });
  });

  it('refuses a sandbox id with a path in it', async () => {
    await expect(
      runAction({ action: executeCommandAction, propsValue: { sandboxId: 'sbx_a/../x', command: 'ls', timeoutSeconds: 10, env: undefined } }),
    ).rejects.toThrow('Sandbox ID must look like sbx_');
  });
});

describe('files', () => {
  it('writes bytes with a path query', async () => {
    ok({ body: { size: 5, sha256: 'abc' } });
    const result = await runAction({
      action: writeFileAction,
      propsValue: { sandboxId: 'sbx_a', path: '/workspace/a.txt', content: 'hello', encoding: 'utf8' },
    });
    expect(requestAt(0).method).toBe('PUT');
    expect(requestAt(0).queryParams).toEqual({ path: '/workspace/a.txt' });
    expect(Buffer.from(requestAt(0).body).toString()).toBe('hello');
    expect(requestAt(0).headers['Content-Type']).toBe('application/octet-stream');
    expect(result).toEqual({ path: '/workspace/a.txt', size: 5, sha256: 'abc' });
  });

  it('reads bytes as text or base64', async () => {
    ok({ body: new TextEncoder().encode('hi').buffer });
    await expect(
      runAction({ action: readFileAction, propsValue: { sandboxId: 'sbx_a', path: '/workspace/a.txt', encoding: 'base64' } }),
    ).resolves.toEqual({ path: '/workspace/a.txt', size: 2, encoding: 'base64', content: 'aGk=' });
    expect(requestAt(0).responseType).toBe('arraybuffer');
  });

  it('refuses a relative path', async () => {
    await expect(
      runAction({ action: readFileAction, propsValue: { sandboxId: 'sbx_a', path: 'a.txt', encoding: 'utf8' } }),
    ).rejects.toThrow('File path must be absolute');
  });
});

describe('delete_sandbox', () => {
  it('treats 404 as already deleted', async () => {
    fail({ status: 404, body: { error: 'not_found' } });
    await expect(runAction({ action: deleteSandboxAction, propsValue: { sandboxId: 'sbx_gone' } })).resolves.toEqual({
      sandboxId: 'sbx_gone',
      deleted: true,
      alreadyGone: true,
    });
  });
});
