import { useEffect, useMemo, useState } from "react";
import { Package, Plus, Upload, Truck, LogOut, Settings, ClipboardList } from "lucide-react";
import { supabase } from "../lib/supabase";
import { useAuth } from "../lib/AuthContext";
import { STATUS_ORDER, STATUS } from "../lib/orders";
import OrderTable from "../components/OrderTable";
import ImportCsvModal from "../components/ImportCsvModal";
import OrderFormModal from "../components/OrderFormModal";
import AdminSettings from "./AdminSettings";

export default function Dashboard() {
  const { profile, session, signOut } = useAuth();
  const isAdmin = profile?.role === "admin";

  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState("orders");
  const [tab, setTab] = useState("pendiente");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState(new Set());
  const [sellerFilter, setSellerFilter] = useState("all");
  const [sellers, setSellers] = useState([]);

  const [showImport, setShowImport] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [editingOrder, setEditingOrder] = useState(null);
  const [dispatching, setDispatching] = useState(false);
  const [notice, setNotice] = useState("");

  const sellerId = isAdmin ? (sellerFilter !== "all" ? sellerFilter : null) : profile?.seller_id;

  async function loadOrders() {
    setLoading(true);
    let query = supabase
      .from("orders")
      .select(isAdmin ? "*, sellers(name)" : "*")
      .is("deleted_at", null)
      .order("created_at", { ascending: false });

    if (!isAdmin) {
      query = query.eq("seller_id", sellerId);
    } else if (sellerFilter !== "all") {
      query = query.eq("seller_id", sellerFilter);
    }

    const { data, error } = await query;
    if (!error) setOrders(data ?? []);
    setLoading(false);
  }

  useEffect(() => {
    if (!profile) return;
    loadOrders();
    if (isAdmin) {
      supabase.from("sellers").select("id, name").order("name").then(({ data }) => setSellers(data ?? []));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile, sellerFilter]);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return orders.filter((o) => {
      if (o.status !== tab) return false;
      if (!term) return true;
      const haystack = [
        o.order_number,
        o.customer_name,
        o.customer_lastname,
        o.customer_email,
        o.product,
        o.dni,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return haystack.includes(term);
    });
  }, [orders, tab, search]);

  const counts = useMemo(() => {
    const c = { pendiente: 0, en_camino: 0, entregada: 0 };
    orders.forEach((o) => { c[o.status] = (c[o.status] ?? 0) + 1; });
    return c;
  }, [orders]);

  function toggleSelect(id) {
    setSelected((s) => {
      const next = new Set(s);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  }

  function toggleSelectAll(checked) {
    setSelected((s) => {
      const next = new Set(s);
      filtered.forEach((o) => (checked ? next.add(o.id) : next.delete(o.id)));
      return next;
    });
  }

  async function handleDelete(order) {
    if (!confirm(`¿Eliminar la orden #${order.order_number}?`)) return;
    const { error } = await supabase
      .from("orders")
      .update({ deleted_at: new Date().toISOString() })
      .eq("id", order.id);
    if (!error) loadOrders();
  }

  async function handleDispatchSelected() {
    const toDispatch = filtered.filter((o) => selected.has(o.id) && o.status === "pendiente");
    if (toDispatch.length === 0) return;
    if (!confirm(`¿Marcar ${toDispatch.length} orden(es) como "sale a entregar" y enviar el email a cada cliente?`)) return;

    setDispatching(true);
    setNotice("");

    const ids = toDispatch.map((o) => o.id);
    const { error } = await supabase
      .from("orders")
      .update({ status: "en_camino", dispatched_at: new Date().toISOString() })
      .in("id", ids);

    if (error) {
      setNotice("Error al despachar: " + error.message);
      setDispatching(false);
      return;
    }

    const token = session?.access_token;
    const functionsUrl = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/send-dispatch-email`;

    let sent = 0;
    let failed = 0;
    await Promise.all(
      ids.map(async (id) => {
        try {
          const res = await fetch(functionsUrl, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${token}`,
              apikey: import.meta.env.VITE_SUPABASE_ANON_KEY,
            },
            body: JSON.stringify({ order_id: id }),
          });
          if (res.ok) sent += 1; else failed += 1;
        } catch {
          failed += 1;
        }
      })
    );

    setDispatching(false);
    setSelected(new Set());
    setNotice(
      `${ids.length} orden(es) despachadas. Emails: ${sent} enviados${failed ? `, ${failed} con problemas` : ""}.`
    );
    loadOrders();
  }

  const sellerNameLabel = isAdmin
    ? "Todos los sellers"
    : profile?.sellers?.name ?? profile?.full_name ?? "";

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark"><Package size={16} /></span>
          Logística Sellers
        </div>
        <div className="topbar-right">
          {isAdmin && (
            <div style={{ display: "flex", gap: 4, marginRight: 6 }}>
              <button
                className={`btn btn-sm ${view === "orders" ? "" : "btn-ghost"}`}
                onClick={() => setView("orders")}
              >
                <ClipboardList size={13} style={{ verticalAlign: -2, marginRight: 5 }} />
                Pedidos
              </button>
              <button
                className={`btn btn-sm ${view === "settings" ? "" : "btn-ghost"}`}
                onClick={() => setView("settings")}
              >
                <Settings size={13} style={{ verticalAlign: -2, marginRight: 5 }} />
                Usuarios
              </button>
            </div>
          )}
          <span className="pill">{isAdmin ? "Admin" : "Seller"} · {profile?.full_name}</span>
          <button className="btn btn-ghost btn-sm" onClick={signOut}>
            <LogOut size={14} style={{ verticalAlign: -2, marginRight: 4 }} />
            Salir
          </button>
        </div>
      </header>

      <main className="main">
        {view === "settings" && isAdmin ? (
          <AdminSettings />
        ) : (
        <>
        <div className="dash-header">
          <div>
            <h1 className="dash-title">Pedidos</h1>
            <p className="dash-sub">{sellerNameLabel}</p>
          </div>
          <div className="actions-row">
            {isAdmin && (
              <select
                className="field-select"
                value={sellerFilter}
                onChange={(e) => setSellerFilter(e.target.value)}
                style={{ padding: "9px 12px", borderRadius: 7, border: "1.5px solid var(--line)" }}
              >
                <option value="all">Todos los sellers</option>
                {sellers.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            )}
            <button
              className="btn btn-outline"
              disabled={isAdmin && sellerFilter === "all"}
              title={isAdmin && sellerFilter === "all" ? "Elegí un seller para importar" : ""}
              onClick={() => setShowImport(true)}
            >
              <Upload size={14} style={{ verticalAlign: -2, marginRight: 6 }} />
              Importar CSV
            </button>
            <button
              className="btn"
              disabled={isAdmin && sellerFilter === "all"}
              title={isAdmin && sellerFilter === "all" ? "Elegí un seller para cargar" : ""}
              onClick={() => { setEditingOrder(null); setShowForm(true); }}
            >
              <Plus size={14} style={{ verticalAlign: -2, marginRight: 6 }} />
              Nueva orden
            </button>
          </div>
        </div>

        <div className="tabs">
          {STATUS_ORDER.map((s) => (
            <button
              key={s}
              className={`tab ${tab === s ? "active" : ""}`}
              onClick={() => { setTab(s); setSelected(new Set()); }}
            >
              {STATUS[s].label}
              <span className="count">{counts[s] ?? 0}</span>
            </button>
          ))}
        </div>

        <div className="toolbar">
          <input
            className="search-input"
            placeholder="Buscar por orden, cliente, email o DNI..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          {tab === "pendiente" && (
            <button
              className="btn"
              disabled={selected.size === 0 || dispatching}
              onClick={handleDispatchSelected}
            >
              <Truck size={14} style={{ verticalAlign: -2, marginRight: 6 }} />
              {dispatching ? "Despachando..." : `Salen a entregar (${selected.size})`}
            </button>
          )}
        </div>

        {notice && (
          <div className="success-banner" style={{ marginBottom: 14 }}>{notice}</div>
        )}

        {loading ? (
          <div className="empty-state">Cargando órdenes...</div>
        ) : (
          <OrderTable
            orders={filtered}
            selected={selected}
            onToggleSelect={toggleSelect}
            onToggleSelectAll={toggleSelectAll}
            onEdit={(o) => { setEditingOrder(o); setShowForm(true); }}
            onDelete={handleDelete}
            showSeller={isAdmin && sellerFilter === "all"}
          />
        )}
        </>
        )}
      </main>

      {showImport && view === "orders" && (
        <ImportCsvModal
          sellerId={sellerId}
          onClose={() => setShowImport(false)}
          onImported={loadOrders}
        />
      )}

      {showForm && view === "orders" && (
        <OrderFormModal
          sellerId={sellerId}
          order={editingOrder}
          onClose={() => setShowForm(false)}
          onSaved={() => { setShowForm(false); loadOrders(); }}
        />
      )}
    </div>
  );
}
