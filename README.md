# kosa8 piece for Activepieces

Run code, shell commands and file operations from an [Activepieces](https://www.activepieces.com) flow in
[kosa8](https://kosa8.com) sandboxes: isolated microVMs with a cloud API at `https://api.kosa8.com`.
kosa8 is Zero Trust cybersecurity infrastructure for AI agents.

## Actions

| Action | What it does | kosa8 API |
|---|---|---|
| **Run Code** | Runs Python, JavaScript (Node), TypeScript or bash in a fresh sandbox, returns stdout, stderr and exit code, and deletes the sandbox | `POST /v1/run` |
| **Create Sandbox** | Starts a sandbox from a template (`python`, `node`, `base`, …) and waits until it is running. It deletes itself after its lifetime (default 60 minutes) | `POST /v1/sandboxes` |
| **Execute Command** | Runs `sh -c <command>` in a sandbox (up to 90 s) | `POST /v1/sandboxes/{id}/exec` |
| **Read File** | Reads a file by absolute path, as text or base64 | `GET /v1/sandboxes/{id}/files` |
| **Write File** | Writes text or base64 content to an absolute path | `PUT /v1/sandboxes/{id}/files` |
| **Delete Sandbox** | Deletes a sandbox; one that is already gone counts as deleted | `DELETE /v1/sandboxes/{id}` |
| **Custom API Call** | Any other endpoint of the [kosa8 API](https://api.kosa8.com/openapi.json); the key is only sent to `api.kosa8.com` | any |

A failing program is not a failed step: **Run Code** returns `status: "failed"` with the exit code, and
**Execute Command** returns the exit code, so a later Router step can branch on it. kosa8 errors (bad key,
no plan, limits) fail the step with a message that says what to do.

## Get an API key

1. Sign up at **[app.kosa8.com](https://app.kosa8.com)**. kosa8 Cloud needs a paid plan: pick one at [kosa8.com/pricing](https://kosa8.com/pricing/).
2. Make an API key (it starts with `k8c_live_`).
3. In Activepieces, add a **kosa8** connection and paste the key (`KOSA8_API_KEY`).

## Install

The piece is not in the Activepieces catalog yet (Activepieces has paused outside pull requests), so you
install it yourself:

- **From npm** (any edition): *Settings → My Pieces → Install Piece*, package name `@kosa8/piece-kosa8`.
  _Not published to npm yet; until it is, use one of the other two ways._
- **From the tarball** (platform admins): download `kosa8-piece-kosa8-0.1.0.tgz` from the
  [latest release](https://github.com/kosa8ai/activepieces-piece-kosa8/releases) and upload it in
  *Platform Admin → Pieces*.
- **From source**, in a fork of [activepieces](https://github.com/activepieces/activepieces):

  ```bash
  git clone https://github.com/kosa8ai/activepieces-piece-kosa8 packages/pieces/community/kosa8
  bun install
  npx turbo run build lint --filter=@kosa8/piece-kosa8
  npm run build-piece -- --name=kosa8    # packs dist/kosa8-piece-kosa8-0.1.0.tgz
  ```

## Example flow

1. **kosa8 → Create Sandbox** (template `python`).
2. **kosa8 → Write File** `/workspace/data.csv` with the CSV from a previous step.
3. **kosa8 → Execute Command** `python3 -c "import csv; print(sum(1 for _ in csv.reader(open('/workspace/data.csv'))))"`.
4. **kosa8 → Delete Sandbox** with the id from step 1.

Or, for a one-off script, a single **Run Code** step.

## Develop

```bash
npx vitest run                 # unit tests (HTTP mocked)
KOSA8_API_KEY=k8c_live_… npx vitest run test/live.test.ts   # against production; deletes what it creates
```

`test/live-harness.ts` is the same live check as a plain script (bundle it with esbuild and run it with node).

## Security notes

- Each sandbox is its own microVM. Code that runs in it cannot reach your Activepieces server.
- Outbound network from a sandbox follows your kosa8 organization's egress policy
  (set by its plan; see https://kosa8.com/pricing/).
- Don't pass long-lived secrets in **Environment Variables**; store them as
  [kosa8 secrets](https://docs.kosa8.com/guides/cloud-secrets/) instead.

## Links

- Guide: <https://docs.kosa8.com/guides/activepieces/>
- kosa8 docs: <https://docs.kosa8.com> · API reference: <https://api.kosa8.com/openapi.json>
- Contact: contact@kosa8.com

## License

MIT

## Install from npm

On a self-hosted Activepieces, add the piece by its npm name: `@kosa8/piece-kosa8` (Platform admin → Pieces → Install piece). `scripts/npm-package.sh` builds the npm package from this repo.
