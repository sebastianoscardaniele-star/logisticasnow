// Edge Function: admin-users
// Permite a un usuario con rol "admin" administrar cuentas (crear, editar, resetear
// contraseña, eliminar). Requiere service role porque auth.users no es accesible
// desde el cliente. Solo la llama el frontend (usuario admin autenticado).
//
// Body JSON: { "action": "create" | "update" | "delete", ...params }
//
//  create: { email, password, full_name, role, seller_id }
//  update: { profile_id, full_name, role, seller_id, new_password? }
//  delete: { profile_id }

import { createClient } from "npm:@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return json({ error: "Falta Authorization header" }, 401);

    // Cliente con el JWT del usuario que llama, para verificar que sea admin
    const userClient = createClient(SUPABASE_URL, ANON_KEY, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: userData, error: userErr } = await userClient.auth.getUser();
    if (userErr || !userData?.user) return json({ error: "No autorizado" }, 401);

    const { data: callerProfile, error: profileErr } = await userClient
      .from("profiles")
      .select("role")
      .eq("id", userData.user.id)
      .single();

    if (profileErr || callerProfile?.role !== "admin") {
      return json({ error: "Requiere rol admin" }, 403);
    }

    const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);
    const body = await req.json();
    const { action } = body;

    if (action === "create") {
      const { email, password, full_name, role, seller_id } = body;
      if (!email || !password) return json({ error: "email y password son requeridos" }, 400);
      if (role === "seller" && !seller_id) {
        return json({ error: "Un usuario seller necesita seller_id" }, 400);
      }

      const { data: created, error: createErr } = await admin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: { full_name },
      });
      if (createErr) return json({ error: createErr.message }, 400);

      const { error: insertErr } = await admin.from("profiles").insert({
        id: created.user.id,
        email,
        full_name: full_name || null,
        role: role || "seller",
        seller_id: role === "admin" ? null : seller_id,
      });
      if (insertErr) {
        // rollback del usuario de auth si falla la creación del perfil
        await admin.auth.admin.deleteUser(created.user.id);
        return json({ error: insertErr.message }, 400);
      }

      return json({ status: "ok", user_id: created.user.id });
    }

    if (action === "update") {
      const { profile_id, full_name, role, seller_id, new_password } = body;
      if (!profile_id) return json({ error: "Falta profile_id" }, 400);
      if (role === "seller" && !seller_id) {
        return json({ error: "Un usuario seller necesita seller_id" }, 400);
      }

      if (new_password) {
        const { error: pwErr } = await admin.auth.admin.updateUserById(profile_id, {
          password: new_password,
        });
        if (pwErr) return json({ error: pwErr.message }, 400);
      }

      const { error: updateErr } = await admin
        .from("profiles")
        .update({
          full_name: full_name ?? null,
          role,
          seller_id: role === "admin" ? null : seller_id,
        })
        .eq("id", profile_id);

      if (updateErr) return json({ error: updateErr.message }, 400);
      return json({ status: "ok" });
    }

    if (action === "delete") {
      const { profile_id } = body;
      if (!profile_id) return json({ error: "Falta profile_id" }, 400);
      if (profile_id === userData.user.id) {
        return json({ error: "No podés eliminar tu propio usuario" }, 400);
      }
      const { error: delErr } = await admin.auth.admin.deleteUser(profile_id);
      if (delErr) return json({ error: delErr.message }, 400);
      return json({ status: "ok" });
    }

    return json({ error: "Acción inválida" }, 400);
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
