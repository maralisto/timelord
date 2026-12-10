#!/bin/zsh
# Doppelklick im Finder: baut TimeLord, startet den lokalen Server und öffnet den Browser.
cd "$(dirname "$0")" || exit 1
[ -d node_modules ] || npm install
exec npm start
