# SubsidioSeguro – Security Summary

## Resumen Ejecutivo

SubsidioSeguro es una plataforma B2B2G que utiliza pruebas de conocimiento cero (World ID) y contratos inteligentes en World Chain (L2 de Optimism) para prevenir el fraude en subsidios estatales chilenos. Este documento resume las mitigaciones de seguridad implementadas en la arquitectura.

---

## 1. Verificación ZK On-Chain (No "Trust Me Bro")

| Aspecto | Implementación |
|---------|---------------|
| **Contrato** | `NullifierRegistry.sol` llama `IWorldID.verifyProof()` directamente |
| **Flujo** | Frontend genera proof → Backend envía a blockchain → Contrato verifica la matemática |
| **Riesgo mitigado** | Backend comprometido no puede registrar nullifiers falsos |

```solidity
// La verificación sucede DENTRO del contrato, no en el backend
worldIdRouter.verifyProof(root, groupId, signalHash, nullifierHash, externalNullifierHash, proof);
```

---

## 2. Signal Binding (Anti-Replay)

| Aspecto | Implementación |
|---------|---------------|
| **signal** | `idTramiteHash` (hash del trámite específico) |
| **compositeKey** | `keccak256(nullifierHash, signal)` |
| **Riesgo mitigado** | Prueba ZK interceptada es inútil para otro trámite |

Si un atacante captura el payload JSON y lo envía para un trámite diferente, el contrato computará un `compositeKey` distinto y la verificación fallará.

---

## 3. TTL Auto-Expirable (SERNAC / Ley 19.628)

| Aspecto | Implementación |
|---------|---------------|
| **Storage** | `_nullifierExpirations[compositeKey] = block.timestamp + ttl` |
| **Expiración** | `isNullifierValid()` retorna `false` cuando `block.timestamp > expiration` |
| **Riesgo mitigado** | Datos caducan automáticamente sin intervención manual |
| **Compliance** | Ley 19.628 de Protección de Datos Personales de Chile |

---

## 4. Protección Gas Exhaustion (staticCall)

| Aspecto | Implementación |
|---------|---------------|
| **Pre-simulación** | `contract.registerAndVerify.staticCall(...)` antes del tx real |
| **Rate Limiting** | Por API Key, configurable (30 req/min default) |
| **API Key Auth** | Server-to-server (B2B2G), nunca expuesta en frontend |
| **Riesgo mitigado** | Atacante no puede drenar la wallet del Relayer con proofs inválidos |

---

## 5. Zero-Logs Policy

| Dato | ¿Se registra? |
|------|---------------|
| `nullifierHash` | ✅ Sí (anónimo) |
| `txHash` | ✅ Sí (recibo blockchain) |
| `compositeKey` | ✅ Sí (hash opaco) |
| IP del ciudadano | ❌ **NUNCA** |
| User-Agent | ❌ **NUNCA** |
| Device fingerprint | ❌ **NUNCA** |
| Datos biométricos | ❌ **NUNCA** (procesados solo en World App) |

---

## 6. Control de Acceso (OpenZeppelin v5)

| Rol | Permisos | Holder |
|-----|----------|--------|
| `DEFAULT_ADMIN_ROLE` | Gestionar roles | Multisig (producción) |
| `ADMIN_ROLE` | Revocar, TTL, toggle | Multisig (producción) |
| `PAUSER_ROLE` | Pause/Unpause | Multisig (producción) |
| `RELAYER_ROLE` | `registerAndVerify()` | Wallet del backend |

---

## 7. Nonce Management

| Aspecto | Implementación |
|---------|---------------|
| **Serialización** | p-queue (concurrency=1) |
| **Detección de gap** | `getTransactionCount("pending")` |
| **Riesgo mitigado** | Transacciones simultáneas no colisionan |

---

## Vectores de Ataque Residuales

| Vector | Severidad | Mitigación |
|--------|-----------|------------|
| RPC node compromise | Media | Usar proveedor robusto (Alchemy/Infura) |
| API key leak | Media | Rotación periódica, solo server-to-server |
| Relayer wallet drained | Alta | Monitoreo de saldo (/health), alertas |
| 51% attack on World Chain | Baja | Inherente a L2, mitigado por Optimism fraud proofs |

---

*Documento generado para auditoría interna. Para auditoría externa, contratar firma especializada (OpenZeppelin, Trail of Bits, Halborn).*
