/**
 * LegalSlider – Consent Component ("Fricción por Diseño")
 *
 * A slide-to-authorize control designed for elderly Chilean citizens.
 * Features:
 * - Large text + high contrast (WCAG AAA)
 * - 3 clear bullet points in simple Spanish
 * - Physical slider action (prevents accidental taps)
 * - Must be completed before World ID verification is enabled
 *
 * Legal basis: Ley 19.628 (Chile) – informed consent
 * for personal data processing.
 */

import { useState, useRef, useCallback } from "react";

interface LegalSliderProps {
    onConsentGranted: () => void;
}

export function LegalSlider({ onConsentGranted }: LegalSliderProps) {
    const [sliderValue, setSliderValue] = useState(0);
    const [isComplete, setIsComplete] = useState(false);
    const sliderRef = useRef<HTMLInputElement>(null);

    const THRESHOLD = 95; // Must slide past 95% to consent

    const handleSliderChange = useCallback(
        (e: React.ChangeEvent<HTMLInputElement>) => {
            const value = parseInt(e.target.value);
            setSliderValue(value);

            if (value >= THRESHOLD && !isComplete) {
                setIsComplete(true);
                onConsentGranted();
            }
        },
        [isComplete, onConsentGranted]
    );

    const handleSliderRelease = useCallback(() => {
        if (sliderValue < THRESHOLD) {
            setSliderValue(0);
            if (sliderRef.current) {
                sliderRef.current.value = "0";
            }
        }
    }, [sliderValue]);

    return (
        <div className="legal-slider-container">
            <h2 className="legal-title">🛡️ Su Privacidad Está Protegida</h2>

            <div className="legal-bullets">
                <div className="legal-bullet">
                    <span className="bullet-icon">✅</span>
                    <p>
                        <strong>No guardamos sus datos biométricos.</strong> La verificación
                        se hace con tecnología de "conocimiento cero" – nadie puede ver su
                        información personal.
                    </p>
                </div>

                <div className="legal-bullet">
                    <span className="bullet-icon">⏰</span>
                    <p>
                        <strong>Sus datos se borran automáticamente.</strong> El registro de
                        esta verificación caduca después del período establecido por ley.
                    </p>
                </div>

                <div className="legal-bullet">
                    <span className="bullet-icon">🔒</span>
                    <p>
                        <strong>Nadie puede rastrear su identidad.</strong> Solo se guarda
                        un código anónimo que confirma que usted ya solicitó este beneficio.
                    </p>
                </div>
            </div>

            <div className={`slider-track ${isComplete ? "slider-complete" : ""}`}>
                <input
                    ref={sliderRef}
                    type="range"
                    min="0"
                    max="100"
                    value={sliderValue}
                    onChange={handleSliderChange}
                    onMouseUp={handleSliderRelease}
                    onTouchEnd={handleSliderRelease}
                    className="slider-input"
                    disabled={isComplete}
                    aria-label="Deslice para autorizar la verificación"
                />
                <span className="slider-label">
                    {isComplete
                        ? "✅ Autorizado"
                        : "👉 Deslice para autorizar →"}
                </span>
            </div>

            <p className="legal-footer">
                Al autorizar, usted acepta los términos de verificación de identidad
                conforme a la <strong>Ley 19.628</strong> de Protección de Datos
                Personales de Chile.
            </p>
        </div>
    );
}
