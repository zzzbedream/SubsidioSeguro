/**
 * Dashboard Municipal – Login Mock
 *
 * Simple auth with JWT simulation in localStorage.
 * This is for government OFFICIALS (B2B), NOT citizens.
 * No connection to ClaveÚnica or citizen identity systems.
 */

import { useState } from "react";

interface LoginProps {
    onLogin: (token: string) => void;
}

// Mock credentials for demo (in production: real JWT from backend)
const MOCK_USERS: Record<string, string> = {
    "admin@municipalidad.cl": "subsidio2024",
    "auditor@consultora.cl": "audit2024",
};

export function Login({ onLogin }: LoginProps) {
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [error, setError] = useState("");
    const [loading, setLoading] = useState(false);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError("");
        setLoading(true);

        // Simulate network delay
        await new Promise((r) => setTimeout(r, 600));

        if (MOCK_USERS[email] === password) {
            // Generate mock JWT
            const payload = {
                sub: email,
                role: "auditor",
                iat: Date.now(),
                exp: Date.now() + 8 * 60 * 60 * 1000, // 8 hours
            };
            const token = btoa(JSON.stringify(payload));
            localStorage.setItem("dashboard_token", token);
            onLogin(token);
        } else {
            setError("Credenciales inválidas");
        }
        setLoading(false);
    };

    return (
        <div className="login-container">
            <div className="login-card">
                <div className="login-header">
                    <h1>🛡️ SubsidioSeguro</h1>
                    <p>Panel de Auditoría Municipal</p>
                </div>

                <form onSubmit={handleSubmit} className="login-form">
                    <div className="form-group">
                        <label htmlFor="email">Correo institucional</label>
                        <input
                            id="email"
                            type="email"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            placeholder="admin@municipalidad.cl"
                            required
                            autoComplete="email"
                        />
                    </div>

                    <div className="form-group">
                        <label htmlFor="password">Contraseña</label>
                        <input
                            id="password"
                            type="password"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            placeholder="••••••••"
                            required
                        />
                    </div>

                    {error && <div className="login-error">{error}</div>}

                    <button type="submit" className="login-btn" disabled={loading}>
                        {loading ? "Verificando..." : "Ingresar"}
                    </button>
                </form>

                <p className="login-footer">
                    Solo para funcionarios autorizados. Este panel no almacena datos
                    personales de ciudadanos.
                </p>
            </div>
        </div>
    );
}
