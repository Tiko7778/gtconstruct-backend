const express = require('express');
const router = express.Router();
const store = require('../store');

// GET all materials (balance = inputQuantity - outputQuantity)
router.get('/', async (req, res) => {
  try {
    const rows = await store.getMaterials();
    res.json(rows);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// GET materials by location (for placement page)
router.get('/by-location', async (req, res) => {
  try {
    const location = (req.query.location != null ? String(req.query.location) : '').trim();
    const rows = await store.getMaterialsByLocation(location);
    res.json(rows);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// POST create material (accepts material_name, unit_of_measure, total_quantity from prompt)
router.post('/', async (req, res) => {
  const body = req.body || {};
  const name = body.name || body.material_name;
  const unit = body.unit != null ? body.unit : body.unit_of_measure;
  const totalQty = body.inputQuantity != null ? body.inputQuantity : body.total_quantity;
  if (!name || typeof name !== 'string' || name.trim() === '') {
    return res.status(400).json({ error: 'Name is required.' });
  }
  try {
    const row = await store.createMaterial({
      name: name.trim(),
      unit: (unit != null ? String(unit) : '').trim(),
      inputQuantity: Number(totalQty) || 0,
      inputDate: '',
      outputQuantity: 0,
      outputDate: '',
      location: body.location != null ? String(body.location).trim() : '',
    });
    res.status(201).json(row);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// PUT update material
router.put('/:id', async (req, res) => {
  const id = parseInt(req.params.id, 10);
  const { name, unit, inputQuantity, inputDate, outputQuantity, outputDate, location } = req.body || {};
  if (isNaN(id) || id < 1) return res.status(400).json({ error: 'Invalid ID.' });
  if (!name || typeof name !== 'string' || name.trim() === '') {
    return res.status(400).json({ error: 'Name is required.' });
  }
  try {
    const row = await store.updateMaterial(id, {
      name,
      unit,
      inputQuantity,
      inputDate,
      outputQuantity,
      outputDate,
      location,
    });
    if (!row) return res.status(404).json({ error: 'Material not found.' });
    res.json(row);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// DELETE material
router.delete('/:id', async (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (isNaN(id) || id < 1) return res.status(400).json({ error: 'Invalid ID.' });
  try {
    const deleted = await store.deleteMaterial(id);
    if (!deleted) return res.status(404).json({ error: 'Material not found.' });
    res.json({ success: true });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// POST material return (from placement: new IN only)
router.post('/:id/movements/return', async (req, res) => {
  const id = parseInt(req.params.id, 10);
  const q = Number(req.body && req.body.quantity);
  if (isNaN(id) || id < 1) return res.status(400).json({ error: 'Invalid ID.' });
  if (!q || q <= 0) return res.status(400).json({ error: 'Quantity must be greater than 0.' });
  try {
    const row = await store.addMaterialReturn(id, q);
    if (!row) return res.status(404).json({ error: 'Material not found.' });
    res.json(row);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// POST material movement (IN or OUT)
router.post('/:id/movements', async (req, res) => {
  const id = parseInt(req.params.id, 10);
  const { movement_type, quantity, movement_date, reference_number, notes, location } = req.body || {};
  if (isNaN(id) || id < 1) return res.status(400).json({ error: 'Invalid ID.' });
  const q = Number(quantity);
  if (!q || q <= 0) return res.status(400).json({ error: 'Quantity must be greater than 0.' });
  if (movement_type !== 'IN' && movement_type !== 'OUT') {
    return res.status(400).json({ error: 'movement_type must be IN or OUT.' });
  }
  if (movement_type === 'OUT' && (!location || typeof location !== 'string' || !location.trim())) {
    return res.status(400).json({ error: 'Location is required for outgoing movements.' });
  }
  try {
    const row = await store.addMaterialMovement(
      id,
      movement_type,
      q,
      movement_date,
      location,
      reference_number,
      notes
    );
    if (!row) return res.status(404).json({ error: 'Material not found.' });
    res.json(row);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

module.exports = router;
