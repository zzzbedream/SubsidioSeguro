/**
 * VerificationsTable – Audit Log Viewer
 *
 * Consumes GET /api/v1/audit/:apiKeyId
 * Shows: Fecha, ID Trámite, TxHash (link), Nullifier (truncated).
 * ZERO personal data. All values are anonymous hashes.
 */

import { useEffect, useState } from "react";

interface AuditEntry {
    txHash: string;
    compositeKey: string;
    idTramiteHash: string;
    blockNumber: number;
    gasUsed: string;
    createdAt: string;
}

interface VerificationsTableProps {
    apiUrl: string;
    apiKeyId: string;
    token: string;
}

const EXPLORER = "https://sepolia.worldscan.org/tx/";

// Demo data when backend is not connected
const MOCK_DATA: AuditEntry[] = [
    {
        txHash: "0x1a2b3c4d5e6f7890abcdef1234567890abcdef1234567890abcdef1234567890",
        compositeKey: "0xaabb11223344556677889900aabbccddeeff00112233445566778899aabbccdd",
        idTramiteHash: "0x5566778899001122334455667788990011223344556677889900112233445566",
        blockNumber: 12847291,
        gasUsed: "127450",
        createdAt: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(),
    },
    {
        txHash: "0x2b3c4d5e6f7890abcdef1234567890abcdef1234567890abcdef1234567890ab",
        compositeKey: "0xbbcc22334455667788990011aabbccddeeff001122334455667788990011aabb",
        idTramiteHash: "0x6677889900112233445566778899001122334455667788990011223344556677",
        blockNumber: 12847285,
        gasUsed: "125320",
        createdAt: new Date(Date.now() - 5 * 60 * 60 * 1000).toISOString(),
    },
    {
        txHash: "0x3c4d5e6f7890abcdef1234567890abcdef1234567890abcdef1234567890abcd",
        compositeKey: "0xccdd33445566778899001122aabbccddeeff00112233445566778899002233cc",
        idTramiteHash: "0x7788990011223344556677889900112233445566778899001122334455667788",
        blockNumber: 12847272,
        gasUsed: "130100",
        createdAt: new Date(Date.now() - 12 * 60 * 60 * 1000).toISOString(),
    },
];

export function VerificationsTable({
    apiUrl,
    apiKeyId,
    token,
}: VerificationsTableProps) {
    const [logs, setLogs] = useState<AuditEntry[]>([]);
    const [loading, setLoading] = useState(true);
    const [page, setPage] = useState(1);
    const [total, setTotal] = useState(0);
    const [isDemo, setIsDemo] = useState(false);
    const limit = 20;

    useEffect(() => {
        fetchLogs();
    }, [page]);

    async function fetchLogs() {
        try {
            setLoading(true);
            const res = await fetch(
                `${apiUrl}/api/v1/audit/${apiKeyId}?page=${page}&limit=${limit}`,
                {
                    headers: {
                        "x-api-key": token,
                        "Content-Type": "application/json",
                    },
                }
            );

            if (!res.ok) throw new Error(`HTTP ${res.status}`);

            const data = await res.json();
            setLogs(data.data?.logs || []);
            setTotal(data.data?.total || 0);
            setIsDemo(false);
        } catch {
            // Fallback to demo data
            setLogs(MOCK_DATA);
            setTotal(MOCK_DATA.length);
            setIsDemo(true);
        } finally {
            setLoading(false);
        }
    }

    function truncate(hash: string, start = 8, end = 6): string {
        if (hash.length <= start + end + 3) return hash;
        return `${hash.slice(0, start)}...${hash.slice(-end)}`;
    }

    function formatDate(iso: string): string {
        return new Date(iso).toLocaleString("es-CL", {
            day: "2-digit",
            month: "short",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit",
        });
    }

    const totalPages = Math.ceil(total / limit);

    return (
        <div className="table-container">
            <div className="table-header">
                <h2>📋 Registro de Verificaciones</h2>
                <span className="table-count">{total} registros</span>
            </div>

            {isDemo && (
                <p className="table-demo-badge">
                    ⚠️ Datos demo — conecte el backend para datos reales
                </p>
            )}

            {loading ? (
                <div className="table-loading">Cargando registros...</div>
            ) : (
                <>
                    <div className="table-scroll">
                        <table className="audit-table">
                            <thead>
                                <tr>
                                    <th>Fecha</th>
                                    <th>ID Trámite</th>
                                    <th>Tx Hash</th>
                                    <th>Nullifier</th>
                                    <th>Bloque</th>
                                    <th>Gas</th>
                                </tr>
                            </thead>
                            <tbody>
                                {logs.map((log) => (
                                    <tr key={log.txHash}>
                                        <td className="td-date">{formatDate(log.createdAt)}</td>
                                        <td className="td-mono">{truncate(log.idTramiteHash)}</td>
                                        <td>
                                            <a
                                                href={`${EXPLORER}${log.txHash}`}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="tx-link"
                                                title={log.txHash}
                                            >
                                                {truncate(log.txHash)}
                                            </a>
                                        </td>
                                        <td className="td-mono">
                                            {truncate(log.compositeKey, 6, 4)}
                                        </td>
                                        <td className="td-number">
                                            {log.blockNumber.toLocaleString("es-CL")}
                                        </td>
                                        <td className="td-number">
                                            {parseInt(log.gasUsed).toLocaleString("es-CL")}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>

                    {totalPages > 1 && (
                        <div className="table-pagination">
                            <button
                                onClick={() => setPage((p) => Math.max(1, p - 1))}
                                disabled={page <= 1}
                            >
                                ← Anterior
                            </button>
                            <span>
                                Página {page} de {totalPages}
                            </span>
                            <button
                                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                                disabled={page >= totalPages}
                            >
                                Siguiente →
                            </button>
                        </div>
                    )}
                </>
            )}

            <p className="table-footer">
                Todos los datos son anónimos. Los Nullifier Hashes son valores
                criptográficos opacos — no revelan la identidad del ciudadano.
            </p>
        </div>
    );
}
