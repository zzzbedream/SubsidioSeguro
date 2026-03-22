# SubsidioSeguro – Instrucciones de Auditoría de Seguridad

## 1. Análisis Estático con Slither

### Instalación

```bash
# Crear entorno virtual Python
python3 -m venv venv
source venv/bin/activate    # Linux/Mac
.\venv\Scripts\activate     # Windows

# Instalar Slither
pip install slither-analyzer

# Verificar instalación
slither --version
```

### Ejecución

```bash
# Desde la raíz del proyecto (donde está hardhat.config.js)
cd /path/to/SubsidioSeguro

# Auditar contrato principal
slither contracts/NullifierRegistry.sol \
  --solc-remaps "@openzeppelin=node_modules/@openzeppelin" \
  --json audit/slither-output.json \
  --sarif audit/slither-output.sarif

# Auditar solo el contrato principal (excluir mocks y tests)
slither contracts/NullifierRegistry.sol \
  --solc-remaps "@openzeppelin=node_modules/@openzeppelin" \
  --exclude-dependencies \
  --filter-paths "mocks" \
  --print human-summary

# Generar reporte detallado
slither contracts/NullifierRegistry.sol \
  --solc-remaps "@openzeppelin=node_modules/@openzeppelin" \
  --print contract-summary,function-summary,vars-and-auth
```

### Resultados Esperados

| Check | Resultado Esperado |
|-------|-------------------|
| Reentrancy | ✅ No aplica (sin llamadas externas a contratos no confiables) |
| Access Control | ✅ `AccessControl` de OpenZeppelin v5 |
| Unchecked calls | ✅ `verifyProof()` revierte internamente |
| State variable shadowing | ✅ Sin shadowing |

---

## 2. Análisis Adicional con Mythril

```bash
# Instalación
pip install mythril

# Ejecución
myth analyze contracts/NullifierRegistry.sol \
  --solc-json mythril-config.json \
  --execution-timeout 300 \
  -o jsonv2 > audit/mythril-output.json
```

### mythril-config.json

```json
{
  "remappings": [
    "@openzeppelin/=node_modules/@openzeppelin/"
  ]
}
```

---

## 3. Gas Report (Hardhat)

```bash
# Instalar plugin
npm install --save-dev hardhat-gas-reporter

# Correr tests con gas report
REPORT_GAS=true npx hardhat test
```

---

## 4. Cobertura de Tests

```bash
# Instalar plugin
npm install --save-dev solidity-coverage

# Ejecutar
npx hardhat coverage
```

---

## 5. Checklist Manual

- [ ] Verificar que `verifyProof()` revierte correctamente con proofs inválidos
- [ ] Verificar que el TTL expira y permite re-registro
- [ ] Verificar que `revokeNullifier()` solo es accesible por `ADMIN_ROLE`
- [ ] Verificar que `pause()` bloquea todas las operaciones de escritura
- [ ] Verificar que el `compositeKey` usa `abi.encodePacked` (no `abi.encode`)
- [ ] Revisar que no hay `selfdestruct` ni `delegatecall`
- [ ] Confirmar que todas las variables de estado son `private` o `internal`
- [ ] Validar que los eventos se emiten antes de cualquier transferencia de estado
