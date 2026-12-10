#!/bin/zsh
# Double-click in Finder: builds TimeLord, starts the local server and opens the browser.
cd "$(dirname "$0")" || exit 1
[ -d node_modules ] || npm install
exec npm start
