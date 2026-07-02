import { useEffect, useState } from "react";
import { Package, CheckCircle2, Circle, Truck } from "lucide-react";
import { supabase } from "../lib/supabase";

export default function PublicTracking({ token }) {
  const [order, setOrder] = useState(undefined); // undefined = loading, null = not found
  const [dniInput, setDniInput] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [result, setResult] = useState(null);

  async function load() {
    const { data, error } = await supabase.rpc("get_order_by_token", { p_token: token });
    if (error || !data || data.length === 0) {
      setOrder(null);
      return;
    }
    setOrder(data[0]);
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  async function handleConfirm(e) {
    e.preventDefault();
    setConfirming(true);
    setResult(null);
    const { data, error } = await supabase.rpc("confirm_delivery", {
      p_token: token,
      p_dni_last_digits: dniInput,
    });
    setConfirming(false);

    if (error) {
      setResult({ success: false, message: "Ocurrió un error, intentá de nuevo." });
      return;
    }
    const res = data?.[0];
    setResult(res);
    if (res?.success) load();
  }

  if (order === undefined) {
    return (
      <div className="app-shell">
        <div className="center-spin">Cargando...</div>
      </div>
    );
  }

  if (order === null) {
    return (
      <div className="app-shell">
        <div className="tracking-wrap">
          <div className="ticket">
            <div className="ticket-body" style={{ textAlign: "center" }}>
              <h3>Pedido no encontrado</h3>
              <p style={{ color: "var(--slate)" }}>El link de seguimiento no es válido o expiró.</p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const steps = [
    { key: "pendiente", label: "Pedido recibido", icon: Package },
    { key: "en_camino", label: "En camino", icon: Truck },
    { key: "entregada", label: "Entregado", icon: CheckCircle2 },
  ];
  const currentIdx = steps.findIndex((s) => s.key === order.status);

  return (
    <div className="app-shell">
      <div className="tracking-wrap">
        <div className="ticket">
          <div className="ticket-header">
            <div className="eyebrow">Seguimiento de pedido</div>
            <div className="num">#{order.order_number}</div>
          </div>
          <div className="ticket-perforation" />
          <div className="ticket-body">
            <div className="timeline">
              {steps.map((s, i) => {
                const done = i <= currentIdx;
                const Icon = done ? CheckCircle2 : Circle;
                return (
                  <div key={s.key} className={`timeline-step ${done ? "done" : ""}`}>
                    <div className="timeline-dot">
                      <Icon size={done ? 12 : 8} color={done ? "var(--paper)" : "var(--line)"} />
                    </div>
                    <div>
                      <div className="timeline-label">{s.label}</div>
                      {s.key === "en_camino" && order.dispatched_at && (
                        <div className="timeline-meta">{formatDate(order.dispatched_at)}</div>
                      )}
                      {s.key === "entregada" && order.delivered_at && (
                        <div className="timeline-meta">{formatDate(order.delivered_at)}</div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            <div style={{ marginTop: 18 }}>
              {order.customer_name && (
                <div className="detail-row"><span className="k">Cliente</span><span className="v">{order.customer_name}</span></div>
              )}
              {order.product && (
                <div className="detail-row"><span className="k">Producto</span><span className="v">{order.product}</span></div>
              )}
              {order.logistic_operator && (
                <div className="detail-row"><span className="k">Operador</span><span className="v">{order.logistic_operator}</span></div>
              )}
              {order.address && (
                <div className="detail-row"><span className="k">Dirección</span><span className="v">{order.address}</span></div>
              )}
            </div>

            {order.status === "en_camino" && (
              <div className="confirm-box">
                <h4>Confirmá tu entrega</h4>
                <p>Ingresá los últimos 4 dígitos de tu DNI para confirmar que recibiste el pedido.</p>
                <form className="confirm-row" onSubmit={handleConfirm}>
                  <input
                    inputMode="numeric"
                    maxLength={4}
                    placeholder="0000"
                    value={dniInput}
                    onChange={(e) => setDniInput(e.target.value.replace(/\D/g, ""))}
                    required
                  />
                  <button className="btn" type="submit" disabled={confirming || dniInput.length < 4}>
                    {confirming ? "..." : "Confirmar"}
                  </button>
                </form>
                {result && (
                  <div className={result.success ? "success-banner" : "fail-banner"}>
                    {result.message}
                  </div>
                )}
              </div>
            )}

            {order.status === "entregada" && (
              <div className="success-banner">Este pedido ya fue entregado. ¡Gracias!</div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function formatDate(iso) {
  try {
    return new Date(iso).toLocaleString("es-AR", { dateStyle: "medium", timeStyle: "short" });
  } catch {
    return iso;
  }
}
