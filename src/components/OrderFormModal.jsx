import { useState } from "react";
import { X } from "lucide-react";
import { supabase } from "../lib/supabase";

const EMPTY = {
  order_number: "",
  customer_email: "",
  customer_name: "",
  customer_lastname: "",
  dni: "",
  address: "",
  product: "",
  logistic_operator: "",
};

export default function OrderFormModal({ sellerId, order, onClose, onSaved }) {
  const isEdit = Boolean(order);
  const [form, setForm] = useState(() => (order ? { ...EMPTY, ...order } : EMPTY));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  function set(field, value) {
    setForm((f) => ({ ...f, [field]: value }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setSaving(true);
    setError("");

    const payload = {
      seller_id: sellerId,
      order_number: form.order_number.trim(),
      customer_email: form.customer_email || null,
      customer_name: form.customer_name || null,
      customer_lastname: form.customer_lastname || null,
      dni: form.dni || null,
      address: form.address || null,
      product: form.product || null,
      logistic_operator: form.logistic_operator || null,
    };

    const query = isEdit
      ? supabase.from("orders").update(payload).eq("id", order.id)
      : supabase.from("orders").insert(payload);

    const { error } = await query;
    setSaving(false);

    if (error) {
      setError(error.message.includes("duplicate") ? "Ya existe una orden con ese número." : error.message);
      return;
    }
    onSaved?.();
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <h2 className="modal-title">{isEdit ? "Editar orden" : "Nueva orden"}</h2>
          <button className="icon-btn" type="button" onClick={onClose}><X size={16} /></button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="field">
            <label>Número de orden *</label>
            <input
              required
              value={form.order_number}
              onChange={(e) => set("order_number", e.target.value)}
            />
          </div>

          <div className="field-grid">
            <div className="field">
              <label>Nombre cliente</label>
              <input value={form.customer_name} onChange={(e) => set("customer_name", e.target.value)} />
            </div>
            <div className="field">
              <label>Apellido cliente</label>
              <input value={form.customer_lastname} onChange={(e) => set("customer_lastname", e.target.value)} />
            </div>
          </div>

          <div className="field">
            <label>Email cliente</label>
            <input type="email" value={form.customer_email} onChange={(e) => set("customer_email", e.target.value)} />
          </div>

          <div className="field-grid">
            <div className="field">
              <label>DNI</label>
              <input value={form.dni} onChange={(e) => set("dni", e.target.value)} />
            </div>
            <div className="field">
              <label>Operador logístico</label>
              <input value={form.logistic_operator} onChange={(e) => set("logistic_operator", e.target.value)} />
            </div>
          </div>

          <div className="field">
            <label>Dirección</label>
            <input value={form.address} onChange={(e) => set("address", e.target.value)} />
          </div>

          <div className="field">
            <label>Producto</label>
            <input value={form.product} onChange={(e) => set("product", e.target.value)} />
          </div>

          {error && <p className="error-text">{error}</p>}

          <div className="modal-actions">
            <button className="btn btn-ghost" type="button" onClick={onClose}>Cancelar</button>
            <button className="btn" type="submit" disabled={saving}>
              {saving ? "Guardando..." : "Guardar"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
