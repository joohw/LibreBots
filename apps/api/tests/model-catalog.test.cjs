const { test } = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const { createModelCatalogRoutes } = require('../dist/services/model-catalog');
const { createSetupConnectionRoutes } = require('../dist/services/setup-connections');
const { configuredMagpieGateway } = require('../dist/services/runtimes/magpie');

test('full model catalog lists configured models and binds only the selected model', async (t) => {
  const gateway = configuredMagpieGateway();
  const rows = [
    { id: 'existing', name: 'My Codex', magpie_model_id: 'codex/model', magpie_gateway_url: gateway },
    { id: 'custom', name: 'Custom model', magpie_model_id: 'custom/model', magpie_gateway_url: gateway },
    { id: 'other-gateway', name: 'Other gateway', magpie_model_id: 'api/model', magpie_gateway_url: 'http://other.test' }
  ];
  let writes = 0;
  let unavailable = false;
  const models = [
    { id: 'codex/model', name: 'Codex model', providerId: 'codex' },
    { id: 'api/model', name: 'API model', providerId: 'api' },
    { id: 'gemini/model', name: 'Gemini model', providerId: 'gemini' }
  ];
  const magpie = { list: async () => {
    if (unavailable) throw Error('management unavailable');
    return { models, connections: [{ id: 'api', name: 'My API' }] };
  } };
  const pool = { async query(sql, params) {
    if (sql.startsWith('SELECT * FROM model_bindings')) return { rows };
    if (sql.startsWith('INSERT INTO model_bindings')) {
      writes++;
      const row = { id: 'created', name: params[0], magpie_model_id: params[1], magpie_gateway_url: params[2] };
      rows.push(row);
      return { rows: [row] };
    }
    throw Error('Unexpected query');
  } };
  const db = { getPool: () => pool };
  const app = express();
  app.use(express.json());
  app.use('/model-catalog', createModelCatalogRoutes(db, magpie));
  app.use('/connections', createSetupConnectionRoutes(db, magpie));
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}`;
  const catalog = () => fetch(base + '/model-catalog');
  const bind = (modelId) => fetch(base + '/connections/model', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ modelId })
  });

  await t.test('lists unbound models without creating bindings or duplicating saved models', async () => {
    const response = await catalog();
    const data = await response.json();
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    assert.equal(data.catalogUnavailable, false);
    assert.equal(data.options.length, 5);
    assert.equal(data.options.filter((option) => option.magpieModelId === 'codex/model').length, 1);
    assert.equal(data.options.find((option) => option.magpieModelId === 'codex/model').bindingId, 'existing');
    const apiModel = data.options.find((option) => option.id === 'model:api/model');
    assert.equal(apiModel.bindingId, undefined);
    assert.equal(apiModel.name, 'My API · API model');
    assert.ok(data.options.some((option) => option.bindingId === 'custom'));
    assert.equal(JSON.stringify(data).includes(gateway), false);
    assert.equal(writes, 0);
  });
  await t.test('selecting an unbound model creates one binding and subsequent selections reuse it', async () => {
    const response = await bind('api/model');
    assert.equal(response.status, 200);
    assert.equal((await response.json()).id, 'created');
    assert.equal(writes, 1);
    assert.equal(rows.at(-1).magpie_gateway_url, gateway);
    assert.equal((await (await bind('api/model')).json()).id, 'created');
    assert.equal(writes, 1);
    const data = await (await catalog()).json();
    assert.equal(data.options.find((option) => option.id === 'model:api/model').bindingId, 'created');
    assert.equal(data.options.length, 5);
  });
  await t.test('unknown selections cannot create bindings', async () => {
    assert.equal((await bind('unknown/model')).status, 400);
    assert.equal(writes, 1);
  });
  await t.test('management outage retains saved bindings and reports the incomplete catalog', async () => {
    unavailable = true;
    const response = await catalog();
    const data = await response.json();
    assert.equal(response.status, 200);
    assert.equal(data.catalogUnavailable, true);
    assert.equal(data.options.length, rows.length);
    assert.ok(data.options.every((option) => option.bindingId));
    assert.equal(writes, 1);
  });
});
