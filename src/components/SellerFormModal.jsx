import { useState } from "react";
import { X } from "lucide-react";
import { supabase } from "../lib/supabase";

export default function SellerFormModal({ seller, onClose, onSaved }) {
  const isEdit = Boolean(seller);
  const [name, setName] = useState(seller?.name ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e) {
    e.preventDefault();
    setSaving(true);
    setError("");

    const query = isEdit
      ? supabase.from("sellers").update({ name: name.trim() }).eq("id", seller.id)
      : supabase.from("sellers").insert({ name: name.trim() });

    const { error } = await query;
    setSaving(false);
    if (error) {
      setError(error.message);
      return;
    }
    onSaved?.();
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 400 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <h2 className="modal-title">{isEdit ? "Editar seller" : "Nuevo seller"}</h2>
          <button className="icon-btn" type="button" onClick={onClose}><X size={16} /></button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="field">
            <label>Nombre *</label>
            <input required value={name} onChange={(e) => setName(e.target.value)} autoFocus />
          </div>

          {error && <p className="error-text">{error}</p>}

          <div className="modal-actions">
            <button className="btn btn-ghost" type="button" onClick={onClose}>Cancelar</button>
            <button className="btn" type="submit" disabled={saving || !name.trim()}>
              {saving ? "Guardando..." : "Guardar"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
