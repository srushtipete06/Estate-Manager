import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import type { TFunction } from "i18next";
import type { AdminDashboardData, DashboardActivity, TopProject } from "./dashboard";
import { getStoredUser } from "../auth/roles";
import Icon from "../components/Icon";
import IsoBuilding from "./IsoBuilding";
import { getAdminDashboard } from "../api/dashboard";
import { useDataChanged } from "../utils/dataEvents";
import "./dashboard.css";

const inr = (value: number) =>
  `₹${Math.round(value || 0).toLocaleString("en-IN")}`;

/** "2 hours ago", "yesterday", "3 दिवसांपूर्वी"… in the current language. */
function timeAgo(iso: string, lang: string) {
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return "";
  const seconds = Math.round((then - Date.now()) / 1000);
  const rtf = new Intl.RelativeTimeFormat(lang.startsWith("mr") ? "mr" : "en", {
    numeric: "auto",
  });
  const steps: [Intl.RelativeTimeFormatUnit, number][] = [
    ["year", 31536000],
    ["month", 2592000],
    ["week", 604800],
    ["day", 86400],
    ["hour", 3600],
    ["minute", 60],
  ];
  for (const [unit, size] of steps) {
    if (Math.abs(seconds) >= size) return rtf.format(Math.round(seconds / size), unit);
  }
  return rtf.format(0, "minute");
}

function activityText(a: DashboardActivity, t: TFunction) {
  const amount = inr(a.amount ?? 0);
  switch (a.type) {
    case "project":
      return t("dashboard.activity.project", { name: a.name });
    case "booking":
      return t("dashboard.activity.booking", {
        name: a.name,
        unit: a.unit,
        project: a.project,
      });
    case "payment":
      return t("dashboard.activity.payment", {
        amount,
        name: a.name,
        project: a.project,
      });
    case "expense":
      return a.name
        ? t("dashboard.activity.expense", { amount, name: a.name, project: a.project })
        : t("dashboard.activity.expenseNoNote", { amount, project: a.project });
    case "user":
      return t("dashboard.activity.user", {
        name: a.name,
        role: t(`roles.${a.role}`, { defaultValue: a.role }),
      });
    default:
      return a.name;
  }
}

export default function DashboardOverview() {
  const { t, i18n } = useTranslation();
  const [data, setData] = useState<AdminDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const load = useCallback(async () => {
    try {
      const res: AdminDashboardData = await getAdminDashboard();
      setData(res);
      setError(false);
    } catch (err) {
      console.error(err);
      setError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // Reload after a project, user, booking… is created anywhere in the app.
  useDataChanged(load);

  if (loading) {
    return <div className="dashboard-loading">{t("dashboard.loading")}</div>;
  }

  if (error || !data) {
    return <div className="dashboard-error">{t("dashboard.failed")}</div>;
  }

  const activities = data.activities ?? [];
  const topProjects = data.topProjects ?? [];
  const revenue = data.sales?.total ?? 0;
  const received = data.sales?.received ?? 0;
  const expenses = data.expenses?.total ?? 0;
  const profit = data.profit ?? 0;
  const user = getStoredUser();
  const lang = i18n.language || "en";
  const monthLabel = new Date().toLocaleDateString(lang.startsWith("mr") ? "mr-IN" : "en-IN", {
    month: "short",
    year: "numeric",
  });

  // Focus project for the preview: the one with the most money moving through it.
  const focus = [...topProjects].sort(
    (a, b) => b.expenses + b.received - (a.expenses + a.received),
  )[0];
  const maxProfit = Math.max(1, ...topProjects.map((p) => Math.abs(p.profit)));

  return (
    <div className="cmd">
      <div className="cmd-head">
        <h1>
          {t("nav.welcome")}
          {user?.name ? `, ${user.name}` : ""}
        </h1>
        <p className="cmd-sub">
          {t("dashboard.commandSub", { defaultValue: "Command Center Overview" })} · {monthLabel}
        </p>
      </div>

      {/* STATS */}
      <div className="cmd-stats">
        <RingStat
          title={t("dashboard.projects")}
          value={String(data.stats?.projects ?? 0)}
          note={t("dashboard.activeDevelopments", { defaultValue: "Active developments" })}
          ratio={null}
          centre={String(data.stats?.projects ?? 0)}
        />
        <RingStat
          title={t("dashboard.unitsSold")}
          value={String(data.stats?.unitsSold ?? 0)}
          ratio={null}
          centre={String(data.stats?.unitsSold ?? 0)}
        />
        <RingStat
          title={t("dashboard.revenue")}
          value={inr(revenue)}
          note={
            revenue > 0
              ? `${Math.round((received / revenue) * 100)}% ${t("common.collected", { defaultValue: "collected" })}`
              : undefined
          }
          ratio={revenue > 0 ? received / revenue : null}
        />
        <RingStat
          title={t("dashboard.expenses")}
          value={inr(expenses)}
          note={focus ? focus.name : undefined}
          ratio={revenue > 0 ? expenses / revenue : null}
          highlight={expenses > 0}
        />
        <RingStat
          title={t("dashboard.profit")}
          value={inr(profit)}
          tone={profit < 0 ? "bad" : profit > 0 ? "good" : undefined}
          note={
            profit < 0
              ? `⚠ ${t("dashboard.deficit", { defaultValue: "Deficit" })}`
              : undefined
          }
          ratio={revenue > 0 ? Math.min(1, Math.abs(profit) / revenue) : null}
        />
      </div>

      <div className="cmd-grid">
        {/* Activity timeline */}
        <section className="panel">
          <header className="panel-head">
            <Icon name="pulse" size={16} />
            <h2>{t("dashboard.recentActivities")}</h2>
          </header>
          {activities.length === 0 ? (
            <p className="muted panel-empty">{t("dashboard.noActivity")}</p>
          ) : (
            <ol className="timeline">
              {activities.map((a) => (
                <li key={a.id} className={`tl-item ${a.type}`}>
                  <span className="tl-dot" />
                  <div className="tl-card">
                    <div className="tl-row">
                      <p className="tl-text">{activityText(a, t)}</p>
                      <span className={`chip ${chipTone(a.type)}`}>
                        {a.type === "user" && a.role
                          ? t(`roles.${a.role}`, { defaultValue: a.role })
                          : t(`dashboard.type.${a.type}`, { defaultValue: TYPE_LABEL[a.type] })}
                      </span>
                    </div>
                    <span className="tl-time">{timeAgo(a.at, lang)}</span>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </section>

        {/* Architectural preview */}
        <section className="panel preview">
          <header className="panel-head">
            <Icon name="home" size={16} />
            <h2>
              {focus
                ? `${t("common.project", { defaultValue: "Project" })}: ${focus.name}`
                : t("dashboard.noProjects")}
              <span className="panel-head-faint"> — {t("dashboard.preview", { defaultValue: "Architectural Preview" })}</span>
            </h2>
          </header>
          <div className="preview-art">
            <IsoBuilding />
          </div>
          {focus && <CostBreakdown p={focus} />}
        </section>
      </div>

      {topProjects.length > 1 && (
        <section className="panel">
          <header className="panel-head">
            <Icon name="chart" size={16} />
            <h2>{t("dashboard.topProfitable")}</h2>
          </header>
          <div className="bar-chart">
            {topProjects.map((item) => (
              <div key={item.id} className="bar-row">
                <span className="bar-label">{item.name}</span>
                <div className="bar">
                  <div
                    className={`bar-fill ${item.profit < 0 ? "negative" : ""}`}
                    style={{ width: `${(Math.abs(item.profit) / maxProfit) * 100}%` }}
                  />
                </div>
                <span className="bar-value">{inr(item.profit)}</span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

const TYPE_LABEL: Record<string, string> = {
  project: "Project",
  booking: "Booking",
  payment: "Payment",
  expense: "Expense",
  user: "Team",
};

function chipTone(type: string) {
  if (type === "expense") return "coral";
  if (type === "payment" || type === "booking") return "sage";
  if (type === "user") return "slate";
  return "amber";
}

function CostBreakdown({ p }: { p: TopProject }) {
  const { t } = useTranslation();
  const total = Math.max(1, p.expenses + p.received);
  const expPct = (p.expenses / total) * 100;
  const recPct = (p.received / total) * 100;
  return (
    <div className="cost">
      <p className="cost-title">{t("dashboard.costBreakdown", { defaultValue: "Cost Breakdown" })}</p>
      <div className="cost-bar">
        <span className="seg coral" style={{ width: `${expPct}%` }} />
        <span className="seg sage" style={{ width: `${recPct}%` }} />
      </div>
      <div className="cost-legend">
        <span><i className="coral" /> {t("dashboard.expenses")}: {inr(p.expenses)}</span>
        <span><i className="sage" /> {t("dashboard.received", { defaultValue: "Received" })}: {inr(p.received)}</span>
        <span><i className="faint" /> {t("dashboard.profit")}: {inr(p.profit)}</span>
      </div>
    </div>
  );
}

function RingStat({
  title,
  value,
  note,
  ratio,
  centre,
  highlight,
  tone,
}: {
  title: string;
  value: string;
  note?: string;
  ratio: number | null;
  centre?: string;
  highlight?: boolean;
  tone?: "good" | "bad";
}) {
  const r = 19;
  const c = 2 * Math.PI * r;
  const pct = ratio == null ? 0 : Math.max(0, Math.min(1, ratio));
  return (
    <div className={`ring-stat ${highlight ? "hl" : ""} ${tone ?? ""}`}>
      <div className="ring-text">
        <p className="ring-title">{title}</p>
        <p className="ring-value">{value}</p>
        {note && <p className="ring-note">{note}</p>}
      </div>
      <svg className="ring" viewBox="0 0 48 48" aria-hidden>
        <circle cx="24" cy="24" r={r} className="ring-track" />
        {ratio != null && (
          <circle
            cx="24"
            cy="24"
            r={r}
            className="ring-fill"
            strokeDasharray={`${c * pct} ${c}`}
            transform="rotate(-90 24 24)"
          />
        )}
        <text x="24" y="27" textAnchor="middle" className="ring-label">
          {ratio == null ? (centre && centre !== "0" ? centre : "–") : `${Math.round(pct * 100)}%`}
        </text>
      </svg>
    </div>
  );
}
