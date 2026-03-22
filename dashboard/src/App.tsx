/**
 * Dashboard Municipal – App Shell
 *
 * Two-view SPA: Stats (KPIs) + Verifications (audit table).
 * Login with mock JWT. For government officials only.
 */

import { useState, useEffect } from "react";
import { Login } from "./components/Login";
import { Stats } from "./components/Stats";
import { VerificationsTable } from "./components/VerificationsTable";
import "./App.css";

type View = "stats" | "table";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:3001";
const API_KEY_ID = import.meta.env.VITE_API_KEY_ID || "key_municipalid";

export default function App() {
  const [token, setToken] = useState<string | null>(null);
  const [view, setView] = useState<View>("stats");

  useEffect(() => {
    const saved = localStorage.getItem("dashboard_token");
    if (saved) setToken(saved);
  }, []);

  const handleLogout = () => {
    localStorage.removeItem("dashboard_token");
    setToken(null);
  };

  if (!token) return <Login onLogin={setToken} />;

  return (
    <div className="dashboard">
      <header className="dash-header">
        <div className="dash-brand">
          <h1>🛡️ SubsidioSeguro</h1>
          <span className="dash-badge">Panel Municipal</span>
        </div>
        <nav className="dash-nav">
          <button
            className={`nav-btn ${view === "stats" ? "active" : ""}`}
            onClick={() => setView("stats")}
          >
            📊 Métricas
          </button>
          <button
            className={`nav-btn ${view === "table" ? "active" : ""}`}
            onClick={() => setView("table")}
          >
            📋 Registros
          </button>
          <button className="nav-btn logout" onClick={handleLogout}>
            Cerrar Sesión
          </button>
        </nav>
      </header>

      <main className="dash-main">
        {view === "stats" && (
          <Stats apiUrl={API_URL} apiKeyId={API_KEY_ID} token={token} />
        )}
        {view === "table" && (
          <VerificationsTable
            apiUrl={API_URL}
            apiKeyId={API_KEY_ID}
            token={token}
          />
        )}
      </main>

      <footer className="dash-footer">
        <p>
          SubsidioSeguro · Panel de Auditoría · Datos 100% anónimos · Ley 19.628
        </p>
      </footer>
    </div>
  );
}
