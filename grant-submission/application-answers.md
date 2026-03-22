# SubsidioSeguro – Spark Grant Application

## 1. Project Name

**SubsidioSeguro** — Plataforma B2B2G de verificación anti-fraude para subsidios estatales usando World ID y World Chain.

---

## 2. One-Line Description

Sistema que permite a municipalidades chilenas verificar la unicidad de solicitantes de subsidios usando pruebas de conocimiento cero (World ID), sin almacenar datos personales, con verificación on-chain en World Chain.

---

## 3. Problem Statement

Chile destina más de **$5B USD anuales** en subsidios estatales (vivienda, salud, educación). La Contraloría General ha documentado **$780M USD en irregularidades** entre 2019-2023, incluyendo:

- **Duplicación de solicitudes**: Un mismo ciudadano solicita el mismo subsidio a través de múltiples consultoras o municipalidades.
- **Suplantación**: Terceros presentan solicitudes usando datos de ciudadanos vulnerables (adultos mayores, personas en situación de discapacidad).
- **Opacidad**: No existe un registro unificado y auditable de verificaciones de identidad que permita detectar fraude en tiempo real.

El sistema actual depende de verificaciones manuales por funcionarios municipales, sin trazabilidad criptográfica ni protección de privacidad.

---

## 4. Solution

SubsidioSeguro implementa un patrón de **Nullifier Registry con verificación ZK on-chain**:

1. **El ciudadano** verifica su identidad con World App (Orb verification level).
2. **La prueba ZK** se genera en el dispositivo del ciudadano, sin exponer datos biométricos.
3. **El signal criptográfico** es el `idTramiteHash` (hash del trámite específico), lo que ancla la prueba a esa solicitud exacta.
4. **El Backend Relayer** (Node.js/TypeScript) recibe la prueba, simula la transacción con `staticCall` para ahorrar gas, y la envía a World Chain.
5. **El Smart Contract** (`NullifierRegistry.sol`) ejecuta `IWorldID.verifyProof()` **on-chain** — la blockchain verifica la matemática, no un servidor centralizado.
6. **El nullifier** se registra con un TTL automático (expiración configurable), cumpliendo con la Ley 19.628 de Protección de Datos.

### Diferencial técnico

Nuestro contrato **no** usa el patrón "trust me bro" (backend verifica off-chain y le dice al contrato que guarde). La verificación matemática del proof de Groth16 sucede **dentro del smart contract**, usando el World ID Router.

---

## 5. Tech Stack

| Componente | Tecnología | Justificación |
|------------|------------|---------------|
| Blockchain | World Chain (L2 Optimism) | Costos bajos, seguridad L1 |
| Identity | World ID (Orb level) | Unicidad humana sin datos personales |
| ZK Proofs | Groth16 via IWorldID Router | Verificación on-chain |
| Smart Contract | Solidity 0.8.24 + OpenZeppelin v5 | AccessControl, Pausable |
| Backend | Node.js + Express + TypeScript | Nativo del ecosistema Web3 |
| Frontend | React + Vite + @worldcoin/idkit | PWA para adultos mayores |
| Database | PostgreSQL + Prisma | Solo audit logs anónimos |
| Nonce mgmt | p-queue (concurrency=1) | Prevención de colisiones |

---

## 6. Current Status

### Completado ✅

- **Smart Contract** (`NullifierRegistry.sol`): 27/27 tests passing, ZK on-chain, TTL, Relayer pattern
- **Backend Relayer** (TypeScript): staticCall simulation, p-queue nonce mutex, API key auth, rate limiter, Prisma audit
- **Frontend PWA** (React): LegalSlider consent, WorldIDButton (IDKit v4), accessible dark UI
- **Dashboard Municipal**: Stats KPIs, audit log viewer, mock JWT auth
- **Stress Test**: Script con 3 modos (stress, rate-limit, mutex)
- **Audit Templates**: Instrucciones Slither/Mythril, security summary

### Pendiente

- Deploy a World Chain Sepolia (contrato compilado y testeado)
- Piloto con 1 municipalidad real
- Auditoría externa de seguridad

---

## 7. Funding Request: $50,000 USD

### Desglose por hitos

| Hito | Monto | Timeline | Entregable verificable |
|------|-------|----------|----------------------|
| **H1: Deploy + Integration** | $15,000 | Mes 1-2 | Contrato verificado en Worldscan, backend en producción |
| **H2: Piloto Municipal** | $20,000 | Mes 3-4 | 500 verificaciones reales, métricas de dashboard |
| **H3: Auditoría + Documentación** | $15,000 | Mes 5-6 | Reporte Slither/Mythril publicado, whitepaper técnico |

### Distribución del presupuesto

| Categoría | % | USD |
|-----------|---|-----|
| Desarrollo (2 FTE × 3 meses) | 50% | $25,000 |
| Infraestructura (RPC, hosting, DB) | 15% | $7,500 |
| Auditoría externa (firma especializada) | 20% | $10,000 |
| Legal (compliance SERNAC) | 10% | $5,000 |
| Gas fees (World Chain Sepolia + Mainnet) | 5% | $2,500 |

---

## 8. Team

| Nombre | Rol | Experiencia |
|--------|-----|-------------|
| [CEO] | CEO & Product | GovTech, relaciones institucionales, regulación SERNAC |
| [CTO] | CTO & Engineering | Full-stack Web3, Solidity, ethers.js, World ID SDK |

---

## 9. Why World ID / World Chain?

1. **Prueba de unicidad humana** sin revelar identidad — exactamente lo que necesitamos para subsidios
2. **L2 con costos mínimos** — permite que el Relayer pague gas sin arruinar la economía del modelo
3. **Ecosystem alignment** — SubsidioSeguro es un caso de uso de impacto social que demuestra la utilidad de World ID más allá de crypto
4. **Expansión a LegalTech** — El patrón NullifierRegistry + TTL es reutilizable para notarizaciones, votaciones, y certificaciones

---

## 10. Geographic Focus

**Chile** como mercado primario:
- 345 municipalidades (TAM inmediato)
- Ley 19.628 vigente (compliance listo)
- ClaveÚnica como infraestructura base
- SERNAC como regulador activo

**Argentina** como expansión natural:
- ANSES con problemática similar
- Marco regulatorio compatible
- Economía de escala regional

---

## 11. Success Metrics

| Métrica | Target (6 meses) |
|---------|-------------------|
| Verificaciones exitosas | 500+ |
| Municipalidades activas | 1-3 |
| Incidentes de gas exhaustion | 0 |
| Compliance SERNAC | 100% |
| Latencia promedio | < 3 segundos |
| Uptime del backend | 99.5% |

---

## 12. Links

- **Repositorio**: `github.com/[tu-usuario]/SubsidioSeguro`
- **Smart Contract**: `[dirección en Worldscan Sepolia]`
- **Demo Video**: `[link a Loom/YouTube]`
- **Documentación técnica**: `README.md` en el repositorio

---

*Documento preparado para la postulación al Spark Track de Worldcoin.*
*Todos los valores de funding están expresados en USD y sujetos a los términos del programa.*
