// Merchant descriptors are preserved in the original alert. Resolve explicit
// merchant aliases to a stored profile-specific rule, not an invented purchase.
// The exact key remains first so user-created overrides can take precedence.
export function normMerchant(value) {
  return String(value || '').trim().toUpperCase().replace(/\s+/g, ' ');
}
function canonicalMerchant(value) {
  const key = value.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  if (/^JERONIMO MARTINS(?: COL| COLOMBIA)?(?:\s|$)/.test(key)
      || /^MERCADO ARA\s*\(JERONIMO MARTINS\)$/.test(key)) return 'JERONIMO MARTINS COL';
  if (/^EDS PREMIUM(?:\s|$)/.test(key)) return 'EDS PREMIUM';
  if (/^(?:VALE\s+)?TRUVE$/.test(key)) return 'TRUVE';
  if (/^(?:DLO[\s*]+)?(?:GOOGLE[\s*]+)?SPOTIFY(?:\s+(?:M|MUSIC|PREMIUM))?$/.test(key)) return 'GOOGLE SPOTIFY MUSIC';
  if (/^TIENDAS?\s+D\s?1(?:\s|$)/.test(key)) return 'TIENDA D1';
  if (/^MERCADO\s*PAGO(?:\s|\*|\/|-|$)/.test(key)) return 'MERCADO PAGO';
  if (/^LONG\s*HANG\s+CC\s+PREMIUM(?:\s|$)/.test(key)) return 'LONG HANG CC PREMIUM';
  return null;
}

export function merchantLookupKeys(value, type = 'expense') {
  const exact = normMerchant(value);
  if (!exact) return [];
  // A refund, reversal or transfer received is not a purchase.
  const alias = type === 'expense' ? canonicalMerchant(exact) : null;
  return alias && alias !== exact ? [exact, alias] : [exact];
}

export function selectMerchantRule(rows, keys) {
  const exact = (rows || []).find(rule => rule.merchant_key === keys[0]);
  const canonical = keys.length > 1 && (rows || []).find(rule => rule.merchant_key === keys[1]);
  // A user-maintained descriptive exact rule wins. Automatically learned exact
  // categories without descriptions must not conceal the explicit alias rule.
  if (!canonical || exact?.note?.trim()) return exact || canonical || null;
  if (!exact) return canonical;
  // Preserve explicit reimbursement options from the exact rule.
  return {
    ...canonical,
    reimbursable: exact.reimbursable ?? canonical.reimbursable,
    reimburse_by: exact.reimburse_by ?? canonical.reimburse_by
  };
}
