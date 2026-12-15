#!/bin/sh
PATH="$PATH:/opt/homebrew/bin:/usr/local/bin:$HOME/.local/bin"
export PATH
cd "$(dirname "$0")" || exit 1
if ! command -v node >/dev/null; then
  echo "Install Node.js 22+ from https://nodejs.org/ and reopen this window."
elif node ./start.mjs; then
  exit 0
fi
printf 'Press Enter to close. '
read -r answer
exit 1
