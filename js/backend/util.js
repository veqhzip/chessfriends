export const clone = v => v === undefined ? undefined : JSON.parse(JSON.stringify(v));

// Applique une clé « a.b.c » comme Firestore. Gère aussi arrayUnion du mode test.
export function deepSet(obj, key, value) {
  const parts = key.split('.');
  let o = obj;
  for (let i = 0; i < parts.length - 1; i++) {
    if (typeof o[parts[i]] !== 'object' || o[parts[i]] === null) o[parts[i]] = {};
    o = o[parts[i]];
  }
  const last = parts[parts.length - 1];
  if (value && value.__arrayUnion) {
    const arr = Array.isArray(o[last]) ? o[last] : [];
    for (const v of value.__arrayUnion) if (!arr.includes(v)) arr.push(v);
    o[last] = arr;
  } else o[last] = value;
}
