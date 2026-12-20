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
