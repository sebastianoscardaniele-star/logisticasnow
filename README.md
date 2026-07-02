# Logística Sellers App

Aplicación simple para que cada seller vea sus órdenes, marque cuáles salen a entregar, envíe email automático al cliente y permita confirmación de entrega desde un link público.

## Stack

- Vite + React
- Supabase Auth + Database + Edge Functions
- Vercel
- Resend para emails transaccionales

## Funciones incluidas

- Login por seller.
- Panel rápido con Pendientes / En camino / Entregadas.
- Carga manual.
- Importación CSV.
- Edición y eliminación lógica de órdenes.
- Despacho masivo con botón “Sale a entregar”.
- Link público de tracking.
- Confirmación de entrega por cliente con últimos números de DNI.
- Base preparada para API mediante RPC `api_upsert_order` y Edge Function `api-orders`.
- **Panel de administración** (solo rol admin): alta de sellers y de usuarios (sellers y otros admins), edición de rol/seller asignado, reseteo de contraseña y baja de usuarios — todo desde la app, sin tocar SQL después del setup inicial.

## 1. Crear proyecto en Supabase

1. Entrá a Supabase y creá un proyecto.
2. Abrí SQL Editor.
3. Pegá y ejecutá el contenido de `supabase/schema.sql`.

### Crear el primer usuario administrador

Este es el único paso manual: hace falta un admin para poder crear todo lo demás (sellers y usuarios) desde el panel de la app.

1. Andá a **Authentication > Users** en Supabase y creá un usuario a mano (email + contraseña), o usá "Send invite".
2. Copiá su **User UID**.
3. En el SQL Editor, convertilo en admin:

```sql
insert into public.profiles (id, email, full_name, role)
values ('ID_DEL_USUARIO', 'admin@tudominio.com', 'Admin General', 'admin');
```

Con eso ya podés loguearte en la app como admin. Desde ahí, en la pestaña **Usuarios** (arriba a la derecha) vas a poder:

- Crear sellers (**Sellers → Nuevo seller**).
- Crear usuarios seller o admin (**Usuarios → Nuevo usuario**), asignándoles email, contraseña inicial y seller.
- Editar rol, seller asignado o resetear contraseña de cualquier usuario.
- Eliminar usuarios (excepto el que está logueado).

Esto último requiere que la Edge Function `admin-users` esté deployada (ver paso 5) porque crear/editar/borrar cuentas de Auth necesita la service role key, que nunca se expone al navegador.

## 2. Configurar variables locales

Copiá `.env.example` a `.env`:

```bash
cp .env.example .env
```

Completá:

```env
VITE_SUPABASE_URL=https://TU-PROYECTO.supabase.co
VITE_SUPABASE_ANON_KEY=TU_ANON_KEY
VITE_APP_URL=http://localhost:5173
```

## 3. Instalar y correr

```bash
npm install
npm run dev
```

## 4. Deploy en Vercel

1. Subí este proyecto a GitHub.
2. Importalo desde Vercel.
3. Agregá estas variables en Vercel:

```env
VITE_SUPABASE_URL=https://TU-PROYECTO.supabase.co
VITE_SUPABASE_ANON_KEY=TU_ANON_KEY
VITE_APP_URL=https://TU-APP.vercel.app
```

4. Deploy.

El archivo `vercel.json` ya incluye el rewrite necesario para que `/t/:token` (el link público de tracking) funcione correctamente en producción.

## 5. Edge Functions

Instalá Supabase CLI y vinculá el proyecto:

```bash
supabase login
supabase link --project-ref TU_PROJECT_REF
supabase functions deploy send-dispatch-email
supabase functions deploy api-orders
supabase functions deploy admin-users
```

Variables necesarias en Supabase:

```bash
supabase secrets set RESEND_API_KEY=TU_RESEND_KEY
supabase secrets set EMAIL_FROM="Logistica <no-reply@tudominio.com>"
supabase secrets set APP_URL="https://TU-APP.vercel.app"
```

La app igual funciona sin RESEND_API_KEY, pero el email queda registrado como `skipped`.

`send-dispatch-email` la llama el frontend (usuario logueado) cada vez que se despachan órdenes.
`api-orders` es para integraciones externas: no requiere login, se autentica con la `api_key` de cada seller (columna `sellers.api_key`, se genera sola al crear el seller).
`admin-users` la llama el panel de administración (solo accesible para usuarios con rol admin) para crear, editar o eliminar cuentas; usa la service role key del proyecto (ya disponible automáticamente en toda Edge Function, no hace falta configurarla a mano).

## 6. Formato CSV para importar

El CSV puede tener estos encabezados:

```csv
order_number,customer_email,customer_name,customer_lastname,dni,address,product,logistic_operator
1001,cliente@mail.com,Juan,Perez,12345678,"Av Siempre Viva 123",Notebook,Andreani
```

También reconoce algunos encabezados en español:

- `orden`
- `email`
- `nombre`
- `apellido`
- `DNI`
- `direccion`
- `producto`
- `operador`

## 7. API de órdenes

Ya incluida como Edge Function `api-orders`, con autenticación por API Key propia de cada seller (no requiere usuario de Supabase Auth).

Buscá la API Key del seller:

```sql
select id, name, api_key from public.sellers;
```

Llamada de ejemplo:

```bash
curl -X POST https://TU-PROYECTO.supabase.co/functions/v1/api-orders \
  -H "x-api-key: API_KEY_DEL_SELLER" \
  -H "Content-Type: application/json" \
  -d '{
    "order_number": "1001",
    "customer_email": "cliente@mail.com",
    "customer_name": "Juan",
    "customer_lastname": "Perez",
    "dni": "12345678",
    "address": "Av Siempre Viva 123",
    "product": "Notebook",
    "logistic_operator": "Andreani"
  }'
```

Si el `order_number` ya existe para ese seller, la orden se actualiza (upsert) en lugar de duplicarse.

## 8. Qué pedirle a Claude Code

Usá este prompt:

```txt
Tengo este proyecto Vite + React + Supabase para una app logística de sellers. Necesito que lo revises, mejores la seguridad de RLS, agregues una Edge Function api-orders con API Key por seller, mejores la UI manteniéndola simple y rápida, y prepares el deploy para Vercel. No agregues complejidad innecesaria: el flujo principal debe ser Orden recibida -> Seller tilda salida -> Email al cliente -> Cliente confirma entrega.
```
