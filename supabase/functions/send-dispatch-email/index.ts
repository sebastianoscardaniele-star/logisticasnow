// Edge Function: send-dispatch-email
// Se invoca desde el frontend (usuario autenticado) por cada orden despachada.
// Usa el service role para leer la orden completa y actualizar email_status.
//
// Variables necesarias (supabase secrets set ...):
//   RESEND_API_KEY   (opcional: si falta, el email queda como "skipped")
//   EMAIL_FROM        ej: "Logistica <no-reply@tudominio.com>"
//   APP_URL           ej: "https://tu-app.vercel.app"
//   SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY (ya disponibles por defecto en Supabase)

import { createClient } from "npm:@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY");
const EMAIL_FROM = Deno.env.get("EMAIL_FROM") ?? "Logistica <no-reply@example.com>";
const APP_URL = Deno.env.get("APP_URL") ?? "http://localhost:5173";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    // Verifica que quien llama esté autenticado (usa el JWT del usuario, no el service role)
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return json({ error: "Falta Authorization header" }, 401);
    }

    const userClient = createClient(SUPABASE_URL, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: userData, error: userErr } = await userClient.auth.getUser();
    if (userErr || !userData?.user) {
      return json({ error: "No autorizado" }, 401);
    }

    const { order_id } = await req.json();
    if (!order_id) {
      return json({ error: "Falta order_id" }, 400);
    }

    const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);

    // Trae la orden usando el cliente del usuario para respetar RLS
    // (así un seller no puede pedir el email de una orden ajena)
    const { data: order, error: orderErr } = await userClient
      .from("orders")
      .select("*")
      .eq("id", order_id)
      .single();

    if (orderErr || !order) {
      return json({ error: "Orden no encontrada o sin permiso" }, 404);
    }

    if (!order.customer_email) {
      await admin.from("orders").update({ email_status: "skipped" }).eq("id", order_id);
      return json({ status: "skipped", reason: "Orden sin email de cliente" });
    }

    if (!RESEND_API_KEY) {
      await admin.from("orders").update({ email_status: "skipped" }).eq("id", order_id);
      return json({ status: "skipped", reason: "RESEND_API_KEY no configurada" });
    }

    const trackingUrl = `${APP_URL}/t/${order.tracking_token}`;
    const customerFullName = [order.customer_name, order.customer_lastname].filter(Boolean).join(" ") || "Cliente";

    const html = buildEmailHtml({
      customerFullName,
      orderNumber: order.order_number,
      product: order.product,
      logisticOperator: order.logistic_operator,
      trackingUrl,
    });

    const resendRes = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${RESEND_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: EMAIL_FROM,
        to: order.customer_email,
        subject: `Tu pedido #${order.order_number} salió a entregar`,
        html,
      }),
    });

    if (!resendRes.ok) {
      const errText = await resendRes.text();
      await admin.from("orders").update({ email_status: "failed" }).eq("id", order_id);
      return json({ status: "failed", reason: errText }, 502);
    }

    await admin.from("orders").update({ email_status: "sent" }).eq("id", order_id);
    return json({ status: "sent" });
  } catch (err) {
    return json({ error: String(err) }, 500);
  }
});

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function buildEmailHtml(opts: {
  customerFullName: string;
  orderNumber: string;
  product: string | null;
  logisticOperator: string | null;
  trackingUrl: string;
}) {
  const { customerFullName, orderNumber, product, logisticOperator, trackingUrl } = opts;
  return `
  <div style="font-family: Arial, sans-serif; max-width: 480px; margin: 0 auto; padding: 24px; color: #1a1a1a;">
    <h2 style="margin-bottom: 4px;">¡Tu pedido está en camino!</h2>
    <p style="color: #555;">Hola ${escapeHtml(customerFullName)},</p>
    <p style="color: #555;">
      Tu pedido <strong>#${escapeHtml(orderNumber)}</strong>${product ? ` (${escapeHtml(product)})` : ""}
      salió a entregar${logisticOperator ? ` con <strong>${escapeHtml(logisticOperator)}</strong>` : ""}.
    </p>
    <p style="margin: 24px 0;">
      <a href="${trackingUrl}" style="background:#1a1a1a;color:#fff;padding:12px 20px;border-radius:6px;text-decoration:none;display:inline-block;">
        Ver seguimiento y confirmar entrega
      </a>
    </p>
    <p style="color: #888; font-size: 13px;">
      Cuando recibas el pedido, ingresá a ese link y confirmá con los últimos 4 dígitos de tu DNI.
    </p>
  </div>`;
}

function escapeHtml(str: string) {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}
