/* Validasi struktur config simulasi. Sengaja tanpa dependensi dan tanpa React,
   supaya bisa di-import tanpa menarik kode template. Mengembalikan alasan kegagalan
   (string) atau null bila config layak dirender. */

type Obj = Record<string, unknown>;

const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
const isStr = (v: unknown): v is string => typeof v === "string";
const isArr = (v: unknown): v is unknown[] => Array.isArray(v);

const TAGS = ["vulnerable", "weak", "secure"];
const OUTCOMES = ["exploited", "bypassed", "neutralized"];

// Memeriksa semua hasil (variant x payload) lewat `perResult` bila diberikan.
function checkBase(c: unknown, perResult?: (r: Obj, where: string) => string | null): string | null {
  if (!isObj(c)) return "config bukan objek";

  if (!isArr(c.payloads) || c.payloads.length === 0) return "payloads kosong atau bukan array";
  const payloadIds = new Set<string>();
  for (let i = 0; i < c.payloads.length; i++) {
    const p = c.payloads[i];
    if (!isObj(p) || !isStr(p.id) || !isStr(p.raw) || !isStr(p.explains)) {
      return `payloads[${i}] harus punya id, raw, explains (string)`;
    }
    if (payloadIds.has(p.id)) return `payloads[${i}].id "${p.id}" kembar`;
    payloadIds.add(p.id);
  }

  if (!isArr(c.variants) || c.variants.length === 0) return "variants kosong atau bukan array";
  const variantIds = new Set<string>();
  for (let i = 0; i < c.variants.length; i++) {
    const v = c.variants[i];
    const at = `variants[${i}]`;
    if (!isObj(v)) return `${at} bukan objek`;
    if (!isStr(v.id) || !isStr(v.label) || !isStr(v.code) || !isStr(v.explanation)) {
      return `${at} harus punya id, label, code, explanation (string)`;
    }
    if (variantIds.has(v.id)) return `${at}.id "${v.id}" kembar`;
    variantIds.add(v.id);
    if (!isStr(v.tag) || !TAGS.includes(v.tag)) return `${at}.tag harus salah satu dari ${TAGS.join(", ")}`;
    if (!isObj(v.results)) return `${at}.results harus objek`;
    for (const key of Object.keys(v.results)) {
      const r = v.results[key];
      if (r == null) continue;
      const where = `${at}.results.${key}`;
      if (!isObj(r) || !isStr(r.outcome) || !OUTCOMES.includes(r.outcome) || !isStr(r.reason)) {
        return `${where} harus punya outcome yang valid dan reason (string)`;
      }
      if (perResult) {
        const problem = perResult(r, where);
        if (problem) return problem;
      }
    }
  }

  if (c.tour !== undefined) {
    if (!isArr(c.tour)) return "tour harus array";
    for (let i = 0; i < c.tour.length; i++) {
      const s = c.tour[i];
      if (!isObj(s) || !isStr(s.variant) || !isStr(s.caption)) return `tour[${i}] harus punya variant dan caption`;
    }
  }
  if (c.rules !== undefined) {
    if (!isArr(c.rules)) return "rules harus array";
    for (let i = 0; i < c.rules.length; i++) {
      const r = c.rules[i];
      if (!isObj(r) || !isStr(r.title) || !isStr(r.text) || !isStr(r.proof)) {
        return `rules[${i}] harus punya title, text, proof`;
      }
    }
  }
  return null;
}

function checkStages(c: unknown): string | null {
  const stages = (c as Obj).stages;
  if (!isArr(stages) || stages.length < 2) return "stages harus array berisi minimal 2 tahap";
  for (let i = 0; i < stages.length; i++) {
    const s = stages[i];
    if (!isObj(s) || !isStr(s.id) || !isStr(s.label)) return `stages[${i}] harus punya id dan label`;
  }
  return null;
}

/* ---------------- per template ---------------- */

export function validatePipeline(c: unknown): string | null {
  return checkBase(c) ?? checkStages(c);
}

export function validateLogFile(c: unknown): string | null {
  return checkBase(c, (r, where) => {
    if (!isArr(r.lines)) return `${where}.lines harus array`;
    for (let i = 0; i < r.lines.length; i++) {
      const l = r.lines[i];
      if (!isObj(l) || !isArr(l.parts) || !l.parts.every((p) => isObj(p) && isStr(p.t))) {
        return `${where}.lines[${i}].parts harus array berisi {t, src}`;
      }
    }
    if (r.viewer !== undefined && (!isObj(r.viewer) || !isStr(r.viewer.text) || !isStr(r.viewer.mode))) {
      return `${where}.viewer harus punya mode dan text`;
    }
    return null;
  });
}

export function validateEntropy(c: unknown): string | null {
  return checkBase(c, (r, where) => {
    if (r.tape !== undefined && (!isObj(r.tape) || !isArr(r.tape.seen) || !isStr(r.tape.got))) {
      return `${where}.tape harus punya seen (array) dan got (string)`;
    }
    return null;
  });
}

export function validateDepTree(c: unknown): string | null {
  const base = checkBase(c) ?? checkStages(c);
  if (base) return base;
  const tree = (c as Obj).tree;
  if (!isObj(tree) || !isArr(tree.nodes) || tree.nodes.length === 0) return "tree.nodes kosong atau bukan array";
  const ids = new Set<string>();
  let roots = 0;
  for (let i = 0; i < tree.nodes.length; i++) {
    const n = tree.nodes[i];
    if (!isObj(n) || !isStr(n.id) || !isStr(n.label) || !(n.parent === null || isStr(n.parent))) {
      return `tree.nodes[${i}] harus punya id, label, dan parent (string atau null)`;
    }
    if (ids.has(n.id)) return `tree.nodes[${i}].id "${n.id}" kembar`;
    ids.add(n.id);
    if (n.parent === null) roots++;
  }
  if (roots !== 1) return `tree harus punya tepat satu akar (parent: null), ditemukan ${roots}`;
  for (const n of tree.nodes as Obj[]) {
    if (n.parent !== null && !ids.has(n.parent as string)) {
      return `node "${n.id as string}" menunjuk parent "${n.parent as string}" yang tidak ada`;
    }
  }
  return null;
}

export function validateBoundary(c: unknown): string | null {
  const o = c as Obj;
  const base = checkBase(c, (r, where) => {
    if (r.dump !== undefined && (!isObj(r.dump) || !isArr(r.dump.rows) || !isStr(r.dump.note))) {
      return `${where}.dump harus punya rows (array) dan note (string)`;
    }
    if (r.steps !== undefined && !isArr(r.steps)) return `${where}.steps harus array`;
    return null;
  });
  if (base) return base;
  if (!isArr(o.guards)) return "guards harus array";
  for (let i = 0; i < o.guards.length; i++) {
    const g = o.guards[i];
    if (!isObj(g) || !isStr(g.id) || !isStr(g.label)) return `guards[${i}] harus punya id dan label`;
  }
  const variants = o.variants as Obj[];
  for (let i = 0; i < variants.length; i++) {
    const g = variants[i].guards;
    if (!isArr(g) || !g.every(isStr)) return `variants[${i}].guards harus array berisi string`;
  }
  return null;
}

export function validateFault(c: unknown): string | null {
  return checkBase(c, (r, where) => {
    const need = (key: string, ok: boolean) => (ok ? null : `${where}.${key} tidak lengkap`);
    const d = r.decision;
    if (d !== undefined && !(isObj(d) && isArr(d.nodes))) return need("decision", false);
    const l = r.ledger;
    if (l !== undefined && !(isObj(l) && isArr(l.rows))) return need("ledger", false);
    const rs = r.response;
    if (rs !== undefined && !(isObj(rs) && isArr(rs.lines) && isArr(rs.learned))) return need("response", false);
    const h = r.health;
    if (h !== undefined && !(isObj(h) && isArr(h.timeline))) return need("health", false);
    const e = r.exposure;
    if (e !== undefined && !(isObj(e) && isArr(e.lines))) return need("exposure", false);
    const s = r.session;
    if (s !== undefined && !(isObj(s) && isArr(s.steps))) return need("session", false);
    const cm = r.compare;
    if (cm !== undefined && !(isObj(cm) && isArr(cm.rows))) return need("compare", false);
    const nw = r.network;
    if (nw !== undefined && !(isObj(nw) && isObj(nw.gate) && isStr(nw.url))) return need("network", false);
    return null;
  });
}
