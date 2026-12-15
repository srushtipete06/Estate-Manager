import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import type { TFunction } from "i18next";
import type { AdminDashboardData, DashboardActivity } from "./dashboard";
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
  const maxProfit = Math.max(1, ...topProjects.map((p) => Math.abs(p.profit)));

  return (
    <div className="dashboard-content">
      {/* STATS */}
      <div className="stats-grid">
        <StatCard title={t("dashboard.projects")} value={String(data.stats?.projects ?? 0)} />
        <StatCard title={t("dashboard.unitsSold")} value={String(data.stats?.unitsSold ?? 0)} />
        <StatCard title={t("dashboard.revenue")} value={inr(data.sales?.total ?? 0)} />
        <StatCard title={t("dashboard.expenses")} value={inr(data.expenses?.total ?? 0)} />
        <StatCard title={t("dashboard.profit")} value={inr(data.profit ?? 0)} />
      </div>

      <div className="dashboard-bottom">
        {/* Recent Activities */}
        <div className="activity-card">
          <h2 className="section-title">{t("dashboard.recentActivities")}</h2>
          {activities.length === 0 ? (
            <p className="muted">{t("dashboard.noActivity")}</p>
          ) : (
            <ul className="activity-list scrollable">
              {activities.map((activity) => (
                <li key={activity.id} className="activity-item">
                  <span className={`activity-dot ${activity.type}`} />
                  <div>
                    <p className="activity-text">{activityText(activity, t)}</p>
                    <span className="activity-time">
                      {timeAgo(activity.at, i18n.language || "en")}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Profit Chart */}
        <div className="chart-card">
          <h2 className="section-title">{t("dashboard.topProfitable")}</h2>
          {topProjects.length === 0 ? (
            <p className="muted">{t("dashboard.noProjects")}</p>
          ) : (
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
          )}
        </div>
      </div>
    </div>
  );
}

function StatCard({ title, value }: { title: string; value: string }) {
  return (
    <div className="stat-card">
      <p className="stat-title">{title}</p>
      <h2 className="stat-value">{value}</h2>
    </div>
  );
}
