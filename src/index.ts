import { createPiece, PieceCategory } from '@activepieces/pieces-framework';
import { kosa8Auth } from './lib/auth';
import { runCodeAction } from './lib/actions/run-code';
import { createSandboxAction } from './lib/actions/create-sandbox';
import { executeCommandAction } from './lib/actions/execute-command';
import { readFileAction } from './lib/actions/read-file';
import { writeFileAction } from './lib/actions/write-file';
import { deleteSandboxAction } from './lib/actions/delete-sandbox';
import { kosa8CustomApiCallAction } from './lib/actions/custom-api-call';

export const kosa8 = createPiece({
  displayName: 'kosa8',
  description: 'Zero Trust sandboxes for AI agents: run code, commands and files in isolated microVMs.',
  auth: kosa8Auth,
  minimumSupportedRelease: '0.36.1',
  logoUrl: 'https://kosa8.com/assets/mark-256.png',
  categories: [PieceCategory.DEVELOPER_TOOLS, PieceCategory.ARTIFICIAL_INTELLIGENCE],
  authors: ['drvt69talati'],
  actions: [
    runCodeAction,
    createSandboxAction,
    executeCommandAction,
    readFileAction,
    writeFileAction,
    deleteSandboxAction,
    kosa8CustomApiCallAction,
  ],
  triggers: [],
});
