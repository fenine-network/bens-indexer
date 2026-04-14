#!/bin/bash
# Fenine ENS Blockscout - Quick Deploy Script

set -e

echo "🚀 Deploying Fenine ENS to Blockscout"
echo "======================================"
echo ""

# Check if running in correct directory
if [ ! -f "justfile" ]; then
    echo "❌ Error: Must run from blockscout-ens directory"
    exit 1
fi

# Step 1: Start Graph Node Stack
echo "📦 Step 1: Starting Graph Node Stack..."
just graph-node-start
echo "✅ Graph Node started"
echo ""

# Wait for services to be ready
echo "⏳ Waiting for services to start (30 seconds)..."
sleep 30

# Step 2: Deploy Subgraph
echo "📦 Step 2: Deploying Fenine ENS Subgraph..."
just deploy-subgraph fens
echo "✅ Subgraph deployed"
echo ""

# Step 3: Wait for initial indexing
echo "⏳ Waiting for initial indexing (60 seconds)..."
sleep 60

# Step 4: Check subgraph status
echo "📊 Checking subgraph status..."
curl -s http://localhost:8000/subgraphs/name/fens-subgraph | jq '.synced, .health'
echo ""

# Step 5: Start BENS Server
echo "📦 Step 3: Starting BENS Server..."
export BENS__DATABASE__CONNECT__URL="postgresql://graph-node:let-me-in@localhost:5432/graph-node"
export BENS__DATABASE__CREATE_DATABASE=false
export BENS__DATABASE__RUN_MIGRATIONS=true
export BENS__SERVER__HTTP__ADDR="0.0.0.0:8050"

# Start in background
nohup just run-dev > bens-server.log 2>&1 &
BENS_PID=$!

echo "✅ BENS Server started (PID: $BENS_PID)"
echo ""

# Wait for BENS to be ready
echo "⏳ Waiting for BENS Server to be ready..."
for i in {1..30}; do
    if curl -s http://localhost:8050/health > /dev/null; then
        echo "✅ BENS Server is ready!"
        break
    fi
    sleep 2
done

echo ""
echo "═════════════════════════════════════"
echo "✅ DEPLOYMENT COMPLETE!"
echo "═════════════════════════════════════"
echo ""
echo "Services Running:"
echo "  Graph Node:   http://localhost:8000"
echo "  Graph Admin:  http://localhost:8020"
echo "  BENS Server:  http://localhost:8050"
echo "  IPFS:         http://localhost:5001"
echo "  PostgreSQL:   localhost:5432"
echo ""
echo "Test Commands:"
echo "  curl http://localhost:8050/api/v1/920/domains/test.fen | jq ."
echo "  curl http://localhost:8050/api/v1/920/addresses/0x00000023DfCdE07675ac95bd09f5DBC2814fEb90 | jq ."
echo ""
echo "Logs:"
echo "  Graph Node: docker logs graph-node-dev"
echo "  BENS Server: tail -f bens-server.log"
echo ""
echo "Next Steps:"
echo "  1. Verify indexing: curl http://localhost:8000/subgraphs/name/fens-subgraph | jq ."
echo "  2. Test API: curl http://localhost:8050/api/v1/920/domains/test.fen"
echo "  3. Configure Blockscout with BENS_SERVICE_URL=http://localhost:8050"
echo ""
