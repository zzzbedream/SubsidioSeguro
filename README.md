# SubsidioSeguro

Plataforma B2B2G para prevención de fraude en subsidios estatales chilenos mediante **verificación ZK on-chain** con World ID en World Chain (L2 de Optimism).

## Arquitectura

```
                    ┌──────────────────────────────────────────────┐
                    │  Frontend PWA (React + Vite)                │
  Ciudadano ──────► │  LegalSlider → WorldIDButton (IDKit)        │
  (Browser)         │  signal = idTramiteHash                     │
                    └──────────────┬───────────────────────────────┘
                                   │ POST /api/v1/verify
                    ┌──────────────▼───────────────────────────────┐
                    │  Backend Relayer (Express + TypeScript)      │
                    │  ├── API Key auth (B2B2G)                   │
                    │  ├── Rate limiter                           │
                    │  ├── proofUnpacker (SDK → uint256[8])        │
                    │  ├── staticCall simulation (save gas)        │
                    │  ├── p-queue nonce mutex                     │
                    │  └── Prisma audit log (PostgreSQL)           │
                    └──────────────┬───────────────────────────────┘
                                   │ registerAndVerify()
                    ┌──────────────▼───────────────────────────────┐
                    │  NullifierRegistry.sol (World Chain)         │
                    │  ├── IWorldID.verifyProof() ON-CHAIN         │
                    │  ├── TTL auto-expiry (SERNAC compliance)     │
                    │  └── Events para auditoría                   │
                    └──────────────────────────────────────────────┘
```

### Decisiones clave

| Decisión | Motivo |
|----------|--------|
| `signal = idTramiteHash` | Ancla la prueba ZK al trámite específico, previene replay |
| Verificación **ON-CHAIN** | El contrato ejecuta `verifyProof()` — no "trust me bro" |
| TTL automático | Datos caducan sin intervención (SERNAC / Ley 19.628) |
| `RELAYER_ROLE` | Ciudadanos nunca pagan gas; backend patrocina txs |
| `staticCall` pre-sim | Ahorra gas rechazando pruebas inválidas antes del tx |
| p-queue nonce mutex | Previene colisiones de nonce bajo carga concurrente |
| Zero-logs | Backend no registra IP, User-Agent, ni datos del dispositivo |

## Quick Start

```bash
# ─── Smart Contracts ─────────────────────────
npm install
npx hardhat compile
npx hardhat test           # 27 tests ✅

# ─── Backend Relayer ─────────────────────────
cd backend
npm install
cp .env.example .env       # Configurar RELAYER_PRIVATE_KEY + DB
npm run dev                # http://localhost:3001

# ─── Frontend PWA ────────────────────────────
cd ../frontend
npm install
cp .env.example .env       # Configurar VITE_API_URL + VITE_API_KEY
npm run dev                # http://localhost:5173

# ─── Deploy a World Chain Sepolia ────────────
cd ..
cp .env.example .env       # Configurar PRIVATE_KEY
npx hardhat run scripts/deploy.js --network worldchain_sepolia
```

## Estructura del mono-repo

```
├── contracts/
│   ├── NullifierRegistry.sol          # Contrato principal (ZK + TTL)
│   ├── interfaces/IWorldID.sol        # Interfaz World ID Router
│   ├── helpers/ByteHasher.sol         # hashToField() para ZK
│   └── mocks/MockWorldID.sol          # Mock para tests
├── test/
│   └── NullifierRegistry.test.js      # 27 test cases
├── scripts/
│   ├── deploy.js                      # Deploy + verificación en explorer
│   └── utils/proofUnpacker.js         # SDK JSON → uint256[8]
├── backend/                           # Relayer API (TypeScript)
│   ├── src/
│   │   ├── server.ts                  # Express entry point
│   │   ├── controllers/verifyController.ts
│   │   ├── services/relayerService.ts  # p-queue + staticCall
│   │   ├── services/proofUnpacker.ts
│   │   └── middleware/
│   │       ├── apiKeyAuth.ts          # B2B2G API key
│   │       └── rateLimiter.ts         # Anti gas-exhaustion
│   └── prisma/schema.prisma          # Audit log (PostgreSQL)
├── frontend/                          # PWA (React + Vite)
│   └── src/
│       ├── App.tsx                    # 4-step flow
│       ├── components/
│       │   ├── LegalSlider.tsx        # Consent slider
│       │   └── WorldIDButton.tsx      # IDKit integration
│       └── App.css                    # Accessible dark UI
└── hardhat.config.js
```

## API del Backend

### `POST /api/v1/verify`

```
Headers: x-api-key: key_municipalidad_santiago_2024
Body: { proof, nullifier_hash, merkle_root, idTramiteHash }
Response: { success: true, data: { txHash, compositeKey, blockNumber, gasUsed } }
```

### `GET /api/v1/check/:compositeKey` — Read-only nullifier check
### `GET /api/v1/audit/:apiKeyId` — Audit logs per B2B client
### `GET /api/v1/health` — Relayer balance monitoring

## 🔒 Seguridad

| Ataque | Defensa |
|--------|---------|
| Gas exhaustion | `staticCall` + rate limiter + API key auth |
| Nonce collision | p-queue (concurrency=1) serializa txs |
| Replay attack | `signal = idTramiteHash` ancla proof al trámite |
| Tracking (SERNAC) | Zero-logs: no IP, no User-Agent |
| Relayer drained | `/health` endpoint alerta saldo bajo |

## Roles del contrato

| Rol | Permisos |
|-----|----------|
| `ADMIN_ROLE` | Revocar nullifiers, cambiar TTL, toggle relayer |
| `PAUSER_ROLE` | Pause/unpause emergencia |
| `RELAYER_ROLE` | `registerAndVerify()` (cuando `relayerRestricted = true`) |

## Verificación en Explorer

```bash
npx hardhat verify --network worldchain_sepolia <ADDRESS> \
  "0x57f928158C3EE7CDad1e4D8642503c4D0201f611" 365 true
```

## Licencia

MIT
