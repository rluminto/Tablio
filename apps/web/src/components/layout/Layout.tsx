import { FolderOpenIcon as FolderOpen } from "@phosphor-icons/react/dist/csr/FolderOpen";
import { SquaresFourIcon as LayoutDashboard } from "@phosphor-icons/react/dist/csr/SquaresFour";
import { SignOutIcon as LogOut } from "@phosphor-icons/react/dist/csr/SignOut";
import { PlusIcon as Plus } from "@phosphor-icons/react/dist/csr/Plus";
import { ReceiptIcon as Receipt } from "@phosphor-icons/react/dist/csr/Receipt";
import { MagnifyingGlassIcon as Search } from "@phosphor-icons/react/dist/csr/MagnifyingGlass";
import { UsersIcon as Users } from "@phosphor-icons/react/dist/csr/Users";
import { ReactNode } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { openCommandPalette, requestNewBill } from "../app/CommandPalette";
import { useAuth } from "../../lib/auth-context";
import { cn } from "../../lib/cn";

interface LayoutProps {
  children: ReactNode;
  title?: string;
  subtitle?: string;
  minimal?: boolean;
}

const appNavItems = [
  { to: "/dashboard", icon: LayoutDashboard, label: "Dashboard" },
  { to: "/friends", icon: Users, label: "Friends" },
  { to: "/groups", icon: FolderOpen, label: "Groups" },
];

const publicNavItems = [
  { to: "/auth", icon: Users, label: "Sign in" },
];

export default function Layout({ children, title, subtitle, minimal = false }: LayoutProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const { isAuthenticated, logout, user } = useAuth();
  const showAppShell = isAuthenticated && !minimal;
  const navItems = showAppShell ? appNavItems : publicNavItems;
  const hasPageActions = location.pathname === "/dashboard" || location.pathname === "/groups";
  const showTopbarNewBill = isAuthenticated && !hasPageActions;

  const handleLogout = () => {
    logout();
    navigate("/auth");
  };

  const handleNewBill = () => {
    if (!isAuthenticated) {
      navigate("/auth");
      return;
    }

    if (location.pathname === "/dashboard") {
      requestNewBill();
      return;
    }

    navigate("/dashboard", { state: { openCreateBill: true } });
  };

  return (
    <div className={cn("app-frame", showAppShell ? "app-frame-authenticated" : "app-frame-public")}>
      <a href="#main-content" className="skip-to-content">
        Skip to content
      </a>

      {showAppShell && (
        <aside className="app-sidebar" aria-label="Primary">
          <Link to="/dashboard" className="app-brand" aria-label="Tablio dashboard">
            <span className="app-brand-mark">
              <Receipt size={18} aria-hidden="true" />
            </span>
            <span>Tablio</span>
          </Link>

          <button type="button" className="command-trigger" onClick={openCommandPalette}>
            <Search size={16} aria-hidden="true" />
            <span>Jump to</span>
            <kbd>Ctrl K</kbd>
          </button>

          <nav className="app-nav" aria-label="Main navigation">
            {navItems.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === "/"}
                className={({ isActive }) => cn("app-nav-link", isActive && "active")}
              >
                {({ isActive }) => <><item.icon size={20} weight={isActive ? "fill" : "regular"} aria-hidden="true" /><span>{item.label}</span></>}
              </NavLink>
            ))}
          </nav>

          <div className="app-sidebar-footer">
            <div className="session-card">
              <div className="session-avatar" aria-hidden="true">
                {getInitial(user?.name ?? user?.email)}
              </div>
              <div>
                <strong>{user?.name || "Signed in"}</strong>
                <span>{user?.isDemo ? "Temporary workspace" : user?.email}</span>
              </div>
            </div>
            <button type="button" className="app-nav-link app-nav-link-danger" onClick={handleLogout}>
              <LogOut size={18} aria-hidden="true" />
              <span>Log out</span>
            </button>
          </div>
        </aside>
      )}

      <div className="app-stage">
        <header className={cn("app-topbar", showAppShell && hasPageActions && "app-topbar-with-page-actions")}>
          <Link to={isAuthenticated ? "/dashboard" : "/"} className="app-brand app-brand-compact">
            <span className="app-brand-mark">
              <Receipt size={18} aria-hidden="true" />
            </span>
            <span>Tablio</span>
          </Link>

          {!showAppShell && (
            <nav className="public-nav" aria-label="Main navigation">
              {navItems.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === "/"}
                  className={({ isActive }) => cn("public-nav-link", isActive && "active")}
                >
                  <span>{item.label}</span>
                </NavLink>
              ))}
            </nav>
          )}

          {showAppShell && (
            <button type="button" className="topbar-command" aria-label="Open command menu" onClick={openCommandPalette}>
              <Search size={16} aria-hidden="true" />
              <span>Search</span>
              <kbd>Ctrl K</kbd>
            </button>
          )}

          <div className="topbar-actions">
            {showAppShell && <details className="mobile-account">
              <summary className="session-avatar" aria-label="Account menu">{getInitial(user?.name ?? user?.email)}</summary>
              <div><button type="button" className="ghost" onClick={handleLogout}><LogOut size={16} aria-hidden="true" /> Log out</button></div>
            </details>}
            {showTopbarNewBill && (
              <button type="button" className="topbar-primary" aria-label="New bill" onClick={handleNewBill}>
                <Plus size={16} aria-hidden="true" />
                <span>New bill</span>
              </button>
            )}
          </div>
        </header>

        <main id="main-content" className={cn("app-main", minimal && "app-main-minimal")} tabIndex={-1}>
          {(title || subtitle) && (
            <div className="page-header">
              {title && <h1 className="page-title">{title}</h1>}
              {subtitle && <p className="page-subtitle">{subtitle}</p>}
            </div>
          )}
          {children}
        </main>

        {!showAppShell && (
          <footer className="public-footer">
            <p>&copy; {new Date().getFullYear()} Tablio</p>
          </footer>
        )}
      </div>

      {showAppShell && (
        <nav className="mobile-bottom-nav" aria-label="Mobile navigation">
          {appNavItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === "/"}
              className={({ isActive }) => cn("mobile-bottom-link", isActive && "active")}
            >
              {({ isActive }) => <><item.icon size={20} weight={isActive ? "fill" : "regular"} aria-hidden="true" /><span>{item.label}</span></>}
            </NavLink>
          ))}
          <button type="button" className="mobile-bottom-link" onClick={handleNewBill}>
            <Plus size={18} aria-hidden="true" />
            <span>New</span>
          </button>
        </nav>
      )}
    </div>
  );
}

function getInitial(value?: string | null) {
  return (value?.trim().charAt(0) || "T").toUpperCase();
}
