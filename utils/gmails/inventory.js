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
 * Merge active `gmails` nodes and standby `gmail_inventory` accounts into one
 * deduplicated list sorted A-Z by email, preserving each record's source table
 * and 15 GB capacity usage.
 */
export function mergeAndSortGmails(gmailsRows = [], inventoryRows = []) {
  const mergedMap = new Map();

  for (const row of inventoryRows || []) {
    const email = String(row.email || row.name || '').trim();
    if (!email) continue;

    const key = email.toLowerCase();
    mergedMap.set(key, {
      id: row.id,
      uid: `inventory-${row.id ?? key}`,
      email,
      used_space: 0,
      capacity_gb: DEFAULT_CAPACITY_GB,
      last_login: row.last_login || null,
      created_at: row.created_at || null,
      sourceTable: 'inventory',
      is_used: Boolean(row.is_used),
    });
  }

  for (const row of gmailsRows || []) {
    const email = String(row.name || row.email || '').trim();
    if (!email) continue;

    const key = email.toLowerCase();
    const existing = mergedMap.get(key);
    const usedSpace = parseFloat(row.used_space) || 0;

    mergedMap.set(key, {
      id: row.id,
      uid: `gmails-${row.id ?? key}`,
      email,
      used_space: usedSpace,
      capacity_gb: DEFAULT_CAPACITY_GB,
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
