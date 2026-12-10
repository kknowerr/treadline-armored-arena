#!/bin/bash
set -e
cd -- "$(dirname -- "$0")/.."
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
if ! command -v node >/dev/null; then
  export NVM_DIR="${NVM_DIR:-$HOME/.nvm}"
  [[ ! -s "$NVM_DIR/nvm.sh" ]] || source "$NVM_DIR/nvm.sh"
fi
if ! command -v node >/dev/null; then
  printf '%s\n' 'Install Node.js 20 or later, then try again.'
  exit 1
fi
if [[ ! -f node_modules/ws/package.json ]]; then npm ci; fi
exec node hosting/toggle.cjs "$@"
