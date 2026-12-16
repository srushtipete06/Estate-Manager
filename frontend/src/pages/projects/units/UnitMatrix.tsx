import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useAppSelector } from "../../../store/hooks";
import UnitEditModal from "./UnitEditModal";
import "./unit-matrix.css";

type Filter = "ALL" | "PLOT" | "FLAT";

const STATUS_ORDER = ["AVAILABLE", "HOLD", "BOOKED", "SOLD", "CANCELLED"];

const inr = (n?: number) =>
  n ? `₹${Math.round(n).toLocaleString("en-IN")}` : "—";

/**
 * Interactive Plot & Unit Selector — every plot and flat as a coloured tile,
 * click one to see its details and edit or promote it.
 */
export default function UnitMatrix({ units }: { units: any[] }) {
  const { t } = useTranslation();
  const projectId = useAppSelector((s) => s.project.currentProjectId);
  const [filter, setFilter] = useState<Filter>("ALL");
  const [selected, setSelected] = useState<any | null>(null);
  const [editing, setEditing] = useState<any | null>(null);

  const sellable = useMemo(
    () => units.filter((u) => u.unitType === "PLOT" || u.unitType === "FLAT"),
    [units],
  );
  const shown = sellable.filter((u) => filter === "ALL" || u.unitType === filter);

  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    for (const u of sellable) c[u.status] = (c[u.status] || 0) + 1;
    return c;
  }, [sellable]);

  if (!sellable.length) return null;

  const hasPlots = sellable.some((u) => u.unitType === "PLOT");
  const hasFlats = sellable.some((u) => u.unitType === "FLAT");
  const label = (u: any) => u.unitNumber || u.name || "—";
  const statusText = (s: string) => t(`status.${s}`, { defaultValue: s });

  return (
    <section className="um panel">
      <header className="um-head">
        <div>
          <h3>{t("units.selector", { defaultValue: "Interactive Plot & Unit Selector" })}</h3>
          <div className="um-counts">
            <span>
              {t("units.total", { defaultValue: "Total" })}: <b>{sellable.length}</b>
            </span>
            {STATUS_ORDER.filter((s) => counts[s]).map((s) => (
              <span key={s} className={`um-count ${s.toLowerCase()}`}>
                {statusText(s)}: <b>{counts[s]}</b>
              </span>
            ))}
          </div>
        </div>
        {hasPlots && hasFlats && (
          <div className="seg-toggle">
            {(["ALL", "PLOT", "FLAT"] as Filter[]).map((f) => (
              <button
                key={f}
                type="button"
                className={filter === f ? "on" : ""}
                onClick={() => setFilter(f)}
              >
                {f === "ALL" ? t("common.all", { defaultValue: "All" }) : f === "PLOT" ? "Plots" : "Flats"}
              </button>
            ))}
          </div>
        )}
      </header>

      <div className="um-body">
        <div className="um-grid" role="listbox" aria-label="Units">
          {shown.map((u) => (
            <button
              key={u.id}
              type="button"
              role="option"
              aria-selected={selected?.id === u.id}
              className={`um-tile ${String(u.status || "").toLowerCase()} ${
                selected?.id === u.id ? "sel" : ""
              }`}
              title={`${label(u)} · ${statusText(u.status)}`}
              onClick={() => setSelected(selected?.id === u.id ? null : u)}
            >
              <span className="um-no">{label(u)}</span>
              <span className="um-sub">
                {u.areaSqFt ? `${u.areaSqFt} sqft` : u.bhk ? `${u.bhk} BHK` : u.unitType}
              </span>
            </button>
          ))}
        </div>

        <div className="um-legend">
          {STATUS_ORDER.slice(0, 4).map((s) => (
            <span key={s}>
              <i className={s.toLowerCase()} /> {statusText(s)} ({counts[s] || 0})
            </span>
          ))}
        </div>

        {selected && (
          <div className="um-detail">
            <div>
              <p className="um-detail-title">
                {label(selected)}
                <span className={`chip ${selected.status === "AVAILABLE" ? "sage" : selected.status === "HOLD" ? "amber" : "coral"}`}>
                  {statusText(selected.status)}
                </span>
              </p>
              <p className="um-detail-meta">
                {selected.unitType === "FLAT" && selected.bhk ? `${selected.bhk} BHK · ` : ""}
                {selected.areaSqFt ? `${selected.areaSqFt} sq ft · ` : ""}
                {t("units.basePrice", { defaultValue: "Base price" })}: {inr(selected.basePrice)}
              </p>
            </div>
            <div className="um-detail-actions">
              {projectId && selected.status === "AVAILABLE" && (
                <Link
                  className="secondary-btn"
                  to={`/dashboard/marketing?projectId=${projectId}&unitId=${selected.id}`}
                >
                  {t("marketing.promote")}
                </Link>
              )}
              <button type="button" className="primary-btn" onClick={() => setEditing(selected)}>
                {t("common.edit", { defaultValue: "Edit" })}
              </button>
            </div>
          </div>
        )}
      </div>

      {editing && projectId && (
        <UnitEditModal
          type={editing.unitType}
          unit={editing}
          projectId={projectId}
          onClose={() => {
            setEditing(null);
            setSelected(null);
          }}
        />
      )}
    </section>
  );
}
