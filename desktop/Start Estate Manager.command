#!/bin/bash
cd "$(dirname "$0")"
if [ ! -f web-dist/index.html ] || [ ! -f ../backend/estate-manager-api/dist/main.js ]; then
  npm run desktop
else
  npm start
fi
