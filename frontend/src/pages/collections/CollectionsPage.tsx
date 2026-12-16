import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  downloadDemandLetter,
  getInstallments,
  getInstallmentsDashboard,
  refreshInstallmentStatuses,
  type InstallmentRow,
} from "../../api/installments";
import { getProjects } from "../../api/project";
import BookingPaymentModal from "../bookings/BookingPaymentModal";
import Icon from "../../components/Icon";
import "./collections.css";

function waLink(phone?: string | null, text?: string) {
  if (!phone) return null;
  const digits = phone.replace(/\D/g, "");
  const normalized =
    digits.length === 10 ? `91${digits}` : digits.replace(/^0+/, "");
  if (!normalized) return null;
  const q = text ? `?text=${encodeURIComponent(text)}` : "";
  return `https://wa.me/${normalized}${q}`;
}

export default function CollectionsPage() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [status, setStatus] = useState("OVERDUE");
  const [projectId, setProjectId] = useState("");
  const [overdueOnly, setOverdueOnly] = useState(false);
  const [collectBookingId, setCollectBookingId] = useState<string | null>(null);

  const statusFilters = [
    { value: "", label: t("collections.allOpenPaid") },
    { value: "OVERDUE", label: t("common.overdue") },
    { value: "DUE", label: t("collections.dueToday") },
    { value: "PARTIAL", label: t("common.partial") },
    { value: "UPCOMING", label: t("common.upcoming") },
    { value: "PAID", label: t("common.paid") },
  ];

  const { data: summary } = useQuery({
    queryKey: ["installments-dashboard"],
    queryFn: getInstallmentsDashboard,
  });

  const { data: projects = [] } = useQuery({
    queryKey: ["projects"],
    queryFn: getProjects,
  });

  const { data: rows = [], isLoading, isFetching } = useQuery({
    queryKey: ["installments", status, projectId, overdueOnly],
    queryFn: () =>
      getInstallments({
        status: overdueOnly ? undefined : status || undefined,
        projectId: projectId || undefined,
        overdueOnly,
      }),
  });

  const refreshMut = useMutation({
    mutationFn: refreshInstallmentStatuses,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["installments"] });
      qc.invalidateQueries({ queryKey: ["installments-dashboard"] });
    },
  });

  const fmt = (n: number) =>
    `₹ ${(n || 0).toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ["installments"] });
    qc.invalidateQueries({ queryKey: ["installments-dashboard"] });
    qc.invalidateQueries({ queryKey: ["booking-ledger"] });
  };

  return (
    <div className="collections-page">
      <div className="collector-hero">
        <div className="hero-tile overdue">
          <div className="hero-top">
            <span>{t("collections.overdueReceivables", { defaultValue: "Overdue receivables" })}</span>
            <Icon name="warn" size={15} />
          </div>
          <p>{fmt(summary?.overdue || 0)}</p>
          <small>
            {summary?.counts?.overdue || 0} {t("reminders.installments")}
          </small>
        </div>
        <div className="hero-tile due">
          <div className="hero-top">
            <span>{t("collections.dueToday")}</span>
          </div>
          <p>{fmt(summary?.due || 0)}</p>
          <small>
            {summary?.counts?.due || 0} {t("reminders.installments")}
          </small>
        </div>
        <div className="hero-mini">
          <div>
            <span>{t("common.partial")}</span>
            <b>{fmt(summary?.partial || 0)}</b>
          </div>
          <div>
            <span>{t("common.upcoming")}</span>
            <b>{fmt(summary?.upcoming || 0)}</b>
          </div>
          <div className="good">
            <span>{t("common.collected")}</span>
            <b>{fmt(summary?.collected || 0)}</b>
          </div>
        </div>
      </div>

      <div className="page-card collector">
        <div className="toolbar">
          <div>
            <h3>{t("collections.title")}</h3>
            <p className="hint">{t("collections.hint")}</p>
          </div>
          <div className="filters">
            <label className="check">
              <input
                type="checkbox"
                checked={overdueOnly}
                onChange={(e) => {
                  setOverdueOnly(e.target.checked);
                  if (e.target.checked) setStatus("");
                }}
              />
              {t("collections.overdueOnly")}
            </label>
            <select
              value={status}
              disabled={overdueOnly}
              onChange={(e) => setStatus(e.target.value)}
            >
              {statusFilters.map((s) => (
                <option key={s.value || "all"} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
            <select
              value={projectId}
              onChange={(e) => setProjectId(e.target.value)}
            >
              <option value="">{t("common.allProjects")}</option>
              {projects.map((p: any) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            <Link className="ghost link-btn" to="/dashboard/reminders">
              {t("collections.remindersQueue")}
            </Link>
            <button
              className="ghost"
              disabled={refreshMut.isPending || isFetching}
              onClick={() => refreshMut.mutate()}
            >
              {t("collections.refreshStatuses")}
            </button>
          </div>
        </div>

        {isLoading ? (
          <p>{t("common.loading")}</p>
        ) : (
          <ul className="collector-list">
            {rows.map((r: InstallmentRow) => {
              const msg = `Dear ${r.customerName || "Customer"}, installment "${r.milestone}" for unit #${r.unitNumber} of ₹${(r.balance || 0).toLocaleString("en-IN")} is ${r.status === "OVERDUE" ? "overdue" : "due"}. Kindly arrange payment.`;
              const wa = waLink(r.customerPhone, msg);
              const open = r.status !== "PAID";
              return (
                <li key={r.id} className={`collector-row ${r.status.toLowerCase()}`}>
                  <div className="cr-who">
                    <strong>{r.customerName || "—"}</strong>
                    <small>
                      #{r.unitNumber}
                      {r.projectName ? `, ${r.projectName}` : ""} ·{" "}
                      <span className={r.daysOverdue > 0 ? "late" : ""}>
                        {t("common.due")}{" "}
                        {new Date(r.dueDate).toLocaleDateString("en-IN", {
                          day: "numeric",
                          month: "short",
                        })}
                        {r.daysOverdue > 0 &&
                          ` (${t("common.overdue")} ${r.daysOverdue}d)`}
                      </span>
                    </small>
                  </div>
                  <div className="cr-amt">
                    <strong>{fmt(r.balance)}</strong>
                    <span className={`inst-badge ${r.status.toLowerCase()}`}>{r.milestone}</span>
                  </div>
                  <div className="cr-status">
                    <span className={`inst-badge ${r.status.toLowerCase()}`}>
                      {t(`status.${r.status}`, { defaultValue: r.status })}
                    </span>
                    <small>
                      {t("common.paid")} {fmt(r.paidAmount)} {t("common.of")} {fmt(r.amount)}
                    </small>
                  </div>
                  <div className="cr-actions">
                    <button
                      className="demand-btn"
                      onClick={() =>
                        downloadDemandLetter(r.id).catch(() =>
                          alert(t("collections.demandFailed")),
                        )
                      }
                    >
                      {t("collections.sendDemand", { defaultValue: "Demand Letter" })}
                    </button>
                    {open && (
                      <button
                        className="ghost"
                        onClick={() => setCollectBookingId(r.bookingId)}
                      >
                        {t("common.collect")}
                      </button>
                    )}
                    {wa && open && (
                      <a
                        className="icon-act"
                        href={wa}
                        target="_blank"
                        rel="noreferrer"
                        title={t("common.whatsapp")}
                      >
                        <Icon name="chat" size={15} />
                      </a>
                    )}
                    {r.customerPhone && (
                      <a className="icon-act" href={`tel:${r.customerPhone}`} title={r.customerPhone}>
                        <Icon name="phone" size={15} />
                      </a>
                    )}
                  </div>
                </li>
              );
            })}
            {!rows.length && (
              <li className="collector-empty">{t("collections.empty")}</li>
            )}
          </ul>
        )}
      </div>

      {collectBookingId && (
        <BookingPaymentModal
          bookingId={collectBookingId}
          onClose={() => {
            setCollectBookingId(null);
            invalidate();
          }}
        />
      )}
    </div>
  );
}
