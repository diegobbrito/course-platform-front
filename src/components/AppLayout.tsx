import type { ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";
import {
  BookOpen,
  ChevronRight,
  Clock3,
  Cloud,
  GraduationCap,
  LayoutDashboard,
  Moon,
  Sun,
  Send
} from "lucide-react";

interface AppLayoutProps {
  children: ReactNode;
  dark: boolean;
  onToggleTheme: () => void;
  apiOnline: boolean;
  driveConnected: boolean;
  telegramConnected: boolean;
  pageTitle: string;
}

export default function AppLayout({
  children,
  dark,
  onToggleTheme,
  apiOnline,
  driveConnected,
  telegramConnected,
  pageTitle
}: AppLayoutProps) {
  const location = useLocation();

  const isHome = location.pathname === "/";
  const isCourses = location.pathname.startsWith("/courses");
  return (
    <div className={dark ? "app dark" : "app light"}>
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-icon">
            <GraduationCap size={22} />
          </div>
          <span>
            minha<span className="brand-accent">escola</span>
          </span>
        </div>

        <div className="nav-label">MENU PRINCIPAL</div>

        <Link to="/" className={`nav-item ${isHome ? "active" : ""}`}>
          <LayoutDashboard size={18} />
          Visão geral
        </Link>

        <Link to="/" className={`nav-item ${isCourses ? "active" : ""}`}>
          <BookOpen size={18} />
          Meus cursos
        </Link>

        <a className="nav-item">
          <Clock3 size={18} />
          Histórico
        </a>

        <div className="sidebar-bottom">
          <div className="storage-card">
            <div className="storage-icon">
              <Cloud size={17} />
            </div>

            <div>
              <strong>Google Drive</strong>
              <small>
                {driveConnected ? "Conectado" : "Não conectado"}
              </small>
            </div>

            <span
              className="status-dot"
              style={{
                background: driveConnected ? "#42c78b" : "#e5a64a"
              }}
            />
          </div>

          <div className="storage-card">
            <div className="storage-icon">
              <Send size={17} />
            </div>

            <div>
              <strong>Telegram</strong>
              <small>
                {telegramConnected ? "Conectado" : "Não conectado"}
              </small>
            </div>

            <span
              className="status-dot"
              style={{
                background: telegramConnected ? "#42c78b" : "#e5a64a"
              }}
            />
          </div>

          <div className="profile">
            <div className="avatar">D</div>
            <div>
              <strong>Minha biblioteca</strong>
              <small>Ambiente local</small>
            </div>
          </div>
        </div>
      </aside>

      <main className="main">
        <header className="topbar">
          <div className="breadcrumb">
            Minha biblioteca
            <ChevronRight size={14} />
            <strong>{pageTitle}</strong>
          </div>

          <div className="top-actions">
            <span className={apiOnline ? "api-status online" : "api-status"}>
              <i />
              {apiOnline ? "Backend conectado" : "Modo demonstração"}
            </span>

            <button
              className="icon-btn"
              onClick={onToggleTheme}
              aria-label="Alternar tema"
            >
              {dark ? <Sun size={18} /> : <Moon size={18} />}
            </button>

            <div className="avatar small">D</div>
          </div>
        </header>

        {children}
      </main>
    </div>
  );
}
