import { useState } from "react";
import { X, RefreshCcw } from "lucide-react";
import { supabase } from "../lib/supabase";

function randomPassword() {
  return Math.random().toString(36).slice(-6) + Math.random().toString(36).slice(-4).toUpperCase();
}

export default function UserFormModal({ user, sellers, onClose, onSaved }) {
  const isEdit = Boolean(user);
  const [email, setEmail] = useState(user?.email ?? "");
  const [password, setPassword] = useState(isEdit ? "" : randomPassword());
  const [fullName, setFullName] = useState(user?.full_name ?? "");
  const [role, setRole] = useState(user?.role ?? "seller");
  const [sellerId, setSellerId] = useState(user?.seller_id ?? sellers?.[0]?.id ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e) {
    e.preventDefault();
    setSaving(true);
    setError("");

    const action = isEdit ? "update" : "create";
    const payload = isEdit
      ? {
          action,
          profile_id: user.id,
          full_name: fullName || null,
          role,
          seller_id: role === "seller" ? sellerId : null,
          new_password: password || undefined,
        }
      : {
          action,
          email: email.trim(),
          password,
          full_name: fullName || null,
          role,
          seller_id: role === "seller" ? sellerId : null,
        };

    const { data, error } = await supabase.functions.invoke("admin-users", { body: payload });
    setSaving(false);

    if (error || data?.error) {
      setError(data?.error || error.message);
      return;
    }
    onSaved?.();
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <h2 className="modal-title">{isEdit ? "Editar usuario" : "Nuevo usuario"}</h2>
          <button className="icon-btn" type="button" onClick={onClose}><X size={16} /></button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="field">
            <label>Email {isEdit && "(no editable)"}</label>
            <input
              type="email"
              required
              disabled={isEdit}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>

          <div className="field">
            <label>Nombre completo</label>
            <input value={fullName} onChange={(e) => setFullName(e.target.value)} />
          </div>

          <div className="field-grid">
            <div className="field">
              <label>Rol</label>
              <select value={role} onChange={(e) => setRole(e.target.value)}>
                <option value="seller">Seller</option>
                <option value="admin">Admin</option>
              </select>
            </div>
            <div className="field">
              <label>Seller asignado</label>
              <select
                value={sellerId}
                onChange={(e) => setSellerId(e.target.value)}
                disabled={role === "admin"}
              >
                {sellers?.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="field">
            <label>{isEdit ? "Nueva contraseña (opcional)" : "Contraseña inicial"}</label>
            <div style={{ display: "flex", gap: 8 }}>
              <input
                type="text"
                value={password}
                placeholder={isEdit ? "Dejar vacío para no cambiar" : ""}
                onChange={(e) => setPassword(e.target.value)}
                required={!isEdit}
              />
              <button
                type="button"
                className="icon-btn"
                title="Generar contraseña"
                onClick={() => setPassword(randomPassword())}
              >
                <RefreshCcw size={14} />
              </button>
            </div>
            {!isEdit && (
              <p className="csv-help" style={{ marginTop: 6 }}>
                Copiala y compartila con el usuario; no queda visible después de crear la cuenta.
              </p>
            )}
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
