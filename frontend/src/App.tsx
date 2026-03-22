/**
 * SubsidioSeguro – Frontend App
 *
 * Flow for elderly Chilean citizens:
 * 1. Welcome screen with large text
 * 2. Legal consent slider (must slide to authorize)
 * 3. World ID verification button (enabled after consent)
 * 4. Success screen with txHash
 *
 * UX: "Fricción por Diseño" — intentional friction via
 * the LegalSlider ensures informed consent (Ley 19.628).
 */

import { useState, useMemo } from "react";
import { LegalSlider } from "./components/LegalSlider";
import { WorldIDButton } from "./components/WorldIDButton";
import type { VerificationResponse } from "./components/WorldIDButton";
import "./App.css";

// Generate a deterministic idTramiteHash from trámite info
// In production, this comes from the municipality's system
function generateIdTramiteHash(tramiteId: string): string {
  // Simple hash for demo; in production use keccak256 from ethers
  const encoder = new TextEncoder();
  const data = encoder.encode(tramiteId);
  let hash = 0n;
  for (const byte of data) {
    hash = (hash << 8n) | BigInt(byte);
  }
  // Pad to bytes32
  return "0x" + hash.toString(16).padStart(64, "0");
}

type AppStep = "welcome" | "consent" | "verify" | "success" | "error";

export default function App() {
  const [step, setStep] = useState<AppStep>("welcome");
  const [consentGranted, setConsentGranted] = useState(false);
  const [result, setResult] = useState<VerificationResponse | null>(null);
  const [error, setError] = useState<string>("");

  // Demo trámite ID — in production this would come from the municipality
  const tramiteId = "subsidio-vivienda-2024-001";
  const idTramiteHash = useMemo(
    () => generateIdTramiteHash(tramiteId),
    [tramiteId]
  );

  const appId = import.meta.env.VITE_WORLDCOIN_APP_ID || "app_staging_0000000000000000000000000000";
  const action = import.meta.env.VITE_WORLDCOIN_ACTION || "verify-subsidio";

  const handleConsentGranted = () => {
    setConsentGranted(true);
    // Auto-advance to verify step after a brief moment
    setTimeout(() => setStep("verify"), 800);
  };

  const handleSuccess = (res: VerificationResponse) => {
    setResult(res);
    setStep("success");
  };

  const handleError = (errorMsg: string) => {
    setError(errorMsg);
    setStep("error");
  };

  return (
    <div className="app">
      <header className="app-header">
        <h1 className="app-logo">🛡️ SubsidioSeguro</h1>
        <p className="app-tagline">
          Verificación segura de identidad para subsidios estatales
        </p>
      </header>

      <main className="app-main">
        {/* ─── Step 1: Welcome ─────────────────────────────────── */}
        {step === "welcome" && (
          <div className="step-card welcome-card">
            <div className="welcome-icon">🏠</div>
            <h2>Bienvenido al Portal de Subsidios</h2>
            <p className="welcome-desc">
              Este sistema le permite solicitar su subsidio de forma{" "}
              <strong>segura y privada</strong>, sin compartir sus datos
              personales.
            </p>
            <div className="tramite-info">
              <span className="tramite-label">Trámite:</span>
              <span className="tramite-value">{tramiteId}</span>
            </div>
            <button
              className="btn-primary"
              onClick={() => setStep("consent")}
            >
              Comenzar Verificación →
            </button>
          </div>
        )}

        {/* ─── Step 2: Legal Consent ──────────────────────────── */}
        {step === "consent" && (
          <div className="step-card">
            <LegalSlider onConsentGranted={handleConsentGranted} />
          </div>
        )}

        {/* ─── Step 3: World ID Verification ─────────────────── */}
        {step === "verify" && (
          <div className="step-card verify-card">
            <h2>Verificar su Identidad</h2>
            <p className="verify-desc">
              Presione el botón para abrir <strong>World App</strong> y
              confirmar su identidad. No se guardan sus datos biométricos.
            </p>

            <WorldIDButton
              idTramiteHash={idTramiteHash}
              appId={appId}
              action={action}
              onVerificationSuccess={handleSuccess}
              onVerificationError={handleError}
              disabled={!consentGranted}
            />

            <button
              className="btn-secondary"
              onClick={() => setStep("consent")}
            >
              ← Volver
            </button>
          </div>
        )}

        {/* ─── Step 4: Success ────────────────────────────────── */}
        {step === "success" && result && (
          <div className="step-card success-card">
            <div className="success-icon">✅</div>
            <h2>¡Verificación Exitosa!</h2>
            <p className="success-desc">
              Su solicitud de subsidio ha sido registrada de forma segura en la
              blockchain.
            </p>

            <div className="result-details">
              <div className="result-row">
                <span className="result-label">Transacción:</span>
                <a
                  href={`https://sepolia.worldscan.org/tx/${result.txHash}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="result-value tx-link"
                >
                  {result.txHash.slice(0, 10)}...{result.txHash.slice(-8)}
                </a>
              </div>
              <div className="result-row">
                <span className="result-label">Bloque:</span>
                <span className="result-value">{result.blockNumber}</span>
              </div>
              <div className="result-row">
                <span className="result-label">Gas utilizado:</span>
                <span className="result-value">{result.gasUsed}</span>
              </div>
            </div>

            <p className="success-note">
              Guarde el número de transacción como comprobante. Su municipalidad
              puede verificar este registro en cualquier momento.
            </p>

            <button
              className="btn-primary"
              onClick={() => {
                setStep("welcome");
                setConsentGranted(false);
                setResult(null);
              }}
            >
              Nueva Verificación
            </button>
          </div>
        )}

        {/* ─── Error State ────────────────────────────────────── */}
        {step === "error" && (
          <div className="step-card error-card">
            <div className="error-icon">❌</div>
            <h2>Error en la Verificación</h2>
            <p className="error-desc">{error}</p>
            <button
              className="btn-primary"
              onClick={() => {
                setStep("verify");
                setError("");
              }}
            >
              Intentar de Nuevo
            </button>
          </div>
        )}
      </main>

      <footer className="app-footer">
        <p>
          SubsidioSeguro · Verificación ZK on-chain · Privacidad por diseño ·
          Ley 19.628
        </p>
      </footer>
    </div>
  );
}
