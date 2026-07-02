import { Pencil, Trash2, Link as LinkIcon } from "lucide-react";
import { STATUS } from "../lib/orders";
import { APP_URL } from "../lib/supabase";

export default function OrderTable({
  orders,
  selected,
  onToggleSelect,
  onToggleSelectAll,
  onEdit,
  onDelete,
  showSeller,
}) {
  if (orders.length === 0) {
    return (
      <div className="order-table-wrap">
        <div className="empty-state">
          <h3>No hay órdenes acá</h3>
          <p>Cargá una nueva orden o importá un CSV para empezar.</p>
        </div>
      </div>
    );
  }

  const allSelected = orders.length > 0 && orders.every((o) => selected.has(o.id));

  function copyTrackingLink(order) {
    const url = `${APP_URL}/t/${order.tracking_token}`;
    navigator.clipboard?.writeText(url);
  }

  return (
    <div className="order-table-wrap">
      <table className="orders">
        <thead>
          <tr>
            <th style={{ width: 36 }}>
              <input
                type="checkbox"
                className="checkbox"
                checked={allSelected}
                onChange={(e) => onToggleSelectAll(e.target.checked)}
              />
            </th>
            <th>Orden</th>
            <th>Cliente</th>
            {showSeller && <th>Seller</th>}
            <th>Producto</th>
            <th>Operador</th>
            <th>Estado</th>
            <th>Email</th>
            <th style={{ width: 110 }}></th>
          </tr>
        </thead>
        <tbody>
          {orders.map((o) => {
            const statusInfo = STATUS[o.status];
            const customer = [o.customer_name, o.customer_lastname].filter(Boolean).join(" ");
            return (
              <tr key={o.id}>
                <td>
                  <input
                    type="checkbox"
                    className="checkbox"
                    checked={selected.has(o.id)}
                    onChange={() => onToggleSelect(o.id)}
                  />
                </td>
                <td className="order-number">#{o.order_number}</td>
                <td>
                  {customer || <span style={{ color: "var(--slate)" }}>—</span>}
                  {o.customer_email && (
                    <div style={{ fontSize: 11.5, color: "var(--slate)" }}>{o.customer_email}</div>
                  )}
                </td>
                {showSeller && <td>{o.sellers?.name ?? "—"}</td>}
                <td>{o.product || "—"}</td>
                <td>{o.logistic_operator || "—"}</td>
                <td>
                  <span className={`status-badge ${o.status}`}>
                    <span className="status-dot" />
                    {statusInfo.label}
                  </span>
                </td>
                <td style={{ fontSize: 12, color: "var(--slate)" }}>
                  {o.email_status === "sent" && "Enviado"}
                  {o.email_status === "not_sent" && "—"}
                  {o.email_status === "skipped" && "Omitido"}
                  {o.email_status === "failed" && <span style={{ color: "var(--danger)" }}>Falló</span>}
                </td>
                <td>
                  <div className="row-actions">
                    <button className="icon-btn" title="Copiar link de seguimiento" onClick={() => copyTrackingLink(o)}>
                      <LinkIcon size={14} />
                    </button>
                    <button className="icon-btn" title="Editar" onClick={() => onEdit(o)}>
                      <Pencil size={14} />
                    </button>
                    <button className="icon-btn" title="Eliminar" onClick={() => onDelete(o)}>
                      <Trash2 size={14} />
                    </button>
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
