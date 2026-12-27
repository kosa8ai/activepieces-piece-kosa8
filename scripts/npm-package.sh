#!/bin/bash
# Builds @kosa8/piece-kosa8 as a standalone npm package (the repo itself is
# laid out for the Activepieces monorepo, with workspace:* dependencies).
# The npm Activepieces packages lag the monorepo: PieceCategory comes from
# @activepieces/shared and actions have no `classification` there.
# Usage: scripts/npm-package.sh [outdir]   then: cd outdir && npm publish --access public
set -euo pipefail
here=$(cd "$(dirname "$0")/.." && pwd)
out=${1:-$here/.npm-package}
rm -rf "$out" && mkdir -p "$out"
cp -R "$here/src" "$here/README.md" "$out/"
[ -f "$here/LICENSE" ] && cp "$here/LICENSE" "$out/"
cd "$out"
sed -i.bak "/^  classification: '[A-Z]*',$/d" src/lib/actions/*.ts && rm -f src/lib/actions/*.bak
python3 - "$here/package.json" <<'PY'
import json, sys
d = json.load(open(sys.argv[1]))
p = 'src/index.ts'; s = open(p).read()
s = s.replace("import { createPiece, PieceCategory } from '@activepieces/pieces-framework';",
              "import { createPiece } from '@activepieces/pieces-framework';\nimport { PieceCategory } from '@activepieces/shared';", 1)
open(p, 'w').write(s)
d['dependencies'] = {"@activepieces/pieces-framework": "^0.32.0", "@activepieces/pieces-common": "^0.12.5",
                     "@activepieces/shared": "^0.95.1", "tslib": "^2.6.2"}
d['devDependencies'] = {"typescript": "^5.6.0", "@types/node": "^20.0.0"}
d['scripts'] = {"build": "tsc -p tsconfig.json"}
d['main'] = './dist/src/index.js'; d['types'] = './dist/src/index.d.ts'; d['files'] = ['dist', 'README.md']
json.dump(d, open('package.json', 'w'), indent=2)
json.dump({"compilerOptions": {"target": "es2022", "module": "commonjs", "rootDir": ".", "outDir": "./dist",
           "declaration": True, "strict": True, "esModuleInterop": True, "skipLibCheck": True, "types": ["node"]},
           "include": ["src/**/*.ts"], "exclude": ["src/**/*.spec.ts", "src/**/*.test.ts"]}, open('tsconfig.json', 'w'), indent=2)
PY
npm install --ignore-scripts --silent
npm run -s build
node -e "const p=require('./dist/src/index.js'); if(!p.kosa8) process.exit(1)"
echo "built in $out"
