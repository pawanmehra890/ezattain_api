#!/bin/bash
set -e

API_DIR="/www/wwwroot/api.ezattain.com/ezattain_api"
APP_NAME="shelterly-api"

echo "=== [API] Deploying ==="
cd $API_DIR

echo "--- Installing ALL dependencies (devDeps needed for nest build) ---"
npm ci

echo "--- Building ---"
./node_modules/.bin/nest build

echo "--- Reloading PM2 (zero downtime) ---"
if pm2 describe $APP_NAME > /dev/null 2>&1; then
  pm2 reload ecosystem.config.js --env production --update-env
else
  pm2 start ecosystem.config.js --env production
fi

pm2 save
echo "=== [API] Done ==="
