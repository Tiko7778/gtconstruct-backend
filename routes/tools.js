const express = require('express');
const router = express.Router();
const store = require('../store');

// GET all tools (balance = inputQuantity - outputQuantity)
router.get('/', async (req, res) => {
  try {
    const rows = await store.getTools();
    res.json(rows);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// GET tools by location (for placement page)
router.get('/by-location', async (req, res) => {
  try {
    const location = (req.query.location != null ? String(req.query.location) : '').trim();
    const rows = await store.getToolsByLocation(location);
    res.json(rows);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// POST create tool (accepts tool_name, unit_of_measure, total_quantity, status, notes from prompt)
router.post('/', async (req, res) => {
  const body = req.body || {};
  const name = body.name || body.tool_name;
  const unit = body.unit != null ? body.unit : body.unit_of_measure;
  const totalQty = body.inputQuantity != null ? body.inputQuantity : body.total_quantity;
  if (!name || typeof name !== 'string' || name.trim() === '') {
    return res.status(400).json({ error: 'Name is required.' });
  }
  try {
    const row = await store.createTool({
      name: name.trim(),
      unit: (unit != null ? String(unit) : '').trim(),
      inputQuantity: Number(totalQty) || 0,
      inputDate: '',
      outputQuantity: 0,
      outputDate: '',
      location: body.location != null ? String(body.location).trim() : '',
      status: body.status != null ? String(body.status).trim() : 'available',
      notes: body.notes != null ? String(body.notes).trim() : '',
    });
    res.status(201).json(row);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// PUT update tool (accepts status, notes)
router.put('/:id', async (req, res) => {
  const id = parseInt(req.params.id, 10);
  const { name, unit, inputQuantity, inputDate, outputQuantity, outputDate, location, status, notes } = req.body || {};
  if (isNaN(id) || id < 1) return res.status(400).json({ error: 'Invalid ID.' });
  if (!name || typeof name !== 'string' || name.trim() === '') {
    return res.status(400).json({ error: 'Name is required.' });
  }
  try {
    const row = await store.updateTool(id, {
      name,
      unit,
      inputQuantity,
      inputDate,
      outputQuantity,
      outputDate,
      location,
      status: status != null ? String(status).trim() : undefined,
      notes: notes != null ? String(notes).trim() : undefined,
    });
    if (!row) return res.status(404).json({ error: 'Tool not found.' });
    res.json(row);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// DELETE tool
router.delete('/:id', async (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (isNaN(id) || id < 1) return res.status(400).json({ error: 'Invalid ID.' });
  try {
    const deleted = await store.deleteTool(id);
    if (!deleted) return res.status(404).json({ error: 'Tool not found.' });
    res.json({ success: true });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// POST tool incoming movement
router.post('/:id/movements/incoming', async (req, res) => {
  const id = parseInt(req.params.id, 10);
  const { quantity, movement_date, reference_number, notes } = req.body || {};
  if (isNaN(id) || id < 1) return res.status(400).json({ error: 'Invalid ID.' });
  const q = Number(quantity);
  if (!q || q <= 0) return res.status(400).json({ error: 'Quantity must be greater than 0.' });
  try {
    const row = await store.addToolMovement(id, 'IN', q, movement_date, null, reference_number, notes);
    if (!row) return res.status(404).json({ error: 'Tool not found.' });
    res.json(row);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// POST tool outgoing movement (location required)
router.post('/:id/movements/outgoing', async (req, res) => {
  const id = parseInt(req.params.id, 10);
  const { quantity, movement_date, location, notes } = req.body || {};
  if (isNaN(id) || id < 1) return res.status(400).json({ error: 'Invalid ID.' });
  const q = Number(quantity);
  if (!q || q <= 0) return res.status(400).json({ error: 'Quantity must be greater than 0.' });
  if (!location || typeof location !== 'string' || !location.trim()) {
    return res.status(400).json({ error: 'Location is required for outgoing movements.' });
  }
  try {
    const row = await store.addToolMovement(id, 'OUT', q, movement_date, location.trim(), null, notes);
    if (!row) return res.status(404).json({ error: 'Tool not found.' });
    res.json(row);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

module.exports = router;
