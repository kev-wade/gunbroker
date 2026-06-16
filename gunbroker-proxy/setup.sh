#!/bin/bash
# Run this on your DigitalOcean Droplet after SSH-ing in.
# It installs Node.js, PM2, and starts the proxy.

set -e

echo "==> Updating packages..."
apt-get update -y && apt-get upgrade -y

echo "==> Installing Node.js 20 LTS..."
curl -fsSL https://deb.nodesource.com/setup_20.x | bash -
apt-get install -y nodejs

echo "==> Installing PM2 (process manager)..."
npm install -g pm2

echo "==> Node version: $(node -v)"
echo "==> NPM version:  $(npm -v)"
echo "==> PM2 version:  $(pm2 -v)"

echo ""
echo "✅ Server ready. Now:"
echo "   1. Upload your project files (scp or git clone)"
echo "   2. cd gunbroker-proxy && npm install"
echo "   3. cp .env.example .env && nano .env   (fill in your keys)"
echo "   4. pm2 start server.js --name gunbroker-proxy"
echo "   5. pm2 save && pm2 startup"
