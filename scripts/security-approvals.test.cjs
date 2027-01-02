/* eslint-disable @typescript-eslint/no-require-imports -- Load the TS service using the existing test convention. */
const assert = require("node:assert/strict");
const test = require("node:test");
const fs = require("node:fs");
const ts = require("typescript");

require.extensions[".ts"] = (module, filename) => {
  const { outputText } = ts.transpileModule(fs.readFileSync(filename, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  });
  module._compile(outputText, filename);
};

const {
  listApprovalCatalog,
  saveApprovalCatalogEntry,
  deleteApprovalCatalogEntry,
  normalizeApprovalKey,
  SecurityApprovalServiceError,
  startApprovalCheckout,
  createApprovalPayment,
  getApprovalTokenFromReturnUrl,
  getApprovalPaymentStatus,
  listApprovalRequests,
  getApprovalPassport,
  approvalPassportIssue,
} = require("../lib/security-approval-service.ts");

function mockRequests(t, handler) {
  const previousWindow = globalThis.window;
  const previousStorage = globalThis.localStorage;
  globalThis.window = { dispatchEvent() {} };
  globalThis.localStorage = { getItem: () => "admin-token" };
  t.after(() => {
    globalThis.window = previousWindow;
    globalThis.localStorage = previousStorage;
  });

  const requests = [];
  t.mock.method(globalThis, "fetch", async (url, init) => {
    requests.push({ url: new URL(url), ...init });
    return handler(requests.at(-1));
  });
  return requests;
}

const jordan = {
  id: "nat/1", nationality: "JORDANIAN", name_ar: "الأردني", name_en: "Jordanian",
  price_24h: "100.50", price_72h: "75", is_deleted: false,
};
const egyptair = {
  id: "air-1", airline: "EGYPTAIR", name_ar: "مصر للطيران", name_en: "EgyptAir",
  price: "0", is_deleted: false,
};

test("a complete catalog excludes deleted and missing keys, and reads without admin credentials in the customer form", async (t) => {
  const requests = mockRequests(t, ({ url }) => Response.json({
    data: url.pathname.endsWith("nationality-pricing")
      ? [jordan, { nationality: "SYRIAN", is_deleted: true }]
      : [],
  }));

  const nationalities = await listApprovalCatalog("nationality");
  assert.deepEqual(nationalities, {
    managed: true,
    entries: [{ id: "nat/1", key: "jordanian", labelAr: "الأردني", labelEn: "Jordanian", prices: [100.5, 75] }],
  });
  assert.deepEqual(await listApprovalCatalog("airline"), { managed: true, entries: [] });
  assert.equal(requests[0].url.searchParams.get("view"), "catalog");
  assert.equal(requests[0].headers.has("Authorization"), false);
});

test("legacy arrays preserve configured choices, API rates and extra records for price editing", async (t) => {
  const requests = mockRequests(t, ({ url }) => Response.json(
    url.pathname.endsWith("nationality-pricing")
      ? [{ ...jordan, name_ar: undefined, name_en: undefined }, { ...jordan, id: "legacy-1", nationality: "IRAQ_DOCUMENT" }]
      : [
        { id: "legacy-2", airline: "QATAR_AIRWAYS", price: 10.5 },
        { id: "legacy-3", airline: "EGYPTAIR", price: "20" },
      ],
  ));

  const nationalities = await listApprovalCatalog("nationality", { admin: true });
  const airlines = await listApprovalCatalog("airline");
  assert.equal(nationalities.managed, false);
  assert.equal(airlines.managed, false);
  assert.equal(requests[0].headers.get("Authorization"), "Bearer admin-token");
  assert.equal(nationalities.entries.find((entry) => entry.key === "iraqi-document").labelAr, "وثيقة عراق");
  assert.deepEqual(nationalities.entries.find((entry) => entry.key === "iraqi-document").prices, [100.5, 75]);
  assert.deepEqual(nationalities.entries.find((entry) => entry.key === "libyan").prices, [75, 50]);
  assert.ok(nationalities.entries.some((entry) => entry.key === "jordanian"));
  assert.deepEqual(airlines.entries.find((entry) => entry.key === "qatar").prices, [10.5]);
  assert.deepEqual(airlines.entries.find((entry) => entry.key === "egyptair").prices, [0]);
});

test("both catalog resources create and patch localized records and accept an empty delete response", async (t) => {
  const requests = mockRequests(t, ({ url, method }) => {
    if (method === "DELETE") return new Response(null, { status: 204, headers: { "Content-Type": "application/json" } });
    return Response.json(url.pathname.includes("/nationality-pricing") ? jordan : egyptair);
  });

  const nationality = { id: null, key: "jordanian", labelAr: "الأردني", labelEn: "Jordanian", prices: [100.5, 75] };
  const airline = { id: null, key: "egyptair", labelAr: "مصر للطيران", labelEn: "EgyptAir", prices: [0] };

  for (const [kind, entry, recordId, apiFields] of [
    ["nationality", nationality, jordan.id, { nationality: "JORDANIAN", price_24h: "100.5", price_72h: "75" }],
    ["airline", airline, egyptair.id, { airline: "EGYPTAIR", price: "0" }],
  ]) {
    const created = await saveApprovalCatalogEntry(kind, entry, true);
    assert.equal(created.id, recordId);
    await saveApprovalCatalogEntry(kind, created, true);
    await deleteApprovalCatalogEntry(kind, recordId);
    const [post, patch, remove] = requests.slice(-3);
    const priceFields = { ...apiFields };
    delete priceFields[kind];
    const names = { name_ar: entry.labelAr, name_en: entry.labelEn };
    assert.equal(post.method, "POST");
    assert.deepEqual(JSON.parse(post.body), { ...apiFields, ...names });
    assert.equal(patch.method, "PATCH");
    assert.deepEqual(JSON.parse(patch.body), { ...priceFields, ...names });
    assert.equal(remove.method, "DELETE");
    assert.match(patch.url.pathname, new RegExp(`/${encodeURIComponent(recordId)}$`));
    assert.equal(remove.url.pathname, patch.url.pathname);
    for (const request of [post, patch, remove]) assert.equal(request.headers.get("Authorization"), "Bearer admin-token");
  }
});

test("price-only writes omit names, and errors keep their backend status and message", async (t) => {
  const requests = mockRequests(t, ({ method }) => method === "POST"
    ? Response.json({ id: "air-2", airline: "QATAR_AIRWAYS", price: "15" })
    : Response.json({ message: ["الرمز مستخدم"] }, { status: 409 }),
  );
  const entry = { id: null, key: "qatar", labelAr: "القطرية", labelEn: "Qatar Airways", prices: [15] };
  await saveApprovalCatalogEntry("airline", entry, false);
  assert.deepEqual(JSON.parse(requests[0].body), { airline: "QATAR_AIRWAYS", price: "15" });
  await assert.rejects(saveApprovalCatalogEntry("airline", { ...entry, id: "air-2" }, false),
    (error) => error instanceof SecurityApprovalServiceError && error.status === 409 && error.message === "الرمز مستخدم");
});

test("new keys are normalized consistently with existing aliases", () => {
  assert.equal(normalizeApprovalKey("  Air Côte d’Ivoire  "), "air-cote-d-ivoire");
  assert.equal(normalizeApprovalKey("Qatar Airways"), "qatar");
  assert.equal(normalizeApprovalKey("constructor"), "constructor");
});

const checkoutInput = {
  nationalityKey: "iraqi-document", airlineKey: "qatar", customAirlineName: "",
  flightTicketNumber: "0771234567890",
  serviceType: "24h", departureCountry: "Jordan", departureAirport: "AMM",
  travelDate: "", fullName: "Sample Applicant", whatsapp: "+96200000000",
  email: "", notes: "", lang: "en", expectedAmount: "110.75",
  passport: new File(["example"], "passport.pdf", { type: "application/pdf" }),
};
const sessionUrl = "https://payments.kashier.io/session/checkout-123?mode=test";
const trackingToken = "a".repeat(43);

test("checkout submits normalized choices and the passport as multipart, using the same retry key", async (t) => {
  const requests = mockRequests(t, () => Response.json({ sessionUrl }, { status: 201 }));
  assert.equal(await startApprovalCheckout(checkoutInput, "attempt-1"), sessionUrl);
  assert.equal(await startApprovalCheckout(checkoutInput, "attempt-1"), sessionUrl);
  for (const { url, headers, body, method, redirect } of requests) {
    assert.match(url.pathname, /\/requests$/);
    assert.equal(method, "POST");
    assert.equal(headers.get("Idempotency-Key"), "attempt-1");
    assert.equal(headers.get("Content-Type"), null);
    assert.equal(headers.get("Authorization"), null);
    assert.equal(redirect, "error");
    assert.equal(body.get("nationality"), "IRAQ_DOCUMENT");
    assert.equal(body.get("airline"), "QATAR_AIRWAYS");
    assert.equal(body.get("flight_ticket_number"), "0771234567890");
    assert.equal(body.get("service_type"), "24h");
    assert.equal(body.get("expected_amount"), "110.75");
    assert.equal(body.get("expected_currency"), "USD");
    assert.equal(body.get("agreed_to_policies"), "true");
    assert.equal(body.get("passport").type, "application/pdf");
    assert.equal(body.has("passport_extra"), false);
    assert.equal(body.has("email"), false);
    assert.equal(body.has("travel_date"), false);
  }
  const extraPassport = new File(["second document"], "second.png", { type: "image/png" });
  await startApprovalCheckout({ ...checkoutInput, flightTicketNumber: null, extraPassport }, "attempt-2");
  const body = requests.at(-1).body;
  assert.equal(body.get("flight_ticket_number"), "");
  assert.equal(await body.get("passport").text(), "example");
  assert.equal(await body.get("passport_extra").text(), "second document");
});

test("checkout preserves the session credential in the current Kashier URL format", async (t) => {
  const currentUrl = "https://payments.kashier.io/sessions/checkout-123#kcs_test_example";
  mockRequests(t, () => Response.json({ sessionUrl: currentUrl }, { status: 201 }));
  assert.equal(await startApprovalCheckout(checkoutInput, "attempt-1"), currentUrl);
});

test("embedded checkout accepts an optional server tracking reference without changing the hosted URL", async (t) => {
  const responses = [{ sessionUrl, trackingToken }, { sessionUrl }, { sessionUrl, trackingToken: "../status" }];
  mockRequests(t, () => Response.json(responses.shift()));
  assert.deepEqual(await createApprovalPayment(checkoutInput, "attempt-1"), { sessionUrl, trackingToken });
  assert.deepEqual(await createApprovalPayment(checkoutInput, "attempt-2"), { sessionUrl });
  assert.deepEqual(await createApprovalPayment(checkoutInput, "attempt-3"), { sessionUrl });
});

test("embedded checkout recovers only valid tracking tokens from known return URLs", () => {
  const preview = "https://preview.example";
  const path = `/ar/airport-coordination/payment/${trackingToken}`;
  assert.equal(getApprovalTokenFromReturnUrl(`${preview}${path}?paymentStatus=SUCCESS`, preview), trackingToken);
  assert.equal(getApprovalTokenFromReturnUrl(`https://www.odaytourism.com${path}`, preview), trackingToken);
  assert.equal(getApprovalTokenFromReturnUrl(path, preview), trackingToken);
  assert.equal(getApprovalTokenFromReturnUrl(`https://unrelated.example${path}`, preview), null);
  assert.equal(getApprovalTokenFromReturnUrl(`${preview}/ar/different/${trackingToken}`, preview), null);
  assert.equal(getApprovalTokenFromReturnUrl(`${preview}${path}/extra`, preview), null);
  assert.equal(getApprovalTokenFromReturnUrl(`${preview}/ar/airport-coordination/payment/short`, preview), null);
});

test("checkout rejects invalid hosted URLs, and distinguishes a changed quote from other conflicts", async (t) => {
  const responseUrls = [
    "http://payments.kashier.io/session/123",
    "https://payments.kashier.io.example.com/session/123",
    "https://user@payments.kashier.io/session/123",
    "https://payments.kashier.io/another-page",
    "https://payments.kashier.io/sessions/checkout-123",
    "https://payments.kashier.io/sessions/checkout-123#anything",
    "https://payments.kashier.io/sessions/checkout-123#kcs_test_",
    "http://localhost:3101/demo-kashier/session/dummy",
  ];
  const invalidUrlCount = responseUrls.length;
  mockRequests(t, () => responseUrls.length
    ? Response.json({ sessionUrl: responseUrls.shift() })
    : Response.json({ code: "PRICE_CHANGED" }, { status: 409 }));
  for (let index = 0; index < invalidUrlCount; index += 1) {
    await assert.rejects(startApprovalCheckout(checkoutInput, "attempt-1"), /checkout URL/);
  }
  await assert.rejects(startApprovalCheckout(checkoutInput, "attempt-1"),
    (error) => error.status === 409 && error.code === "PRICE_CHANGED");
});

test("public status accepts only recognized backend states and rejects malformed references before fetching", async (t) => {
  const results = ["pending", "paid", "SUCCESS"];
  const requests = mockRequests(t, () => Response.json({ status: results.shift() }));
  assert.equal(await getApprovalPaymentStatus(trackingToken), "pending");
  assert.equal(await getApprovalPaymentStatus(trackingToken), "paid");
  await assert.rejects(getApprovalPaymentStatus(trackingToken), /payment status/);
  await assert.rejects(getApprovalPaymentStatus("bad?status=paid"), /reference/);
  assert.equal(requests.length, 3);
  assert.match(requests[0].url.pathname, new RegExp(`/payments/${trackingToken}$`));
  assert.equal(requests[0].headers.has("Authorization"), false);
});

test("requests and private passport downloads use admin authorization and reject unsupported documents", async (t) => {
  const requests = mockRequests(t, ({ url }) => {
    if (url.pathname.endsWith("/requests")) return Response.json({ data: [], total: 0 });
    if (url.pathname.includes("unsafe")) return new Response("<html></html>", { headers: { "Content-Type": "text/html" } });
    if (url.searchParams.get("document") === "2") return new Response("second file", { headers: { "Content-Type": "image/png" } });
    return new Response("sample PDF", { headers: { "Content-Type": "application/pdf" } });
  });
  assert.deepEqual(await listApprovalRequests(2), { data: [], total: 0 });
  assert.equal((await getApprovalPassport("request/1")).type, "application/pdf");
  const secondFile = await getApprovalPassport("request/1", undefined, 2);
  assert.equal(secondFile.type, "image/png");
  assert.equal(await secondFile.text(), "second file");
  await assert.rejects(getApprovalPassport("unsafe"), /passport/);
  assert.equal(requests[0].url.search, "?page=2&limit=20");
  assert.match(requests[1].url.pathname, /\/request%2F1\/passport$/);
  assert.equal(requests[1].url.search, "");
  assert.equal(requests[2].url.search, "?document=2");
  for (const { headers, redirect, cache } of requests) {
    assert.equal(headers.get("Authorization"), "Bearer admin-token");
    assert.equal(redirect, "error");
    assert.equal(cache, "no-store");
  }
});

test("passport validation accepts only nonempty supported files up to 10 MiB", () => {
  assert.equal(approvalPassportIssue(null), "missing");
  assert.equal(approvalPassportIssue(new File([], "empty.pdf", { type: "application/pdf" })), "missing");
  assert.equal(approvalPassportIssue(new File(["x"], "file.svg", { type: "image/svg+xml" })), "type");
  assert.equal(approvalPassportIssue({ type: "image/jpeg", size: 10 * 1024 * 1024 + 1 }), "size");
  assert.equal(approvalPassportIssue(checkoutInput.passport), null);
});
