import { useDraggable } from "@dnd-kit/core";
import { leadSourceLabel } from "../../constants/leadSources";
import { formatBudget } from "../../utils/budget";
import Icon from "../../components/Icon";
import "./lead.css";

export default function LeadCard({ lead, onClick }: any) {
  const { attributes, listeners, setNodeRef, transform } = useDraggable({
    id: lead.id,
  });

  const style = {
    transform: transform
      ? `translate(${transform.x}px, ${transform.y}px)`
      : undefined,
  };

  const sourceClass = `source-badge source-${(lead.source || "OTHER").toLowerCase()}`;
  const budgetLabel = formatBudget(lead.budget);

  const digits = String(lead.phone || "").replace(/\D/g, "");
  const intl = digits.length === 10 ? `91${digits}` : digits;
  const stop = (e: React.SyntheticEvent) => e.stopPropagation();

  return (
    <div
      ref={setNodeRef}
      style={style}
      className="lead-card"
      onClick={() => onClick(lead)}
    >
      <div className="drag-handle" {...listeners} {...attributes} aria-label="Drag">
        ⋮⋮
      </div>

      <div className="lead-name">{lead.name}</div>
      <div className="lead-sub">
        {[lead.project?.name || lead.projectName, lead.requirement]
          .filter(Boolean)
          .join(" · ") || lead.phone}
      </div>
      {budgetLabel !== "—" && <div className="lead-budget">{budgetLabel}</div>}

      <div className="lead-foot">
        <span className={sourceClass}>{leadSourceLabel(lead.source)}</span>
        {intl && (
          <span className="lead-acts">
            <a
              href={`https://wa.me/${intl}`}
              target="_blank"
              rel="noreferrer"
              title="WhatsApp"
              onClick={stop}
              onPointerDown={stop}
            >
              <Icon name="chat" size={14} />
            </a>
            <a href={`tel:${digits}`} title={lead.phone} onClick={stop} onPointerDown={stop}>
              <Icon name="phone" size={14} />
            </a>
          </span>
        )}
      </div>
      {lead.sourceDetail && (
        <div className="lead-source-detail">{lead.sourceDetail}</div>
      )}
    </div>
  );
}
