const DEFAULT_CAPACITY_GB = 15;

function pickMostRecentLogin(firstDate, secondDate) {
  if (!firstDate) return secondDate || null;
  if (!secondDate) return firstDate;
  const firstTime = new Date(firstDate).getTime();
  const secondTime = new Date(secondDate).getTime();
  if (Number.isNaN(firstTime)) return secondDate;
  if (Number.isNaN(secondTime)) return firstDate;
  return secondTime > firstTime ? secondDate : firstDate;
}

function parsePositiveCapacity(val) {
  const num = parseFloat(val);
  return Number.isFinite(num) && num > 0 ? num : null;
}

function parseNonNegativeSpace(val) {
  if (val === undefined || val === null || val === '') return null;
  const num = parseFloat(val);
  return Number.isFinite(num) && num >= 0 ? num : null;
}

/**
 * Compare two strings alphabetically with natural numeric ordering (A-Z).
 */
export function compareEmailsAsc(a, b) {
  return String(a || '').localeCompare(String(b || ''), undefined, {
    numeric: true,
    sensitivity: 'base',
  });
}

/**
 * Merge active `gmails` nodes, standby `gmail_inventory` accounts, and custom
 * `gmail_capacities` overrides into one deduplicated list sorted A-Z by email.
 */
export function mergeAndSortGmails(
  gmailsRows = [],
  inventoryRows = [],
  capacityRows = []
) {
  const capacityMap = new Map();
  for (const row of capacityRows || []) {
    const email = String(row.email || row.name || '').trim().toLowerCase();
    if (!email) continue;
    capacityMap.set(email, {
      used_space: parseNonNegativeSpace(row.used_space),
      capacity_gb: parsePositiveCapacity(row.capacity_gb),
    });
  }

  const mergedMap = new Map();

  for (const row of inventoryRows || []) {
    const email = String(row.email || row.name || '').trim();
    if (!email) continue;

    const key = email.toLowerCase();
    const cap = capacityMap.get(key);
    const usedSpace = cap?.used_space ?? 0;
    const capacityGB = cap?.capacity_gb ?? DEFAULT_CAPACITY_GB;

    mergedMap.set(key, {
      id: row.id,
      uid: `inventory-${row.id ?? key}`,
      email,
      used_space: usedSpace,
      capacity_gb: capacityGB,
      last_login: row.last_login || null,
      created_at: row.created_at || null,
      sourceTable: 'inventory',
      is_used: Boolean(row.is_used) || usedSpace > 0,
    });
  }

  for (const row of gmailsRows || []) {
    const email = String(row.name || row.email || '').trim();
    if (!email) continue;

    const key = email.toLowerCase();
    const existing = mergedMap.get(key);
    const cap = capacityMap.get(key);
    const rowUsedSpace = parseNonNegativeSpace(row.used_space);
    const usedSpace = rowUsedSpace ?? cap?.used_space ?? 0;
    const capacityGB =
      parsePositiveCapacity(row.capacity_gb) ??
      cap?.capacity_gb ??
      DEFAULT_CAPACITY_GB;

    mergedMap.set(key, {
      id: row.id,
      uid: `gmails-${row.id ?? key}`,
      email,
      used_space: usedSpace,
      capacity_gb: capacityGB,
      last_login: pickMostRecentLogin(existing?.last_login, row.last_login),
      created_at: row.created_at || existing?.created_at || null,
      sourceTable: 'gmails',
      is_used: true,
    });
  }

  return Array.from(mergedMap.values()).sort((a, b) =>
    compareEmailsAsc(a.email, b.email)
  );
}
