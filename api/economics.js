import { boundNumber, economicBounds, economics } from '../dist/model.js';

export function evaluateBatch(rows) {
  if (!Array.isArray(rows) || rows.length < 1 || rows.length > 100) {
    throw Error('Send an array of 1 to 100 scenarios.');
  }
  return rows.map((row, index) => {
    if (!row || typeof row !== 'object' || Array.isArray(row) ||
        Object.keys(row).some(key => !Object.hasOwn(economicBounds, key))) {
      throw Error(`Scenario ${index + 1} must contain only economics fields.`);
    }
    for (const [key, bounds] of Object.entries(economicBounds)) {
      if (typeof row[key] !== 'number') throw Error(`Scenario ${index + 1} needs numeric ${key}.`);
      try { boundNumber(key, row[key], bounds); }
      catch (error) { throw Error(`Scenario ${index + 1}: ${error.message}`); }
    }
    const result = economics(row);
    const meetsMargin = result.margin !== null && result.margin >= row.targetMargin;
    return { ...result, meetsMargin, ready: row.price > 0 && row.capacity > 0 && meetsMargin && result.capacityFits };
  });
}

export default function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Use POST.' });
  }
  if (req.headers['content-type']?.split(';')[0].trim().toLowerCase() !== 'application/json') {
    return res.status(415).json({ error: 'Use application/json.' });
  }
  try {
    return res.status(200).json({ scenarios: evaluateBatch(req.body) });
  } catch (error) {
    return res.status(400).json({ error: error.message });
  }
}
