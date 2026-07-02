import { useRef, useState } from "react";
import Papa from "papaparse";
import { X, UploadCloud } from "lucide-react";
import { supabase } from "../lib/supabase";
import { normalizeCsvRow } from "../lib/orders";

export default function ImportCsvModal({ sellerId, onClose, onImported }) {
  const [dragging, setDragging] = useState(false);
  const [rows, setRows] = useState(null);
  const [fileName, setFileName] = useState("");
  const [importing, setImporting] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const inputRef = useRef(null);

  function parseFile(file) {
    setError("");
    setFileName(file.name);
    Papa.parse(file, {
      header: true,
      skipEmptyLines: true,
      complete: (res) => {
        const normalized = res.data
          .map(normalizeCsvRow)
          .filter((r) => r.order_number);
        if (normalized.length === 0) {
          setError("No se encontraron filas válidas. Revisá que el CSV tenga la columna order_number / orden.");
          setRows(null);
        } else {
          setRows(normalized);
        }
      },
      error: () => setError("No se pudo leer el archivo CSV."),
    });
  }

  function handleDrop(e) {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) parseFile(file);
  }

  async function handleImport() {
    if (!rows?.length) return;
    setImporting(true);
    setError("");
    const payload = rows.map((r) => ({
      seller_id: sellerId,
      order_number: r.order_number,
      customer_email: r.customer_email || null,
      customer_name: r.customer_name || null,
      customer_lastname: r.customer_lastname || null,
      dni: r.dni || null,
      address: r.address || null,
      product: r.product || null,
      logistic_operator: r.logistic_operator || null,
    }));

    const { data, error } = await supabase
      .from("orders")
      .upsert(payload, { onConflict: "seller_id,order_number" })
      .select("id");

    setImporting(false);

    if (error) {
      setError(error.message);
      return;
    }
    setResult({ count: data?.length ?? payload.length });
    onImported?.();
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <h2 className="modal-title">Importar CSV</h2>
          <button className="icon-btn" onClick={onClose}><X size={16} /></button>
        </div>

        {!result && (
          <>
            <label
              className={`dropzone ${dragging ? "dragging" : ""}`}
              onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
              onDragLeave={() => setDragging(false)}
              onDrop={handleDrop}
            >
              <UploadCloud size={22} style={{ marginBottom: 8 }} />
              <div>{fileName || "Arrastrá tu archivo .csv acá o hacé click para elegirlo"}</div>
              <input
                ref={inputRef}
                type="file"
                accept=".csv"
                onChange={(e) => e.target.files?.[0] && parseFile(e.target.files[0])}
              />
            </label>

            <p className="csv-help">
              Encabezados esperados: <code>order_number</code>, <code>customer_email</code>,{" "}
              <code>customer_name</code>, <code>customer_lastname</code>, <code>dni</code>,{" "}
              <code>address</code>, <code>product</code>, <code>logistic_operator</code> (también se
              aceptan en español: orden, email, nombre, apellido, DNI, direccion, producto, operador).
            </p>

            {rows && (
              <div className="import-summary">
                <div><strong>{rows.length}</strong>filas detectadas</div>
              </div>
            )}

            {error && <p className="error-text">{error}</p>}

            <div className="modal-actions">
              <button className="btn btn-ghost" onClick={onClose}>Cancelar</button>
              <button className="btn" onClick={handleImport} disabled={!rows?.length || importing}>
                {importing ? "Importando..." : `Importar ${rows?.length ?? ""} órdenes`}
              </button>
            </div>
          </>
        )}

        {result && (
          <>
            <div className="success-banner">
              Se importaron {result.count} órdenes correctamente.
            </div>
            <div className="modal-actions">
              <button className="btn" onClick={onClose}>Listo</button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
