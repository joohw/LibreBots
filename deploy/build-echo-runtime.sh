#!/bin/bash
set -e

echo "Building echo runtime..."

cd runtimes/echo
npm install
npm run build

docker build -t multi-agent/echo-runtime:latest .

echo "Echo runtime built successfully!"
