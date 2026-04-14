# 🚀 Fenine ENS Integration untuk Blockscout Explorer

## Overview

Integration ini menambahkan **Fenine ENS (.fen domains)** ke Blockscout explorer di `https://explorer.fene.app`.

### Components

1. **fens-subgraph** - Graph Protocol subgraph untuk indexing ENS events
2. **graph-node** - The Graph node untuk indexing blockchain data
3. **bens-server** - Blockscout ENS service untuk serving indexed data

---

## 📋 Deployed Contracts (Fenine Network)

| Contract | Address | Purpose |
|----------|---------|---------|
| ENSRegistry | `0xb2f201923825b18e841ff5791ee11d3d294887fa` | Core registry |
| BaseRegistrar | `0x6ed1b05b4ec3c8b0e1c77e60769f8600c2c0eb77` | .fen registrar (ERC721) |
| FENRegistrarController | `0xf2613792830fbf08310f350e084cfda581a925e9` | Registration controller |
| NameWrapper | `0xD6410c06dDB02e0b495A2bdFe99f420f12DFE87c` | ERC-1155 wrapper |
| PublicResolver | `0xefd8d9b5EF524f58BC82BC672AdeB5c1e89BA6aC` | Standard resolver |

**Network Info**:
- Chain ID: `920`
- RPC: `https://rpc.fene.app`
- Explorer: `https://explorer.fene.app`
- TLD: `.fen`

---

## 🏗️ Setup Instructions

### Prerequisites

```bash
# Install dependencies
sudo apt install postgresql docker docker-compose
npm install -g yarn
cargo install just

# Clone blockscout-rs
cd /home/kavn/blockchain/fenines/blockscout-rs/blockscout-ens
```

### Step 1: Start Graph Node

```bash
# Start graph-node, IPFS, and PostgreSQL
just graph-node-start

# Verify services running
docker ps
# Should see: graph-node-dev, gn-ipfs-dev, gn-postgres-dev
```

Graph Node akan listening di:
- HTTP: `http://localhost:8000`
- WebSocket: `ws://localhost:8001`
- JSON-RPC (admin): `http://localhost:8020`
- Index node: `http://localhost:8030`
- Metrics: `http://localhost:8040`

### Step 2: Deploy Fenine ENS Subgraph

```bash
# Method 1: Using justfile (recommended)
just deploy-subgraph fens

# Method 2: Manual deployment
cd graph-node/subgraphs/fens-subgraph
yarn install
yarn codegen
yarn build
yarn create-local
yarn deploy
```

**Expected Output**:
```
✔ Upload subgraph to IPFS
✔ Deploy to Graph Node

Deployed to http://localhost:8000/subgraphs/name/fens-subgraph
```

### Step 3: Verify Subgraph Indexing

```bash
# Check indexing status
curl http://localhost:8000/subgraphs/name/fens-subgraph | jq .

# Expected response
{
  "synced": false,
  "health": "healthy",
  "chains": [
    {
      "network": "fenine",
      "chainHeadBlock": {
        "number": "12345"
      },
      "latestBlock": {
        "number": "100"
      }
    }
  ]
}
```

Wait until `"synced": true` before proceeding.

### Step 4: Start BENS Server

```bash
# Configure database
export BENS__DATABASE__CONNECT__URL="postgresql://graph-node:let-me-in@localhost:5432/graph-node"
export BENS__DATABASE__CREATE_DATABASE=false
export BENS__DATABASE__RUN_MIGRATIONS=true

# Start BENS server
just run-dev

# Server will start on http://localhost:8050
```

**Expected Output**:
```
🚀 Starting BENS server...
✅ Connected to database
✅ Loaded 1 networks (920: Fenine)
✅ Loaded 1 protocols (fens)
🌐 Server listening on 0.0.0.0:8050
```

### Step 5: Test API

```bash
# Test domain lookup
curl "http://localhost:8050/api/v1/920/domains/test.fen" | jq .

# Expected response
{
  "id": "test.fen",
  "name": "test.fen",
  "resolved_address": {
    "hash": "0x00000023DfCdE07675ac95bd09f5DBC2814fEb90"
  },
  "owner": "0x00000023DfCdE07675ac95bd09f5DBC2814fEb90",
  "registration_date": "2026-04-08T...",
  "expiration_date": "2027-04-08T...",
  "is_wrapped": true
}

# Test address resolution
curl "http://localhost:8050/api/v1/920/addresses/0x00000023DfCdE07675ac95bd09f5DBC2814fEb90" | jq .

# Expected response
{
  "address": "0x00000023DfCdE07675ac95bd09f5DBC2814fEb90",
  "names": [
    {
      "name": "test.fen",
      "protocol": "fens"
    }
  ]
}
```

---

## 🔧 Integration dengan Blockscout Explorer

### Option 1: Docker Deployment

Edit `docker-compose.yml` di blockscout instance:

```yaml
services:
  backend:
    environment:
      # ... existing env vars ...
      BENS_SERVICE_URL: "http://bens-server:8050"
      BENS_ENABLED: "true"
    depends_on:
      - bens-server

  bens-server:
    image: ghcr.io/blockscout/bens:latest
    environment:
      BENS__DATABASE__CONNECT__URL: "postgresql://graph-node:let-me-in@postgres:5432/graph-node"
      BENS__SERVER__HTTP__ADDR: "0.0.0.0:8050"
      BENS__SUBGRAPHS_READER__REFRESH_CACHE_SCHEDULE: "0 0 * * * *"
    ports:
      - "8050:8050"
    depends_on:
      - graph-node

  graph-node:
    image: graphprotocol/graph-node:v0.34.1
    environment:
      postgres_host: postgres
      postgres_user: graph-node
      postgres_pass: let-me-in
      postgres_db: graph-node
      ipfs: 'ipfs:5001'
      GRAPH_NODE_CONFIG: /config.toml
    volumes:
      - ./graph-node/config.toml:/config.toml
    depends_on:
      - ipfs
      - postgres
```

### Option 2: Standalone Service

Deploy BENS sebagai standalone service:

```bash
# Build Docker image
docker build -t fens-bens:latest .

# Run container
docker run -d \
  --name fens-bens \
  -p 8050:8050 \
  -e BENS__DATABASE__CONNECT__URL="postgresql://..." \
  -e BENS__SERVER__HTTP__ADDR="0.0.0.0:8050" \
  fens-bens:latest

# Configure Blockscout to use this service
# In blockscout backend env:
BENS_SERVICE_URL=http://<bens-server-ip>:8050
BENS_ENABLED=true
```

---

## 📊 Monitoring & Troubleshooting

### Check Graph Node Health

```bash
# Check indexing progress
curl http://localhost:8000/subgraphs/name/fens-subgraph/graphql \
  -H "Content-Type: application/json" \
  -d '{"query": "{ _meta { block { number } } }"}'

# Check for errors
docker logs graph-node-dev | tail -100
```

### Check BENS Server Health

```bash
# Health endpoint
curl http://localhost:8050/health

# Metrics endpoint
curl http://localhost:8050/metrics

# Check loaded protocols
curl http://localhost:8050/api/v1/protocols | jq .
```

### Common Issues

**1. Subgraph not syncing**
```bash
# Check RPC connectivity
curl -X POST https://rpc.fene.app \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","method":"eth_blockNumber","params":[],"id":1}'

# Restart graph-node
docker restart graph-node-dev
```

**2. BENS server can't connect to database**
```bash
# Verify PostgreSQL running
docker ps | grep postgres

# Test connection
psql postgresql://graph-node:let-me-in@localhost:5432/graph-node -c "SELECT 1"
```

**3. No data returned from API**
```bash
# Check subgraph deployed
curl http://localhost:8020/ \
  -X POST \
  -H "Content-Type: application/json" \
  -d '{"query": "{ subgraphs { name } }"}'

# Check if domain exists
curl http://localhost:8000/subgraphs/name/fens-subgraph/graphql \
  -H "Content-Type: application/json" \
  -d '{"query": "{ domains(first: 10) { name } }"}'
```

---

## 🎯 Production Deployment

### Recommended Architecture

```
┌─────────────────┐
│  Blockscout UI  │
└────────┬────────┘
         │
         ▼
┌─────────────────┐      ┌──────────────┐
│ Blockscout API  │─────▶│ BENS Server  │
└─────────────────┘      └──────┬───────┘
                                │
                                ▼
                         ┌──────────────┐
                         │  Graph Node  │
                         └──────┬───────┘
                                │
                                ▼
                         ┌──────────────┐
                         │ Fenine RPC   │
                         │ rpc.fene.app │
                         └──────────────┘
```

### Production Checklist

- [ ] Graph Node connected to reliable Fenine RPC
- [ ] PostgreSQL with sufficient storage (estimate: 10GB for 1M domains)
- [ ] BENS server with adequate resources (2 CPU, 4GB RAM minimum)
- [ ] Enable HTTPS for BENS API
- [ ] Set up monitoring (Prometheus + Grafana)
- [ ] Configure log aggregation
- [ ] Set up automatic backups for PostgreSQL
- [ ] Enable rate limiting on BENS API
- [ ] Configure cache refresh schedule (default: hourly)

### Performance Optimization

```toml
# graph-node/config.toml

[store.primary]
pool_size = 100  # Increase for high load

[chains.fenine]
polling_interval = 2000  # Poll every 2 seconds
```

```bash
# BENS server env
export BENS__SUBGRAPHS_READER__REFRESH_CACHE_SCHEDULE="0 */5 * * * *"  # Every 5 minutes
export BENS__SERVER__HTTP__MAX_BODY_SIZE=4194304  # 4MB
```

---

## 📈 Expected Results

After successful deployment, users di `https://explorer.fene.app` akan bisa:

1. **See domain names** instead of addresses:
   - `0x0000...eb90` → `test.fen`

2. **Click domain** untuk view details:
   - Owner address
   - Registration date
   - Expiration date
   - Resolver records

3. **Search by domain**:
   - Search `test.fen` di explorer
   - Redirect ke owner address

4. **Reverse resolution**:
   - View address page
   - See "Primary Name: test.fen"

---

## 🧪 Testing

```bash
# Test domain yang sudah registered
curl "http://localhost:8050/api/v1/920/domains/test.fen" | jq .

# Test reverse resolution
curl "http://localhost:8050/api/v1/920/addresses/0x00000023DfCdE07675ac95bd09f5DBC2814fEb90" | jq .

# Test bulk lookup
curl "http://localhost:8050/api/v1/920/domains:lookup" \
  -X POST \
  -H "Content-Type: application/json" \
  -d '{"names": ["test.fen", "alice.fen", "bob.fen"]}' | jq .
```

---

## 📚 API Documentation

Full API docs: https://blockscout.github.io/swaggers/services/bens/main/index.html

**Common Endpoints**:

- `GET /api/v1/{chain_id}/domains/{name}` - Get domain info
- `GET /api/v1/{chain_id}/addresses/{address}` - Get address names
- `POST /api/v1/{chain_id}/domains:lookup` - Bulk domain lookup
- `GET /api/v1/protocols` - List all protocols
- `GET /health` - Health check
- `GET /metrics` - Prometheus metrics

---

## 🎉 Success Criteria

✅ Graph node syncing Fenine blocks  
✅ Subgraph indexed all ENS events  
✅ BENS server returning domain data  
✅ Blockscout showing domain names  
✅ Reverse resolution working  
✅ All API endpoints responding  

---

## 🔗 Links

- **Fenine Network**: https://fenine.network
- **Fenine Explorer**: https://explorer.fene.app
- **Fenine RPC**: https://rpc.fene.app
- **Blockscout ENS Docs**: https://docs.blockscout.com/
- **The Graph Docs**: https://thegraph.com/docs/

---

**Need help? Contact Fenine team!** 🚀
