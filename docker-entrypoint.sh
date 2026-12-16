#!/bin/sh
set -e

echo "Running database migrations..."
node ./prisma/run-migrations.mjs || echo "Migration failed — check DATABASE_URL and database connectivity"

echo "Starting AEON Document Log..."
exec env HOSTNAME=0.0.0.0 node server.js
