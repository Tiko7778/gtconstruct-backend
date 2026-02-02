const { pool } = require('./db');

// Return date as DD/MM/YYYY for API responses (database stores DATE as YYYY-MM-DD)
function toDateStr(val) {
  if (val == null || val === '') return '';
  const s = String(val).trim();
  if (!s) return '';
  const d = val instanceof Date ? val : new Date(s);
  if (isNaN(d.getTime())) return s;
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const year = d.getFullYear();
  return `${day}/${month}/${year}`;
}

// Convert DD/MM/YYYY or MM/DD/YYYY or YYYY-MM-DD from client to YYYY-MM-DD for database
function parseSlashToParts(s) {
  const m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!m) return null;
  const a = parseInt(m[1], 10);
  const b = parseInt(m[2], 10);
  const y = m[3];
  let day, month;
  if (a > 12) {
    day = a;
    month = b;
  } else if (b > 12) {
    day = b;
    month = a;
  } else {
    day = a;
    month = b;
  }
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return { year: y, month: String(month).padStart(2, '0'), day: String(day).padStart(2, '0') };
}

function toDBDate(val) {
  if (val == null || val === '') return null;
  const s = String(val).trim();
  if (!s) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const p = parseSlashToParts(s);
  if (p) return p.year + '-' + p.month + '-' + p.day;
  const d = new Date(s);
  if (isNaN(d.getTime())) return null;
  return d.toISOString().slice(0, 10);
}

function toItem(row) {
  const initialQuantity = Number(row.initial_quantity) ?? 0;
  const inputQuantity = Number(row.input_quantity) ?? 0;
  const outputQuantity = Number(row.output_quantity) ?? 0;
  // Remaining = SUM(IN transactions) - SUM(OUT transactions). IN and OUT come only from transactions.
  const remaining = initialQuantity + inputQuantity - outputQuantity;
  return {
    id: row.id,
    name: row.name || '',
    unit: row.unit || '',
    initialQuantity,
    inputQuantity,
    inputDate: toDateStr(row.input_date),
    outputQuantity,
    outputDate: toDateStr(row.output_date),
    location: row.location || '',
    balance: remaining,
  };
}

function toToolItem(row) {
  const base = toItem(row);
  base.status = row.status != null ? String(row.status) : 'available';
  base.notes = row.notes != null ? String(row.notes) : '';
  return base;
}

// Materials
async function getMaterials() {
  const [rows] = await pool.query(
    'SELECT id, name, unit, COALESCE(initial_quantity, 0) AS initial_quantity, input_quantity, input_date, output_quantity, output_date, location FROM materials ORDER BY name'
  );
  return rows.map(toItem);
}

async function createMaterial(data) {
  const name = (data.name || '').trim();
  const unit = (data.unit != null ? String(data.unit) : '').trim();
  const initialQuantity = Number(data.inputQuantity) || 0;
  const location = (data.location != null ? String(data.location) : '').trim();
  const [result] = await pool.query(
    'INSERT INTO materials (name, unit, initial_quantity, input_quantity, input_date, output_quantity, output_date, location) VALUES (?, ?, ?, 0, NULL, 0, NULL, ?)',
    [name, unit, initialQuantity, location]
  );
  const [rows] = await pool.query(
    'SELECT id, name, unit, COALESCE(initial_quantity, 0) AS initial_quantity, input_quantity, input_date, output_quantity, output_date, location FROM materials WHERE id = ?',
    [result.insertId]
  );
  return toItem(rows[0]);
}

async function updateMaterial(id, data) {
  const [prevRows] = await pool.query(
    'SELECT id, name, unit, initial_quantity, input_quantity, input_date, output_quantity, output_date, location FROM materials WHERE id = ?',
    [id]
  );
  if (!prevRows.length) return null;
  const prev = prevRows[0];
  const name = (data.name || '').trim();
  const unit = (data.unit != null ? String(data.unit) : '').trim();
  const initialQuantity = Number(data.inputQuantity) ?? Number(prev.initial_quantity) ?? 0;
  const inputDate = toDBDate(data.inputDate);
  const outputDate = toDBDate(data.outputDate);
  const location = (data.location != null ? String(data.location) : '').trim();
  await pool.query(
    'UPDATE materials SET name = ?, unit = ?, initial_quantity = ?, input_date = COALESCE(?, input_date), output_date = COALESCE(?, output_date), location = ? WHERE id = ?',
    [name, unit, initialQuantity, inputDate, outputDate, location, id]
  );
  const [rows] = await pool.query(
    'SELECT id, name, unit, COALESCE(initial_quantity, 0) AS initial_quantity, input_quantity, input_date, output_quantity, output_date, location FROM materials WHERE id = ?',
    [id]
  );
  return toItem(rows[0]);
}

async function deleteMaterial(id) {
  const [result] = await pool.query('DELETE FROM materials WHERE id = ?', [id]);
  return result.affectedRows > 0;
}

async function getMaterialsByLocation(locationParam) {
  const loc = (locationParam != null ? String(locationParam) : '').trim();
  if (!loc) return [];
  const [rows] = await pool.query(
    'SELECT id, name, unit, output_quantity, output_date FROM materials WHERE TRIM(location) = ? ORDER BY name',
    [loc]
  );
  return rows.map((r) => ({
    id: r.id,
    material_name: r.name || '',
    unit: r.unit || '',
    last_outgoing_quantity: r.output_quantity != null ? Number(r.output_quantity) : null,
    last_outgoing_date: toDateStr(r.output_date),
  }));
}

async function getToolsByLocation(locationParam) {
  const loc = (locationParam != null ? String(locationParam) : '').trim();
  if (!loc) return [];
  const [rows] = await pool.query(
    'SELECT name, unit, output_quantity, output_date FROM tools WHERE TRIM(location) = ? ORDER BY name',
    [loc]
  );
  return rows.map((r) => ({
    tool_name: r.name || '',
    unit: r.unit || '',
    last_outgoing_quantity: r.output_quantity != null ? Number(r.output_quantity) : null,
    last_outgoing_date: toDateStr(r.output_date),
  }));
}

async function addMaterialMovement(id, movementType, quantity, movementDate, location, referenceNumber, notes) {
  const [rows] = await pool.query(
    'SELECT id, name, unit, initial_quantity, input_quantity, input_date, output_quantity, output_date, location FROM materials WHERE id = ?',
    [id]
  );
  if (!rows.length) return null;
  const row = rows[0];
  const q = Number(quantity) || 0;
  if (q <= 0) return null;
  const movDate = toDBDate(movementDate);
  if (movementType === 'IN') {
    await pool.query(
      'UPDATE materials SET input_quantity = input_quantity + ?, input_date = COALESCE(?, input_date) WHERE id = ?',
      [q, movDate, id]
    );
  } else {
    const loc = location != null && String(location).trim() ? String(location).trim() : row.location || '';
    await pool.query(
      'UPDATE materials SET output_quantity = output_quantity + ?, output_date = COALESCE(?, output_date), location = ? WHERE id = ?',
      [q, movDate, loc, id]
    );
  }
  const [updated] = await pool.query(
    'SELECT id, name, unit, COALESCE(initial_quantity, 0) AS initial_quantity, input_quantity, input_date, output_quantity, output_date, location FROM materials WHERE id = ?',
    [id]
  );
  return toItem(updated[0]);
}

async function addMaterialReturn(id, quantity) {
  const q = Number(quantity) || 0;
  if (q <= 0) return null;
  const [rows] = await pool.query('SELECT id FROM materials WHERE id = ?', [id]);
  if (!rows.length) return null;
  await pool.query(
    'UPDATE materials SET input_quantity = COALESCE(input_quantity, 0) + ? WHERE id = ?',
    [q, id]
  );
  const [updated] = await pool.query(
    'SELECT id, name, unit, COALESCE(initial_quantity, 0) AS initial_quantity, input_quantity, input_date, output_quantity, output_date, location FROM materials WHERE id = ?',
    [id]
  );
  const item = toItem(updated[0]);
  item.sourceLocationQuantity = item.outputQuantity;
  return item;
}

// Tools
async function getTools() {
  const [rows] = await pool.query(
    'SELECT id, name, unit, COALESCE(initial_quantity, 0) AS initial_quantity, input_quantity, input_date, output_quantity, output_date, location, status, notes FROM tools ORDER BY name'
  );
  return rows.map(toToolItem);
}

async function createTool(data) {
  const name = (data.name || '').trim();
  const unit = (data.unit != null ? String(data.unit) : '').trim();
  const initialQuantity = Number(data.inputQuantity) || 0;
  const location = (data.location != null ? String(data.location) : '').trim();
  const status = (data.status != null ? String(data.status) : 'available').trim();
  const notes = (data.notes != null ? String(data.notes) : '').trim();
  const [result] = await pool.query(
    'INSERT INTO tools (name, unit, initial_quantity, input_quantity, input_date, output_quantity, output_date, location, status, notes) VALUES (?, ?, ?, 0, NULL, 0, NULL, ?, ?, ?)',
    [name, unit, initialQuantity, location, status, notes]
  );
  const [rows] = await pool.query(
    'SELECT id, name, unit, COALESCE(initial_quantity, 0) AS initial_quantity, input_quantity, input_date, output_quantity, output_date, location, status, notes FROM tools WHERE id = ?',
    [result.insertId]
  );
  return toToolItem(rows[0]);
}

async function updateTool(id, data) {
  const [prevRows] = await pool.query(
    'SELECT id, name, unit, initial_quantity, input_quantity, input_date, output_quantity, output_date, location, status, notes FROM tools WHERE id = ?',
    [id]
  );
  if (!prevRows.length) return null;
  const prev = prevRows[0];
  const name = (data.name || '').trim();
  const unit = (data.unit != null ? String(data.unit) : '').trim();
  const initialQuantity = Number(data.inputQuantity) ?? Number(prev.initial_quantity) ?? 0;
  const inputDate = toDBDate(data.inputDate);
  const outputDate = toDBDate(data.outputDate);
  const location = (data.location != null ? String(data.location) : '').trim();
  const status = data.status !== undefined ? String(data.status).trim() : (prev.status || 'available');
  const notes = data.notes !== undefined ? String(data.notes).trim() : (prev.notes || '');
  await pool.query(
    'UPDATE tools SET name = ?, unit = ?, initial_quantity = ?, input_date = COALESCE(?, input_date), output_date = COALESCE(?, output_date), location = ?, status = ?, notes = ? WHERE id = ?',
    [name, unit, initialQuantity, inputDate, outputDate, location, status, notes, id]
  );
  const [rows] = await pool.query(
    'SELECT id, name, unit, COALESCE(initial_quantity, 0) AS initial_quantity, input_quantity, input_date, output_quantity, output_date, location, status, notes FROM tools WHERE id = ?',
    [id]
  );
  return toToolItem(rows[0]);
}

async function deleteTool(id) {
  const [result] = await pool.query('DELETE FROM tools WHERE id = ?', [id]);
  return result.affectedRows > 0;
}

async function addToolMovement(id, movementType, quantity, movementDate, location, referenceNumber, notes) {
  const [rows] = await pool.query(
    'SELECT id, name, unit, initial_quantity, input_quantity, input_date, output_quantity, output_date, location, status, notes FROM tools WHERE id = ?',
    [id]
  );
  if (!rows.length) return null;
  const row = rows[0];
  const q = Number(quantity) || 0;
  if (q <= 0) return null;
  const movDate = toDBDate(movementDate);
  if (movementType === 'IN') {
    await pool.query(
      'UPDATE tools SET input_quantity = input_quantity + ?, input_date = COALESCE(?, input_date) WHERE id = ?',
      [q, movDate, id]
    );
  } else {
    const loc = location != null && String(location).trim() ? String(location).trim() : row.location || '';
    await pool.query(
      'UPDATE tools SET output_quantity = output_quantity + ?, output_date = COALESCE(?, output_date), location = ? WHERE id = ?',
      [q, movDate, loc, id]
    );
  }
  const [updated] = await pool.query(
    'SELECT id, name, unit, COALESCE(initial_quantity, 0) AS initial_quantity, input_quantity, input_date, output_quantity, output_date, location, status, notes FROM tools WHERE id = ?',
    [id]
  );
  return toToolItem(updated[0]);
}

module.exports = {
  getMaterials,
  getMaterialsByLocation,
  createMaterial,
  updateMaterial,
  deleteMaterial,
  addMaterialMovement,
  addMaterialReturn,
  getTools,
  getToolsByLocation,
  createTool,
  updateTool,
  deleteTool,
  addToolMovement,
};
