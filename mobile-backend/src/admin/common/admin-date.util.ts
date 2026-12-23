export function resolveDateRange(queryObj: Record<string, any> = {}) {
  const range = String(queryObj.range || 'all').toLowerCase();
  const now = new Date();
  let from: Date | null = null;
  let to: Date | null = null;

  if (range === 'today') {
    from = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
    to = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
  } else if (range === 'week') {
    const diff = now.getDate() - now.getDay();
    from = new Date(now.getFullYear(), now.getMonth(), diff, 0, 0, 0, 0);
    to = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
  } else if (range === 'month') {
    from = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
    to = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
  } else if (range === 'year') {
    from = new Date(now.getFullYear(), 0, 1, 0, 0, 0, 0);
    to = new Date(now.getFullYear(), 11, 31, 23, 59, 59, 999);
  } else if (range === 'custom') {
    if (queryObj.from) {
      const f = new Date(queryObj.from);
      if (!Number.isNaN(f.getTime())) from = new Date(f.getFullYear(), f.getMonth(), f.getDate(), 0, 0, 0, 0);
    }
    if (queryObj.to) {
      const t = new Date(queryObj.to);
      if (!Number.isNaN(t.getTime())) to = new Date(t.getFullYear(), t.getMonth(), t.getDate(), 23, 59, 59, 999);
    }
  }
  return { range, from, to };
}

export function buildDateWhere(column: string, queryObj: Record<string, any> = {}, prefix = 'dt') {
  const { from, to } = resolveDateRange(queryObj);
  const clauses: string[] = [];
  const params: Record<string, any> = {};
  if (from) { clauses.push(`${column} >= @${prefix}From`); params[`${prefix}From`] = from; }
  if (to) { clauses.push(`${column} <= @${prefix}To`); params[`${prefix}To`] = to; }
  return { sql: clauses.length ? ` AND ${clauses.join(' AND ')}` : '', params };
}
