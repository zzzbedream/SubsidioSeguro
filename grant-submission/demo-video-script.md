# SubsidioSeguro – Guión del Video Demo (2:30 minutos)

> **Formato**: Loom / OBS con pantalla compartida + cámara en esquina
> **Público**: Comité Spark Track de Worldcoin
> **Objetivo**: Demostrar que el código funciona y el problema es real

---

## 🎬 ESCENA 1: El Problema (0:00 – 0:30)

**Pantalla**: Slide 1 del pitch-deck (logo + título)
**Voz en off**:

> "Hola, somos SubsidioSeguro. En Chile, el gobierno destina más de 5 mil millones de dólares anuales en subsidios de vivienda, salud y educación. La Contraloría General ha documentado 780 millones de dólares en irregularidades en los últimos 5 años."

**Pantalla**: Cambiar a Slide 2 (El Problema, con el diagrama de ciclo de fraude)

> "El fraude principal es la duplicación: un mismo ciudadano solicita el mismo subsidio a través de múltiples intermediarios. El sistema actual depende de confianza humana en cada eslabón. Nosotros la reemplazamos con matemática verificable."

---

## 🎬 ESCENA 2: La Solución en 15 Segundos (0:30 – 0:45)

**Pantalla**: Slide 3 (Arquitectura: Frontend → Relayer → World Chain)
**Voz en off**:

> "Nuestra solución usa World ID para verificar la unicidad del ciudadano sin revelar su identidad. La prueba ZK se verifica matemáticamente ON-CHAIN dentro del smart contract — no en un servidor centralizado. El ciudadano nunca paga gas."

---

## 🎬 ESCENA 3: Demo en Vivo – Frontend (0:45 – 1:15)

**Pantalla**: `http://localhost:5173` (Frontend PWA corriendo)

> "Veamos la experiencia del ciudadano."

1. **Mostrar pantalla de Bienvenida** (texto grande, lenguaje simple)
   > "El diseño está pensado para adultos mayores — texto grande, alto contraste, español simple."

2. **Clic en "Comenzar Verificación"** → Se muestra el LegalSlider
   > "Antes de verificar, el ciudadano debe dar consentimiento informado deslizando este control. Esto cumple con la Ley 19.628 de Protección de Datos de Chile."

3. **Deslizar el slider hasta el final** → Se activa el botón de World ID
   > "El slider es intencional — es fricción por diseño. Evita clics accidentales."

4. **Clic en "Verificar con World ID"** → Se abre el modal de IDKit
   > "Aquí el ciudadano escanea el QR con World App. La prueba ZK se genera en su teléfono — nunca sale de su dispositivo."

*(Si no tienes World App configurado, mostrar el QR brevemente y explicar)*

> "En este demo estamos en staging. En producción, el ciudadano confirma con biometría en World App y la prueba se envía automáticamente."

---

## 🎬 ESCENA 4: Demo en Vivo – Terminal del Backend (1:15 – 1:45)

**Pantalla**: Terminal dividida. Arriba: backend logs. Abajo: Worldscan.

> "Veamos qué pasa detrás de escena en nuestro Relayer."

1. **Mostrar logs del backend**:
   ```
   [Verify] ✅ compositeKey=0xaabb... tx=0x1234... gas=127450
   ```
   > "El backend recibe la prueba, la desempaqueta, simula con staticCall para ahorrar gas si el proof es inválido, y la envía a World Chain. El contrato ejecuta verifyProof ON-CHAIN."

2. **Abrir Worldscan** (`https://sepolia.worldscan.org/tx/0x...`)
   > "Y aquí en Worldscan pueden ver la transacción verificada. El nullifier hash está registrado en la blockchain. Si alguien intenta el mismo trámite, el contrato lo rechaza."

---

## 🎬 ESCENA 5: Demo en Vivo – Dashboard Municipal (1:45 – 2:05)

**Pantalla**: `http://localhost:5174` (Dashboard corriendo)

1. **Login** con `admin@municipalidad.cl`
   > "El funcionario municipal accede al Dashboard de Auditoría."

2. **Mostrar Stats** (tarjetas KPI)
   > "Ve métricas anónimas: total de verificaciones, tasa de éxito, gas ahorrado al ciudadano. Cero datos personales."

3. **Cambiar a tabla de Registros**
   > "Y aquí el registro de cada verificación — con links directos a Worldscan para auditoría pública. Los nullifier hashes son opacos: revelan unicidad, no identidad."

---

## 🎬 ESCENA 6: Tests y Seguridad (2:05 – 2:20)

**Pantalla**: Terminal con tests de Hardhat

1. **Correr `npx hardhat test`** (mostrar los 27 tests pasando)
   > "27 tests unitarios verifican: registro, duplicados, expiración TTL, revocación, control de acceso, y rechazo de pruebas ZK inválidas."

2. **Mostrar brevemente el stress test** (output del reporte)
   > "Nuestro script de estrés envía cientos de payloads falsos al Relayer. El rate limiter los bloquea, el staticCall los rechaza, y cero gas se gasta en la blockchain."

---

## 🎬 ESCENA 7: Call to Action (2:20 – 2:30)

**Pantalla**: Slide final del pitch-deck

> "SubsidioSeguro no es un experimento técnico. Es infraestructura anti-fraude lista para producción, construida nativamente sobre World ID y World Chain. Con el Grant de 50,000 dólares, lanzaremos un piloto con una municipalidad real en Chile dentro de 3 meses."

> "El código es open-source. Gracias."

**Pantalla**: Mostrar URL del repositorio de GitHub

---

## 📋 Checklist Pre-Grabación

- [ ] Backend corriendo (`cd backend && npm run dev`)
- [ ] Frontend corriendo (`cd frontend && npm run dev`)
- [ ] Dashboard corriendo (`cd dashboard && npm run dev` en puerto 5174)
- [ ] Contrato desplegado en World Chain Sepolia
- [ ] Txs visibles en Worldscan con txHash válido
- [ ] Relayer wallet con saldo suficiente (acumular 3-4 días de faucet)
- [ ] Alchemy RPC privado configurado (no público)
- [ ] Pitch deck slides listas (Marp → PDF o pantalla)
- [ ] Loom/OBS configurado: pantalla + cámara en esquina
- [ ] Audio: micrófono decente, sin ruido de fondo
