function splitCsvRows(text) {
  const rows = [];
  let row = [];
  let cell = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];
    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(cell);
      cell = "";
    } else if (ch === "\r" && next === "\n") {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
      i++;
    } else if (ch === "\n" || ch === "\r") {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += ch;
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim() !== ""));
}

const firstGoogleVal = (val) =>
  String(val || "")
    .split(":::")[0]
    .trim();

export function parseCsvContacts(text) {
  const clean = text.replace(/^\uFEFF/, "");
  const rows = splitCsvRows(clean);
  if (rows.length < 2) return [];

  const headers = rows[0].map((h) => h.trim().toLowerCase());
  const findIdx = (patterns) => headers.findIndex((h) => patterns.some((p) => p.test(h)));
  const findAllIdx = (patterns) =>
    headers.reduce((acc, h, idx) => (patterns.some((p) => p.test(h)) ? [...acc, idx] : acc), []);

  const nameIdx = findIdx([/^name$/, /^full\s*name$/, /^display\s*name$/]);
  const firstIdx = findIdx([/^given\s*name$/, /^first\s*name$/]);
  const lastIdx = findIdx([/^family\s*name$/, /^last\s*name$/]);
  const emailIdxs = findAllIdx([/e-?mail.*value/, /^e-?mail/, /^email\s*address/]);
  const phoneIdxs = findAllIdx([/phone.*value/, /mobile/, /^phone/, /^tel/]);
  const relIdx = findIdx([/^relation/, /^group/]);

  const contacts = [];
  for (let r = 1; r < rows.length; r++) {
    const cols = rows[r];
    let name = nameIdx >= 0 ? firstGoogleVal(cols[nameIdx]) : "";
    if (!name && (firstIdx >= 0 || lastIdx >= 0)) {
      name = [firstIdx >= 0 ? cols[firstIdx] : "", lastIdx >= 0 ? cols[lastIdx] : ""]
        .map((s) => String(s || "").trim())
        .filter(Boolean)
        .join(" ");
    }

    const email =
      emailIdxs.map((i) => firstGoogleVal(cols[i])).find((v) => v.includes("@")) || "";
    const phone =
      phoneIdxs.map((i) => firstGoogleVal(cols[i])).find((v) => /\d{4,}/.test(v)) || "";

    if (!name && email) name = email.split("@")[0];
    if (!name || (!phone && !email)) continue;

    let relation = relIdx >= 0 ? firstGoogleVal(cols[relIdx]) : "Directory";
    relation = relation.replace(/^\*\s*mycontacts\s*/i, "").trim() || "Directory";

    contacts.push({ name, phone, email, relation });
  }
  return contacts;
}

export function parseVcardContacts(text) {
  // Unfold RFC 6350 folded lines
  const unfolded = text.replace(/\r\n[ \t]/g, "").replace(/\n[ \t]/g, "");
  const cards = unfolded.split(/BEGIN:VCARD/i).slice(1);
  const contacts = [];

  for (const raw of cards) {
    const lines = raw.split(/\r?\n/);
    let name = "";
    let phone = "";
    let email = "";
    let relation = "Directory";

    for (const line of lines) {
      if (/^END:VCARD/i.test(line)) break;
      const colon = line.indexOf(":");
      if (colon < 0) continue;
      const key = line.slice(0, colon).toUpperCase();
      const val = line.slice(colon + 1).trim();
      if (!val) continue;

      if (key === "FN" || key.startsWith("FN;")) {
        name = val;
      } else if (!name && (key === "N" || key.startsWith("N;"))) {
        const parts = val.split(";").map((s) => s.trim()).filter(Boolean);
        name = parts.slice(0, 2).reverse().join(" ") || parts[0] || "";
      } else if (!phone && (key === "TEL" || key.startsWith("TEL;"))) {
        phone = val;
      } else if (!email && (key === "EMAIL" || key.startsWith("EMAIL;"))) {
        email = val;
      } else if (key === "CATEGORIES") {
        relation = val.split(",")[0].trim() || "Directory";
      }
    }

    if (!name && email) name = email.split("@")[0];
    if (name && (phone || email)) {
      contacts.push({ name, phone, email, relation });
    }
  }
  return contacts;
}

export async function parseContactFile(file) {
  const text = await file.text();
  if (/\.vcf$/i.test(file.name) || /BEGIN:VCARD/i.test(text)) {
    return { contacts: parseVcardContacts(text), source: "vCard" };
  }
  return { contacts: parseCsvContacts(text), source: "Email CSV" };
}

export const supportsContactPicker = () =>
  typeof navigator !== "undefined" &&
  "contacts" in navigator &&
  typeof navigator.contacts?.select === "function";

export async function pickDeviceContacts() {
  if (!supportsContactPicker()) {
    throw new Error("Device Contact Picker is only supported in mobile Chrome/Android browsers. Use CSV/vCard import on desktop.");
  }
  const picked = await navigator.contacts.select(["name", "email", "tel"], { multiple: true });
  return picked
    .map((c) => ({
      name: (c.name && c.name[0]) || (c.email && c.email[0]?.split("@")[0]) || "",
      phone: (c.tel && c.tel[0]) || "",
      email: (c.email && c.email[0]) || "",
      relation: "Device",
    }))
    .filter((c) => c.name && (c.phone || c.email));
}
