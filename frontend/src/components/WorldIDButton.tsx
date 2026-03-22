/**
 * WorldIDButton – World ID Verification Component (IDKit v4)
 *
 * Uses @worldcoin/idkit IDKitRequestWidget for verification.
 *
 * ARCHITECTURE:
 * - signal = idTramiteHash (anchors ZK proof to specific trámite)
 * - Proof generated ON USER'S DEVICE by World App
 * - Sent to backend Relayer → contract verifies ON-CHAIN
 * - Citizen NEVER pays gas
 */

import { useState } from "react";
import { IDKitRequestWidget, orbLegacy } from "@worldcoin/idkit";
import type { IDKitResult, IDKitErrorCodes } from "@worldcoin/idkit";

interface WorldIDButtonProps {
    idTramiteHash: string;
    appId: string;
    action: string;
    onVerificationSuccess: (result: VerificationResponse) => void;
    onVerificationError: (error: string) => void;
    disabled?: boolean;
}

export interface VerificationResponse {
    txHash: string;
    compositeKey: string;
    blockNumber: number;
    gasUsed: string;
}

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:3001";
const API_KEY = import.meta.env.VITE_API_KEY || "";

export function WorldIDButton({
    idTramiteHash,
    appId,
    action,
    onVerificationSuccess,
    onVerificationError,
    disabled = false,
}: WorldIDButtonProps) {
    const [widgetOpen, setWidgetOpen] = useState(false);

    /**
     * Submits the proof to our backend Relayer.
     * The backend does staticCall simulation + real tx submission.
     * The contract verifies the ZK proof ON-CHAIN.
     */
    const handleVerify = async (result: IDKitResult) => {
        try {
            // Extract response from v3 format (orbLegacy)
            if (result.protocol_version === "3.0" && result.responses.length > 0) {
                const response = result.responses[0];

                const apiResponse = await fetch(`${API_URL}/api/v1/verify`, {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                        "x-api-key": API_KEY,
                    },
                    body: JSON.stringify({
                        proof: response.proof,
                        nullifier_hash: response.nullifier,
                        merkle_root: response.merkle_root,
                        idTramiteHash,
                    }),
                });

                const data = await apiResponse.json();

                if (!apiResponse.ok) {
                    onVerificationError(data.message || "Verification failed");
                    return;
                }

                onVerificationSuccess(data.data);
            } else {
                onVerificationError("Unexpected proof protocol version");
            }
        } catch (error: unknown) {
            const message = error instanceof Error ? error.message : "Error connecting to verification server";
            onVerificationError(message);
        }
    };

    const handleError = (errorCode: IDKitErrorCodes) => {
        const errorMessages: Record<string, string> = {
            user_rejected: "Verificación cancelada por el usuario.",
            verification_rejected: "La verificación fue rechazada.",
            credential_unavailable:
                "Credencial no disponible. ¿Tiene World App instalada?",
            connection_failed: "Error de conexión. Verifique su internet.",
            generic_error: "Error inesperado. Intente nuevamente.",
        };
        onVerificationError(errorMessages[errorCode] || `Error: ${errorCode}`);
    };

    return (
        <div className="worldid-container">
            <IDKitRequestWidget
                app_id={appId as `app_${string}`}
                action={action}
                preset={orbLegacy({ signal: idTramiteHash })}
                rp_context={{
                    rp_id: appId,
                    nonce: crypto.randomUUID(),
                    created_at: Math.floor(Date.now() / 1000),
                    expires_at: Math.floor(Date.now() / 1000) + 3600,
                    signature: "dev-mode-signature",
                }}
                allow_legacy_proofs={true}
                open={widgetOpen}
                onOpenChange={setWidgetOpen}
                onSuccess={handleVerify}
                onError={handleError}
                language="es"
            />

            <button
                className="worldid-button"
                onClick={() => setWidgetOpen(true)}
                disabled={disabled}
                aria-label="Verificar identidad con World ID"
            >
                <span className="worldid-icon">🌐</span>
                <span className="worldid-text">
                    {disabled
                        ? "Complete la autorización primero"
                        : "Verificar con World ID"}
                </span>
            </button>

            <p className="worldid-help">
                Se abrirá la aplicación <strong>World App</strong> en su teléfono para
                confirmar su identidad de forma segura.
            </p>
        </div>
    );
}
