/* eslint-disable @typescript-eslint/no-require-imports -- Local Node.js runner. */
const { spawn } = require("node:child_process");
const { randomBytes, randomUUID } = require("node:crypto");
const { createServer } = require("node:http");

const WEB_PORT = 3100;
const API_PORT = 3101;
const WEB = `http://localhost:${WEB_PORT}`;
const webOrigins = [WEB, `http://127.0.0.1:${WEB_PORT}`];
const API = `http://localhost:${API_PORT}`;
const approvals = "/security-approval";
const checkoutPath = "/demo-kashier/session/";
const adminEmail = "demo@oday.local";
const adminPassword = "demo1234";
const adminToken = randomUUID();
const maxPassportBytes = 10 * 1024 * 1024;

const nationalities = [
  { id: "nat-jo", nationality: "JORDANIAN", name_ar: "الأردني", name_en: "Jordanian", price_24h: "75.00", price_72h: "50.00" },
  { id: "nat-ps", nationality: "PALESTINIAN", name_ar: "الفلسطيني", name_en: "Palestinian", price_24h: "450.00", price_72h: "300.00" },
];
const airlines = [
  { id: "air-ms", airline: "EGYPTAIR", name_ar: "مصر للطيران", name_en: "EgyptAir", price: "0.00" },
  { id: "air-qr", airline: "QATAR_AIRWAYS", name_ar: "الخطوط الجوية القطرية", name_en: "Qatar Airways", price: "12.50" },
  { id: "air-other", airline: "OTHER", name_ar: "أخرى", name_en: "Other", price: "0.00" },
];
const requests = new Map();
const attempts = new Map();
const sessions = new Map();

function checkoutResponse(token) {
  return { sessionUrl: API + checkoutPath + token, trackingToken: token };
}

function json(response, status, body) {
  response.writeHead(status, { "Content-Type": "application/json" });
  response.end(JSON.stringify(body));
}

function sendFile(response, file, filename) {
  response.writeHead(200, {
    "Content-Type": file.type,
    "Content-Length": file.bytes.length,
    "Content-Disposition": `attachment; filename="${filename}"`,
  });
  response.end(file.bytes);
}

async function readBody(request, origin, maxBytes) {
  const length = Number(request.headers["content-length"]);
  if (!Number.isSafeInteger(length) || length < 0 || length > maxBytes) {
    throw Object.assign(new Error("Invalid demo body size"), { status: 413 });
  }
  const chunks = [];
  for await (const chunk of request) chunks.push(chunk);
  return new Request(origin + request.url, {
    method: "POST",
    headers: { "Content-Type": request.headers["content-type"] ?? "" },
    body: Buffer.concat(chunks),
  });
}

async function createRequest(request, response) {
  const attempt = request.headers["idempotency-key"];
  if (typeof attempt !== "string" || !attempt) return json(response, 400, { message: "An attempt key is required" });
  const existing = attempts.get(attempt);
  if (existing) {
    request.resume();
    return json(response, 200, checkoutResponse(existing));
  }

  const form = await (await readBody(request, API, 2 * maxPassportBytes + 65536)).formData();
  const field = (name) => String(form.get(name) ?? "").trim();
  const passport = form.getAll("passport");
  const extraPassport = form.getAll("passport_extra");
  const nationality = nationalities.find((entry) => entry.nationality === field("nationality"));
  const airline = airlines.find((entry) => entry.airline === field("airline"));
  const service = field("service_type");
  if (!nationality || !airline || !["24h", "72h"].includes(service) ||
    !["full_name", "whatsapp", "departure_country", "departure_airport"].every(field) ||
    (airline.airline === "OTHER" && !field("custom_airline_name")) || field("agreed_to_policies") !== "true") {
    return json(response, 422, { message: "Complete the required demo fields" });
  }
  if (passport.length !== 1 || extraPassport.length > 1) {
    return json(response, 422, { message: "Attach one required document and at most one extra document" });
  }
  const documents = [...passport, ...extraPassport];
  if (documents.some(file => !(file instanceof File) || file.size === 0 ||
    !["image/jpeg", "image/png", "application/pdf"].includes(file.type))) {
    return json(response, 415, { message: "Attach supported sample documents" });
  }
  if (documents.some(file => file.size > maxPassportBytes)) {
    return json(response, 413, { message: "A sample document is too large" });
  }

  const amount = (Number(nationality[`price_${service}`]) + Number(airline.price)).toFixed(2);
  if (amount !== field("expected_amount") || field("expected_currency") !== "USD") {
    return json(response, 409, { code: "PRICE_CHANGED" });
  }

  const files = await Promise.all(documents.map(async file => ({
    type: file.type, bytes: Buffer.from(await file.arrayBuffer()),
  })));
  // The second check covers simultaneous uploads with the same key.
  const duplicate = attempts.get(attempt);
  if (duplicate) return json(response, 200, checkoutResponse(duplicate));

  const token = randomBytes(32).toString("base64url");
  const lang = field("lang") === "en" ? "en" : "ar";
  const id = `DEMO-${requests.size + 1}`;
  const row = {
    id,
    created_at: new Date().toISOString(),
    full_name: field("full_name"),
    whatsapp: field("whatsapp"),
    email: field("email") || null,
    nationality_label: nationality.name_ar,
    service_type: service,
    departure_country: field("departure_country"),
    departure_airport: field("departure_airport"),
    travel_date: field("travel_date") || null,
    airline_label: field("custom_airline_name") || airline.name_ar,
    flight_ticket_number: form.has("flight_ticket_number") ? field("flight_ticket_number") || null : undefined,
    notes: field("notes") || null,
    amount,
    currency: "USD",
    payment_status: "pending",
    has_passport: true,
    has_extra_passport: files.length === 2,
  };
  const entry = { row, files, lang };
  requests.set(id, entry);
  sessions.set(token, entry);
  attempts.set(attempt, token);
  json(response, 201, checkoutResponse(token));
}

function renderCheckout(response, token, entry, parentOrigin) {
  const ar = entry.lang === "ar";
  const copy = (arabic, english) => ar ? arabic : english;
  const title = copy("محاكاة الدفع عبر كاشير", "Kashier payment simulation");
  const returnUrl = `${parentOrigin ?? WEB}/${entry.lang}/airport-coordination/payment/${token}`;
  const nonce = randomBytes(16).toString("base64");
  const frameMessage = entry.row.payment_status === "pending"
    ? { message: "contentLoaded" }
    : { message: "urlRedirection", params: { redirectUrl: returnUrl, redirectMethod: "get" } };
  response.writeHead(200, {
    "Content-Type": "text/html; charset=utf-8",
    "Content-Security-Policy": `default-src 'none'; script-src 'nonce-${nonce}'; style-src 'unsafe-inline'; form-action 'self' ${webOrigins.join(" ")}; base-uri 'none'; frame-ancestors ${webOrigins.join(" ")}`,
    "Referrer-Policy": "same-origin",
  });
  response.end(`<!doctype html>
    <html lang="${entry.lang}" dir="${ar ? "rtl" : "ltr"}">
    <head>
      <meta charset="utf-8">
      <meta name="viewport" content="width=device-width, initial-scale=1">
      <title>${title}</title>
      <style>
        body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: #eff6ff; color: #0f172a; font: 16px/1.65 system-ui, sans-serif; }
        main { box-sizing: border-box; width: min(90vw, 29rem); border: 1px solid #dbeafe; border-radius: 22px; padding: 1.75rem; background: white; box-shadow: 0 12px 36px #1e3a8a12; }
        h1 { font-size: 1.55rem; line-height: 1.4; margin: 0 0 .5rem; }
        p { margin: .5rem 0 1rem; color: #334155; }
        bdi { font-size: 1.6rem; color: #075985; font-weight: 750; }
        form { display: grid; gap: .75rem; margin: 1.25rem 0; }
        button { cursor: pointer; border: 1px solid #cbd5e1; background: white; font: inherit; font-weight: 650; color: #0f172a; padding: .65rem; border-radius: 10px; }
        button:first-child { background: #0369a1; color: white; border-color: #0369a1; }
        a { color: #075985; }
      </style>
    </head>
    <body><main>
      <h1>${title}</h1>
      <p>${copy("اختر نتيجة للتجربة. لن يُخصم أي مبلغ.", "Choose a test result. No money will be charged.")}</p>
      <bdi dir="ltr">${entry.row.amount} ${entry.row.currency}</bdi>
      ${entry.row.payment_status === "pending" ? `<form method="post">
        <button name="result" value="paid">${copy("محاكاة دفع ناجح", "Simulate successful payment")}</button>
        <button name="result" value="failed">${copy("محاكاة دفع فاشل", "Simulate failed payment")}</button>
        ${parentOrigin ? `<input type="hidden" name="parent_origin" value="${parentOrigin}">` : ""}
      </form>` : ""}
      <p><a href="${returnUrl}"${parentOrigin ? ' target="_top"' : ""}>${copy("عرض حالة الطلب", "View request status")}</a></p>
    </main>${parentOrigin ? `<script nonce="${nonce}">window.parent.postMessage(${JSON.stringify(frameMessage)}, ${JSON.stringify(parentOrigin)});</script>` : ""}</body></html>`);
}

const server = createServer(async (request, response) => {
  response.setHeader("Cache-Control", "no-store");
  response.setHeader("X-Content-Type-Options", "nosniff");
  const { origin } = request.headers;
  if (origin && origin !== API && !webOrigins.includes(origin)) {
    return json(response, 403, { message: "This service is for the local demo" });
  }
  if (origin) {
    response.setHeader("Access-Control-Allow-Origin", origin);
    response.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    response.setHeader("Access-Control-Allow-Headers", "Authorization, Content-Type, Idempotency-Key");
    response.setHeader("Vary", "Origin");
  }
  if (request.method === "OPTIONS") {
    response.writeHead(204);
    return response.end();
  }

  const url = new URL(request.url, API);
  const path = url.pathname;
  const method = request.method;
  try {
    if (method === "POST" && path === "/auth/login") {
      const data = await (await readBody(request, API, 8192)).json();
      if (data.email !== adminEmail || data.password !== adminPassword) {
        return json(response, 401, { message: "بيانات دخول الحساب التجريبي غير صحيحة" });
      }
      return json(response, 200, { access_token: adminToken, adminData: { id: "demo", email: adminEmail, name: "أدمن التجربة" } });
    }
    if (method === "GET" && path === approvals + "/nationality-pricing") return json(response, 200, { data: nationalities });
    if (method === "GET" && path === approvals + "/airline-pricing") return json(response, 200, { data: airlines });
    if (method === "POST" && path === approvals + "/requests") return await createRequest(request, response);

    if (path.startsWith(checkoutPath)) {
      const token = path.slice(checkoutPath.length);
      const entry = sessions.get(token);
      if (!entry) return json(response, 404, { message: "Demo session not found" });
      if (method === "GET") {
        const referrer = request.headers.referer;
        const referrerOrigin = referrer && URL.canParse(referrer) ? new URL(referrer).origin : null;
        const parentOrigin = request.headers["sec-fetch-dest"] === "iframe" && webOrigins.includes(referrerOrigin) ? referrerOrigin : null;
        return renderCheckout(response, token, entry, parentOrigin);
      }
      if (method === "POST") {
        const form = await (await readBody(request, API, 8192)).formData();
        const result = form.get("result");
        if (!["paid", "failed"].includes(result)) return json(response, 422, { message: "Choose a simulation result" });
        if (entry.row.payment_status === "pending") entry.row.payment_status = result;
        const parentOrigin = form.get("parent_origin");
        if (webOrigins.includes(parentOrigin)) return renderCheckout(response, token, entry, parentOrigin);
        response.writeHead(303, { Location: `${WEB}/${entry.lang}/airport-coordination/payment/${token}` });
        return response.end();
      }
    }
    if (method === "GET" && path.startsWith(approvals + "/payments/")) {
      const entry = sessions.get(path.slice((approvals + "/payments/").length));
      return entry ? json(response, 200, { status: entry.row.payment_status }) : json(response, 404, { message: "Demo payment not found" });
    }
    if (method === "GET" && path.startsWith(approvals + "/admin/requests")) {
      if (request.headers.authorization !== `Bearer ${adminToken}`) return json(response, 401, { message: "Sign in to the demo dashboard" });
      if (path === approvals + "/admin/requests") {
        const limit = Math.max(1, Math.min(100, Number(url.searchParams.get("limit")) || 20));
        const page = Math.max(1, Number(url.searchParams.get("page")) || 1);
        const data = [...requests.values()].reverse().slice((page - 1) * limit, page * limit).map(({ row }) => row);
        return json(response, 200, { data, total: requests.size });
      }
      const passportPath = /\/admin\/requests\/(DEMO-\d+)\/passport$/.exec(path);
      const entry = passportPath && requests.get(passportPath[1]);
      const document = url.searchParams.get("document") ?? "1";
      const file = entry && ["1", "2"].includes(document) && entry.files[Number(document) - 1];
      if (file) {
        const extensions = { "image/jpeg": "jpg", "image/png": "png", "application/pdf": "pdf" };
        const suffix = document === "2" ? "-2" : "";
        return sendFile(response, file, `passport-${entry.row.id}${suffix}.${extensions[file.type]}`);
      }
    }
    json(response, 404, { message: "Demo route not found" });
  } catch (error) {
    json(response, error.status ?? 400, { message: "Invalid demo request" });
  }
});

server.on("error", (error) => {
  console.error(`Unable to start the local demo API at ${API}`, error.message);
  process.exitCode = 1;
});

server.listen(API_PORT, "127.0.0.1", () => {
  const web = spawn(process.execPath, [
    require.resolve("next/dist/bin/next"), "dev", "--hostname", "127.0.0.1", "--port", String(WEB_PORT),
  ], {
    stdio: "inherit",
    env: {
      ...process.env,
      NEXT_PUBLIC_SECURITY_APPROVAL_DEMO: "true",
      NEXT_PUBLIC_SECURITY_APPROVAL_API_BASE: API + approvals,
      NEXT_PUBLIC_AUTH_API_BASE: API + "/auth",
      NEXT_TELEMETRY_DISABLED: "1",
    },
  });
  console.log(`Demo form: ${WEB}/ar/airport-coordination`);
  console.log(`Demo dashboard: ${WEB}/admin/security-approvals`);
  web.on("exit", (code) => {
    server.close();
    process.exitCode = code ?? 0;
  });
  web.on("error", (error) => {
    console.error("Unable to launch Next.js for the local demo", error.message);
    server.close();
    process.exitCode = 1;
  });
  for (const signal of ["SIGINT", "SIGTERM"]) {
    process.once(signal, () => {
      web.kill();
      server.close();
    });
  }
});
