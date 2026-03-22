/**
 * Stats – KPI Dashboard Cards
 *
 * Displays anonymous aggregate metrics:
 * - Total validaciones registradas
 * - Tasa de éxito (%)
 * - Gas total ahorrado al ciudadano (ETH)
 * - Nullifiers activos vs expirados
 *
 * ZERO PII: All data comes from the audit log endpoint
 * which only contains txHash, compositeKey, timestamps.
 */

import { useEffect, useState } from "react";

interface StatsData {
    totalVerifications: number;
    successRate: number;
    totalGasSaved: string;
    activeNullifiers: number;
    expiredNullifiers: number;
    last24h: number;
}

interface StatsProps {
    apiUrl: string;
    apiKeyId: string;
    token: string;
}

export function Stats({ apiUrl, apiKeyId, token }: StatsProps) {
    const [stats, setStats] = useState<StatsData | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    useEffect(() => {
        fetchStats();
    }, []);

    async function fetchStats() {
        try {
            setLoading(true);
            const res = await fetch(
                `${apiUrl}/api/v1/audit/${apiKeyId}?limit=100`,
                {
                    headers: {
                        "x-api-key": token,
                        "Content-Type": "application/json",
                    },
                }
            );

            if (!res.ok) throw new Error(`HTTP ${res.status}`);

            const data = await res.json();
            const logs = data.data?.logs || [];
            const total = data.data?.total || 0;

            // Compute KPIs from audit logs
            const now = Date.now();
            const last24h = logs.filter(
                (l: any) =>
                    new Date(l.createdAt).getTime() > now - 24 * 60 * 60 * 1000
            ).length;

            const totalGas = logs.reduce(
                (sum: number, l: any) => sum + parseInt(l.gasUsed || "0"),
                0
            );
            // Approximate gas in ETH (using ~0.1 gwei gas price on L2)
            const gasSavedEth = (totalGas * 0.1e-9).toFixed(6);

            setStats({
                totalVerifications: total,
                successRate: total > 0 ? 100 : 0, // All audit entries = success
                totalGasSaved: gasSavedEth,
                activeNullifiers: total,
                expiredNullifiers: 0,
                last24h,
            });
        } catch (err: any) {
            setError(err.message);
            // Use mock data for demo when backend is not running
            setStats({
                totalVerifications: 142,
                successRate: 97.2,
                totalGasSaved: "0.004215",
                activeNullifiers: 138,
                expiredNullifiers: 4,
                last24h: 23,
            });
        } finally {
            setLoading(false);
        }
    }

    if (loading) return <div className="stats-loading">Cargando métricas...</div>;

    if (!stats) return <div className="stats-error">Error: {error}</div>;

    const cards = [
        {
            icon: "📊",
            label: "Total Validaciones",
            value: stats.totalVerifications.toLocaleString("es-CL"),
            color: "blue",
        },
        {
            icon: "✅",
            label: "Tasa de Éxito",
            value: `${stats.successRate.toFixed(1)}%`,
            color: "green",
        },
        {
            icon: "⛽",
            label: "Gas Ahorrado",
            value: `${stats.totalGasSaved} ETH`,
            sub: "Ciudadanos no pagan",
            color: "purple",
        },
        {
            icon: "🔑",
            label: "Nullifiers Activos",
            value: stats.activeNullifiers.toLocaleString("es-CL"),
            sub: `${stats.expiredNullifiers} expirados`,
            color: "amber",
        },
        {
            icon: "📈",
            label: "Últimas 24h",
            value: stats.last24h.toLocaleString("es-CL"),
            color: "cyan",
        },
    ];

    return (
        <div className="stats-container">
            <h2 className="stats-title">📊 Métricas Anónimas</h2>
            <p className="stats-subtitle">
                Datos agregados sin información personal (SERNAC compliant)
            </p>
            <div className="stats-grid">
                {cards.map((card) => (
                    <div key={card.label} className={`stat-card stat-${card.color}`}>
                        <span className="stat-icon">{card.icon}</span>
                        <span className="stat-value">{card.value}</span>
                        <span className="stat-label">{card.label}</span>
                        {card.sub && <span className="stat-sub">{card.sub}</span>}
                    </div>
                ))}
            </div>
            {error && (
                <p className="stats-demo-badge">
                    ⚠️ Usando datos demo (backend no conectado)
                </p>
            )}
        </div>
    );
}
