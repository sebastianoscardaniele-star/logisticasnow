import { useEffect, useState } from "react";
import { Plus, Pencil, Trash2, Store, Users as UsersIcon } from "lucide-react";
import { supabase } from "../lib/supabase";
import { useAuth } from "../lib/AuthContext";
import SellerFormModal from "../components/SellerFormModal";
import UserFormModal from "../components/UserFormModal";

export default function AdminSettings() {
  const { user: currentUser } = useAuth();

  const [sellers, setSellers] = useState([]);
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  const [showSellerForm, setShowSellerForm] = useState(false);
  const [editingSeller, setEditingSeller] = useState(null);
  const [showUserForm, setShowUserForm] = useState(false);
  const [editingUser, setEditingUser] = useState(null);

  async function loadAll() {
    setLoading(true);
    const [{ data: sellersData }, { data: usersData }] = await Promise.all([
      supabase.from("sellers").select("*").order("name"),
      supabase.from("profiles").select("*, sellers(name)").order("created_at"),
    ]);
    setSellers(sellersData ?? []);
    setUsers(usersData ?? []);
    setLoading(false);
  }

  useEffect(() => { loadAll(); }, []);

  async function handleDeleteUser(u) {
    if (u.id === currentUser.id) return;
    if (!confirm(`¿Eliminar el usuario ${u.email}? Esta acción no se puede deshacer.`)) return;
    setError("");
    const { data, error } = await supabase.functions.invoke("admin-users", {
      body: { action: "delete", profile_id: u.id },
    });
    if (error || data?.error) {
      setError(data?.error || error.message);
      return;
    }
    setNotice(`Usuario ${u.email} eliminado.`);
    loadAll();
  }

  return (
    <>
      <section style={{ marginBottom: 40 }}>
        <div className="dash-header">
          <div>
            <h2 className="dash-title" style={{ fontSize: 19, display: "flex", alignItems: "center", gap: 8 }}>
              <Store size={18} /> Sellers
            </h2>
            <p className="dash-sub">Cada seller agrupa sus propias órdenes y usuarios.</p>
          </div>
          <button className="btn" onClick={() => { setEditingSeller(null); setShowSellerForm(true); }}>
            <Plus size={14} style={{ verticalAlign: -2, marginRight: 6 }} />
            Nuevo seller
          </button>
        </div>

        <div className="order-table-wrap">
          {sellers.length === 0 ? (
            <div className="empty-state"><h3>Todavía no hay sellers</h3></div>
          ) : (
            <table className="orders">
              <thead>
                <tr>
                  <th>Nombre</th>
                  <th>API Key (para integraciones)</th>
                  <th style={{ width: 90 }}></th>
                </tr>
              </thead>
              <tbody>
                {sellers.map((s) => (
                  <tr key={s.id}>
                    <td style={{ fontWeight: 600 }}>{s.name}</td>
                    <td className="order-number" style={{ fontSize: 12 }}>{s.api_key}</td>
                    <td>
                      <div className="row-actions">
                        <button className="icon-btn" onClick={() => { setEditingSeller(s); setShowSellerForm(true); }}>
                          <Pencil size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>

      <section>
        <div className="dash-header">
          <div>
            <h2 className="dash-title" style={{ fontSize: 19, display: "flex", alignItems: "center", gap: 8 }}>
              <UsersIcon size={18} /> Usuarios
            </h2>
            <p className="dash-sub">Accesos al sistema: admins y sellers.</p>
          </div>
          <button
            className="btn"
            disabled={sellers.length === 0}
            title={sellers.length === 0 ? "Creá un seller primero" : ""}
            onClick={() => { setEditingUser(null); setShowUserForm(true); }}
          >
            <Plus size={14} style={{ verticalAlign: -2, marginRight: 6 }} />
            Nuevo usuario
          </button>
        </div>

        {notice && <div className="success-banner" style={{ marginBottom: 14 }}>{notice}</div>}
        {error && <p className="error-text" style={{ marginBottom: 10 }}>{error}</p>}

        <div className="order-table-wrap">
          {loading ? (
            <div className="empty-state">Cargando...</div>
          ) : users.length === 0 ? (
            <div className="empty-state"><h3>Todavía no hay usuarios</h3></div>
          ) : (
            <table className="orders">
              <thead>
                <tr>
                  <th>Email</th>
                  <th>Nombre</th>
                  <th>Rol</th>
                  <th>Seller</th>
                  <th style={{ width: 90 }}></th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id}>
                    <td>{u.email || "—"}</td>
                    <td>{u.full_name || "—"}</td>
                    <td>
                      <span className={`status-badge ${u.role === "admin" ? "en_camino" : "pendiente"}`}>
                        <span className="status-dot" />
                        {u.role === "admin" ? "Admin" : "Seller"}
                      </span>
                    </td>
                    <td>{u.sellers?.name ?? "—"}</td>
                    <td>
                      <div className="row-actions">
                        <button className="icon-btn" onClick={() => { setEditingUser(u); setShowUserForm(true); }}>
                          <Pencil size={14} />
                        </button>
                        <button
                          className="icon-btn"
                          disabled={u.id === currentUser.id}
                          title={u.id === currentUser.id ? "No podés eliminar tu propio usuario" : "Eliminar"}
                          onClick={() => handleDeleteUser(u)}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>

      {showSellerForm && (
        <SellerFormModal
          seller={editingSeller}
          onClose={() => setShowSellerForm(false)}
          onSaved={() => { setShowSellerForm(false); loadAll(); }}
        />
      )}

      {showUserForm && (
        <UserFormModal
          user={editingUser}
          sellers={sellers}
          onClose={() => setShowUserForm(false)}
          onSaved={() => { setShowUserForm(false); loadAll(); }}
        />
      )}
    </>
  );
}
