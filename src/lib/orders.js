export const STATUS = {
  pendiente: { label: "Pendiente", color: "var(--slate)" },
  en_camino: { label: "En camino", color: "var(--amber)" },
  entregada: { label: "Entregada", color: "var(--teal)" },
};

export const STATUS_ORDER = ["pendiente", "en_camino", "entregada"];

// Encabezados CSV aceptados (inglés + español) -> campo interno
export const CSV_HEADER_MAP = {
  order_number: "order_number",
  orden: "order_number",
  customer_email: "customer_email",
  email: "customer_email",
  customer_name: "customer_name",
  nombre: "customer_name",
  customer_lastname: "customer_lastname",
  apellido: "customer_lastname",
  dni: "dni",
  DNI: "dni",
  address: "address",
  direccion: "address",
  "dirección": "address",
  product: "product",
  producto: "product",
  logistic_operator: "logistic_operator",
  operador: "logistic_operator",
};

export function normalizeCsvRow(row) {
  const out = {};
  for (const [key, value] of Object.entries(row)) {
    const trimmedKey = key.trim();
    const mapped = CSV_HEADER_MAP[trimmedKey] || CSV_HEADER_MAP[trimmedKey.toLowerCase()];
    if (mapped) out[mapped] = typeof value === "string" ? value.trim() : value;
  }
  return out;
}
