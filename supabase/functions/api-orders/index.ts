// Edge Function: api-orders
// Permite a un sistema externo crear/actualizar órdenes usando la API Key
// del seller (columna sellers.api_key), sin necesidad de un usuario de Supabase Auth.
//
// Uso:
//   POST /functions/v1/api-orders
//   Header: x-api-key: <sellers.api_key>
//   Body JSON:
//   {
//     "order_number": "1001",
//     "customer_email": "cliente@mail.com",
//     "customer_name": "Juan",
//     "customer_lastname": "Perez",
//     "dni": "12345678",
//     "address": "Av Siempre Viva 123",
//     "product": "Notebook",
//     "logistic_operator": "Andreani"
//   }

import { createClient } from "npm:@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "x-api-key, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (req.method !== "POST") {
    return json({ error: "Método no permitido" }, 405);
  }

  const apiKey = req.headers.get("x-api-key");
  if (!apiKey) {
    return json({ error: "Falta header x-api-key" }, 401);
  }

  const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);

  const { data: seller, error: sellerErr } = await admin
    .from("sellers")
    .select("id")
    .eq("api_key", apiKey)
    .single();

  if (sellerErr || !seller) {
    return json({ error: "API Key inválida" }, 401);
  }

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return json({ error: "Body inválido, se espera JSON" }, 400);
  }

  if (!body.order_number) {
    return json({ error: "order_number es requerido" }, 400);
  }

  const { data, error } = await admin.rpc("api_upsert_order", {
    p_seller_id: seller.id,
    p_order_number: String(body.order_number),
    p_customer_email: body.customer_email ?? null,
    p_customer_name: body.customer_name ?? null,
    p_customer_lastname: body.customer_lastname ?? null,
    p_dni: body.dni ?? null,
    p_address: body.address ?? null,
    p_product: body.product ?? null,
    p_logistic_operator: body.logistic_operator ?? null,
  });

  if (error) {
    return json({ error: error.message }, 500);
  }

  return json({ status: "ok", order_id: data });
});

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}
