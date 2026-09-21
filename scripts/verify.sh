#!/usr/bin/env bash
set -euo pipefail

npm run lint
npm run typecheck
# node:test 하네스는 Node 자체 TS type stripping 에 의존한다 (package.json engines: Node >= 22.18).
npm run test
