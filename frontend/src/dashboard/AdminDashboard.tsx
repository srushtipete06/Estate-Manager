import { useState, useEffect, useRef } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import "./dashboard.css";
import InviteUserModal from "../components/InviteUserModal";
import CreateProjectModal from "../components/CreateProjectModal";
import LanguageSwitcher from "../components/LanguageSwitcher";
import ThemeSwitcher from "../components/ThemeSwitcher";
import Icon from "../components/Icon";
import { notifyDataChanged } from "../utils/dataEvents";
import {
  canAccess,
  getCurrentRole,
  getStoredUser,
  NAV_ITEMS,
  type NavKey,
} from "../auth/roles";

/** Top-bar groups. Each module from NAV_ITEMS lives in exactly one group. */
const NAV_GROUPS: {
  key: string;
  label: string;
  icon: string;
  items: NavKey[];
}[] = [
  { key: "command", label: "Command", icon: "pulse", items: ["dashboard"] },
  {
    key: "developments",
    label: "Developments",
    icon: "home",
    items: ["projects", "bookings", "inventory", "vendors", "land"],
  },
  {
    key: "pipeline",
    label: "Pipeline",
    icon: "funnel",
    items: ["leads", "customers", "brokers", "marketing", "reminders"],
  },
  {
    key: "ledger",
    label: "Ledger",
    icon: "ledger",
    items: ["finance", "collections"],
  },
  {
    key: "insights",
    label: "Reports",
    icon: "chart",
    items: ["reports", "advancedReports", "team", "settings"],
  },
];

const navByKey = Object.fromEntries(NAV_ITEMS.map((n) => [n.key, n]));

function isUnder(pathname: string, to: string, end?: boolean) {
  if (end) return pathname === to || pathname === to + "/";
  return pathname === to || pathname.startsWith(to + "/");
}

export default function AdminDashboard() {
  const { t } = useTranslation();
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [inviteOpen, setInviteOpen] = useState(false);
  const [createProjectOpen, setCreateProjectOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [openMenu, setOpenMenu] = useState<string | null>(null);
  const barRef = useRef<HTMLElement>(null);
  const role = getCurrentRole();
  const user = getStoredUser();

  useEffect(() => {
    setDrawerOpen(false);
    setOpenMenu(null);
  }, [location.pathname]);

  // Close any open menu on outside click / Escape.
  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (barRef.current && !barRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpenMenu(null);
        setDrawerOpen(false);
      }
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  useEffect(() => {
    document.body.classList.toggle("sidebar-open", drawerOpen);
    return () => document.body.classList.remove("sidebar-open");
  }, [drawerOpen]);

  const logout = () => {
    const theme = localStorage.getItem("estate-manager-theme");
    const lang = localStorage.getItem("estate-manager-lang");
    localStorage.clear();
    if (theme) localStorage.setItem("estate-manager-theme", theme);
    if (lang) localStorage.setItem("estate-manager-lang", lang);
    window.location.href = "/login";
  };

  const groups = NAV_GROUPS.map((g) => ({
    ...g,
    items: g.items.filter((k) => navByKey[k] && canAccess(k, role)),
  })).filter((g) => g.items.length > 0);

  const groupLabel = (g: (typeof NAV_GROUPS)[number]) =>
    t(`navGroups.${g.key}`, { defaultValue: g.label });

  const canQuick =
    canAccess("createProject", role) || canAccess("inviteUser", role);
  const initial = (user?.name || "U").trim().charAt(0).toUpperCase();

  return (
    <div className={`app-shell ${drawerOpen ? "nav-open" : ""}`}>
      <header className="topbar" ref={barRef}>
        <button
          type="button"
          className="topbar-burger"
          aria-label={t("common.openMenu")}
          aria-expanded={drawerOpen}
          onClick={() => setDrawerOpen(true)}
        >
          <Icon name="menu" size={20} />
        </button>

        <NavLink to="/dashboard" end className="brand">
          <span className="brand-mark">
            <Icon name="building" size={20} />
          </span>
          <span className="brand-name">{t("nav.brand")}</span>
          <span className="brand-ver">v2.4</span>
        </NavLink>

        <nav className="topnav" aria-label="Main">
          {groups.map((g) => {
            const active = g.items.some((k) =>
              isUnder(location.pathname, navByKey[k].to, navByKey[k].end),
            );
            if (g.items.length === 1) {
              const item = navByKey[g.items[0]];
              return (
                <NavLink
                  key={g.key}
                  to={item.to}
                  end={item.end}
                  className={`topnav-tab ${active ? "active" : ""}`}
                >
                  <Icon name={g.icon} size={15} />
                  {groupLabel(g)}
                </NavLink>
              );
            }
            const open = openMenu === g.key;
            return (
              <div key={g.key} className={`topnav-group ${open ? "open" : ""}`}>
                <button
                  type="button"
                  className={`topnav-tab ${active ? "active" : ""}`}
                  aria-expanded={open}
                  aria-haspopup="menu"
                  onClick={() => setOpenMenu(open ? null : g.key)}
                >
                  <Icon name={g.icon} size={15} />
                  {groupLabel(g)}
                  <Icon name="chevron" size={13} className="chev" />
                </button>
                {open && (
                  <div className="topnav-menu" role="menu">
                    {g.items.map((k) => {
                      const item = navByKey[k];
                      return (
                        <NavLink
                          key={k}
                          to={item.to}
                          end={item.end}
                          role="menuitem"
                          className={({ isActive }) => (isActive ? "active" : "")}
                        >
                          {t(`nav.${k}`)}
                        </NavLink>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </nav>

        <div className="topbar-right">
          {canQuick && (
            <div className={`topnav-group ${openMenu === "quick" ? "open" : ""}`}>
              <button
                type="button"
                className="quick-btn"
                aria-haspopup="menu"
                aria-expanded={openMenu === "quick"}
                onClick={() =>
                  setOpenMenu(openMenu === "quick" ? null : "quick")
                }
              >
                <Icon name="plus" size={15} />
                <span className="quick-label">
                  {t("nav.quickEntry", { defaultValue: "Quick Entry" })}
                </span>
              </button>
              {openMenu === "quick" && (
                <div className="topnav-menu right" role="menu">
                  {canAccess("createProject", role) && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setOpenMenu(null);
                        setCreateProjectOpen(true);
                      }}
                    >
                      {t("nav.createProject")}
                    </button>
                  )}
                  {canAccess("inviteUser", role) && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setOpenMenu(null);
                        setInviteOpen(true);
                      }}
                    >
                      {t("nav.inviteUser")}
                    </button>
                  )}
                  {canAccess("leads", role) && (
                    <NavLink to="/dashboard/leads" role="menuitem">
                      {t("nav.leads")}
                    </NavLink>
                  )}
                </div>
              )}
            </div>
          )}

          <div className={`topnav-group ${openMenu === "user" ? "open" : ""}`}>
            <button
              type="button"
              className="user-chip"
              aria-haspopup="menu"
              aria-expanded={openMenu === "user"}
              onClick={() => setOpenMenu(openMenu === "user" ? null : "user")}
            >
              <span className="avatar">{initial}</span>
              <span className="user-meta">
                <span className="user-name">{user?.name || "—"}</span>
                {role && <span className="user-role">{t(`roles.${role}`)}</span>}
              </span>
              <Icon name="chevron" size={13} className="chev" />
            </button>
            {openMenu === "user" && (
              <div className="topnav-menu right user-menu" role="menu">
                <div className="menu-row">
                  <ThemeSwitcher compact />
                  <LanguageSwitcher compact />
                </div>
                <button type="button" role="menuitem" onClick={logout}>
                  <Icon name="logout" size={15} /> {t("nav.logout")}
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Mobile drawer */}
      <div
        className="drawer-backdrop"
        aria-hidden={!drawerOpen}
        onClick={() => setDrawerOpen(false)}
      />
      <aside className={`drawer ${drawerOpen ? "open" : ""}`} aria-hidden={!drawerOpen}>
        <div className="drawer-top">
          <span className="brand-name">{t("nav.brand")}</span>
          <button
            type="button"
            className="drawer-close"
            aria-label={t("common.closeMenu")}
            onClick={() => setDrawerOpen(false)}
          >
            <Icon name="close" size={18} />
          </button>
        </div>
        <nav className="drawer-nav">
          {groups.map((g) => (
            <div key={g.key} className="drawer-group">
              <p className="drawer-label">{groupLabel(g)}</p>
              {g.items.map((k) => {
                const item = navByKey[k];
                return (
                  <NavLink
                    key={k}
                    to={item.to}
                    end={item.end}
                    className={({ isActive }) => (isActive ? "active" : "")}
                  >
                    {t(`nav.${k}`)}
                  </NavLink>
                );
              })}
            </div>
          ))}
        </nav>
        <div className="drawer-footer">
          <ThemeSwitcher />
          <LanguageSwitcher />
          <button className="logout-btn" onClick={logout}>
            {t("nav.logout")}
          </button>
        </div>
      </aside>

      <main className="app-main">
        <Outlet />
      </main>

      <InviteUserModal
        open={inviteOpen}
        onClose={() => setInviteOpen(false)}
        onInvited={() => {
          notifyDataChanged();
          navigate("/dashboard/team");
        }}
      />

      <CreateProjectModal
        open={createProjectOpen}
        onClose={() => setCreateProjectOpen(false)}
        onSuccess={() => {
          queryClient.invalidateQueries();
          notifyDataChanged();
        }}
      />
    </div>
  );
}
