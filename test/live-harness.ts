import assert from 'node:assert/strict';
import { createMockActionContext, AppConnectionType } from '@activepieces/pieces-framework';
import { kosa8Auth } from '../src/lib/auth';
import { runCodeAction } from '../src/lib/actions/run-code';
import { createSandboxAction } from '../src/lib/actions/create-sandbox';
import { executeCommandAction } from '../src/lib/actions/execute-command';
import { readFileAction } from '../src/lib/actions/read-file';
import { writeFileAction } from '../src/lib/actions/write-file';
import { deleteSandboxAction } from '../src/lib/actions/delete-sandbox';

const secret = process.env['KOSA8_API_KEY'] ?? '';
const server = { apiUrl: 'http://localhost:3000', publicUrl: 'http://localhost:4200', mintOidcToken: async () => 'oidc' };

async function act(action: unknown, propsValue: Record<string, unknown>): Promise<Record<string, unknown>> {
  const a = action as { run: (ctx: unknown) => Promise<Record<string, unknown>> };
  const base = createMockActionContext({ propsValue });
  return a.run({ ...base, auth: { type: AppConnectionType.SECRET_TEXT, secret_text: secret } });
}

async function main() {
  const t0 = Date.now();
  assert.deepEqual(await kosa8Auth.validate?.({ auth: secret, server }), { valid: true });
  assert.equal((await kosa8Auth.validate?.({ auth: 'k8c_live_wrong', server }))?.valid, false);
  console.log('auth: valid key accepted, wrong key rejected');
  for (const [language, code] of [['python', 'print(6*7)'], ['node', 'console.log(6*7)'], ['typescript', 'const n: number = 6*7; console.log(n)'], ['bash', 'echo $((6*7))']]) {
    const r = await act(runCodeAction, { language, code, timeoutSeconds: 60 });
    assert.equal(r['status'], 'ok', JSON.stringify(r));
    assert.equal(String(r['stdout']).trim(), '42');
    console.log(`run_code ${language}: ok exit=${r['exitCode']} ${r['durationMs']} ms run=${r['runId']}`);
  }
  const bad = await act(runCodeAction, { language: 'python', code: 'import sys; print("e", file=sys.stderr); sys.exit(3)', timeoutSeconds: 60 });
  assert.equal(bad['status'], 'failed');
  assert.equal(bad['exitCode'], 3);
  console.log('run_code non-zero exit: status failed, exit 3, stderr kept');
  const created = await act(createSandboxAction, { template: 'python', name: 'activepieces-live-test', lifetimeMinutes: 15, env: { GREETING: 'hi' } });
  const sandboxId = String(created['sandboxId']);
  console.log(`create_sandbox: ${sandboxId} ${created['state']} ${created['region']}`);
  try {
    assert.equal(created['state'], 'running');
    await act(writeFileAction, { sandboxId, path: '/workspace/in.txt', content: 'hello kosa8', encoding: 'utf8' });
    const exec = await act(executeCommandAction, { sandboxId, command: 'tr a-z A-Z < /workspace/in.txt > /workspace/out.txt && echo $GREETING $X', timeoutSeconds: 30, env: { X: 'there' } });
    assert.equal(exec['exitCode'], 0);
    assert.equal(exec['stdout'], 'hi there\n');
    const failed = await act(executeCommandAction, { sandboxId, command: 'echo oops >&2; exit 7', timeoutSeconds: 30 });
    assert.equal(failed['exitCode'], 7);
    assert.equal(failed['stderr'], 'oops\n');
    console.log('execute_command: env from create + exec, exit 0 and exit 7 passed through');
    const read = await act(readFileAction, { sandboxId, path: '/workspace/out.txt', encoding: 'utf8' });
    assert.equal(read['content'], 'HELLO KOSA8');
    await act(writeFileAction, { sandboxId, path: '/tmp/b.bin', content: Buffer.from([0, 255, 1]).toString('base64'), encoding: 'base64' });
    const bin = await act(readFileAction, { sandboxId, path: '/tmp/b.bin', encoding: 'base64' });
    assert.equal(bin['content'], 'AP8B');
    console.log('write_file/read_file: text round trip and binary round trip ok');
    await assert.rejects(act(readFileAction, { sandboxId, path: '/workspace/missing.txt', encoding: 'utf8' }), /404/);
    console.log('read_file missing: 404 error raised');
  } finally {
    const d = await act(deleteSandboxAction, { sandboxId });
    assert.equal(d['deleted'], true);
    console.log(`delete_sandbox: ${sandboxId} deleted`);
  }
  const again = await act(deleteSandboxAction, { sandboxId });
  assert.equal(again['alreadyGone'], true);
  console.log(`delete_sandbox again: already gone (404 treated as deleted). total ${Date.now() - t0} ms`);
}

main().catch((e) => {
  console.error('LIVE FAIL', e);
  process.exit(1);
});
