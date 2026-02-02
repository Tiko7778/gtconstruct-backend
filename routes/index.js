const express = require('express');
const router = express.Router();

const store = require('../store');

// Materials
router.get('/materials', async (req, res) => {
  const data = await store.getMaterials();
  res.json(data);
});

router.post('/materials', async (req, res) => {
  const item = await store.createMaterial(req.body);
  res.json(item);
});

router.put('/materials/:id', async (req, res) => {
  const item = await store.updateMaterial(req.params.id, req.body);
  res.json(item);
});

router.delete('/materials/:id', async (req, res) => {
  const ok = await store.deleteMaterial(req.params.id);
  res.json({ success: ok });
});

// Tools
router.get('/tools', async (req, res) => {
  const data = await store.getTools();
  res.json(data);
});

router.post('/tools', async (req, res) => {
  const item = await store.createTool(req.body);
  res.json(item);
});

module.exports = router;
