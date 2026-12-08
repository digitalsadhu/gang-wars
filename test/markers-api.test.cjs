const test = require('node:test');
const assert = require('node:assert/strict');

process.env.ADMIN_USER = 'test-admin';
process.env.ADMIN_PASS = 'test-password';
const create = require('../netlify/functions/markers.js').handler;
const update = require('../netlify/functions/markers-id.js').handler;
const cookie = `auth=${Buffer.from('test-admin:test-password').toString('base64')}`;
const faction = 'The Undergrid Syndicate';
const influence = (overrides = {}) => ({
  x: 2000, y: 1800, title: 'Influence Level 3', markerType: 'influence',
  influenceLevel: 3, districtId: 1, faction, ...overrides
});
const event = (httpMethod, payload, id = 'existing') => ({
  httpMethod, headers: { cookie }, path: `/api/markers/${id}`, body: JSON.stringify(payload)
});

function mockStorage(t, initial, writeStatus = 200) {
  let stored = structuredClone(initial);
  t.mock.method(console, 'log', () => {});
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (options.method === 'PUT') {
      if (writeStatus === 200) stored = JSON.parse(options.body).markers;
      return new Response('{}', { status: writeStatus });
    }
    return new Response(JSON.stringify({ record: { markers: stored } }));
  });
  return () => stored;
}

test('creating influence persists its district, level, and marker type', async t => {
  // Given empty campaign storage
  const stored = mockStorage(t, []);
  // When an assigned influence marker is created
  const response = await create(event('POST', influence()));
  // Then its influence fields survive persistence
  assert.equal(response.statusCode, 201);
  assert.equal(stored()[0].districtId, 1);
  assert.equal(stored()[0].influenceLevel, 3);
  assert.equal(stored()[0].markerType, 'influence');
});

test('creating influence without a district leaves campaign storage unchanged', async t => {
  // Given empty campaign storage
  const stored = mockStorage(t, []);
  // When a client omits the required district
  const response = await create(event('POST', influence({ districtId: undefined })));
  // Then the API rejects the request without saving
  assert.equal(response.statusCode, 400);
  assert.match(JSON.parse(response.body).error, /Select a district/);
  assert.deepEqual(stored(), []);
});

test('creating duplicate district influence is rejected by the API', async t => {
  // Given a faction already has influence in the district
  const stored = mockStorage(t, [{ ...influence(), id: 'existing' }]);
  // When another marker is created for the same assignment
  const response = await create(event('POST', influence()));
  // Then the existing marker is preserved without a duplicate
  assert.equal(response.statusCode, 400);
  assert.equal(stored().length, 1);
});

test('an existing legacy marker can be assigned a district', async t => {
  // Given a legacy marker with no explicit influence fields or district
  const stored = mockStorage(t, [{ id: 'existing', title: 'Influence Level 4', faction }]);
  // When an admin confirms its district
  const response = await update(event('PUT', influence({ influenceLevel: 4, title: 'Influence Level 4', districtId: 3 })));
  // Then the same marker retains its identity and gains the assignment
  assert.equal(response.statusCode, 200);
  assert.equal(stored()[0].id, 'existing');
  assert.equal(stored()[0].districtId, 3);
  assert.equal(stored()[0].influenceLevel, 4);
});

test('moving influence into another assigned district is rejected without overwriting it', async t => {
  // Given the faction has influence in two districts
  const stored = mockStorage(t, [{ ...influence(), id: 'existing' }, { ...influence({ districtId: 2 }), id: 'other' }]);
  // When one marker is reassigned to the occupied district
  const response = await update(event('PUT', { districtId: 2 }));
  // Then the update fails and its original district is kept
  assert.equal(response.statusCode, 400);
  assert.equal(stored()[0].districtId, 1);
});

test('invalid influence updates are rejected even when the form is bypassed', async t => {
  // Given an assigned marker in storage
  const stored = mockStorage(t, [{ ...influence(), id: 'existing' }]);
  // When a client sends an out of range influence value
  const response = await update(event('PUT', { influenceLevel: 5 }));
  // Then the valid stored value is preserved
  assert.equal(response.statusCode, 400);
  assert.equal(stored()[0].influenceLevel, 3);
});

test('storage failures are reported instead of claiming an update succeeded', async t => {
  // Given campaign storage rejects writes
  const stored = mockStorage(t, [{ ...influence(), id: 'existing' }], 503);
  // When the influence value is updated
  const response = await update(event('PUT', { influenceLevel: 4 }));
  // Then the API reports failure and storage still has the old value
  assert.equal(response.statusCode, 500);
  assert.equal(stored()[0].influenceLevel, 3);
});

test('creating a gang still works without influence fields', async t => {
  // Given empty campaign storage
  const stored = mockStorage(t, []);
  // When an ordinary gang is added
  const response = await create(event('POST', { x: 10, y: 20, title: 'William', faction }));
  // Then the gang is saved without requiring a district
  assert.equal(response.statusCode, 201);
  assert.equal(stored()[0].title, 'William');
  assert.equal(stored()[0].districtId, undefined);
});

test('creating Fortifications saves its district without changing the base influence', async t => {
  // Given a faction has two base influence in the district
  const stored = mockStorage(t, [{ ...influence({ influenceLevel: 2 }), id: 'existing' }]);
  // When matching Fortifications is created
  const response = await create(event('POST', { title: 'Fortifications', markerType: 'racket', districtId: 1, faction, x: 20, y: 30 }));
  // Then the racket assignment is saved and the stored base stays at two
  assert.equal(response.statusCode, 201);
  assert.equal(stored()[1].districtId, 1);
  assert.equal(stored()[1].markerType, 'racket');
  assert.equal(stored()[0].influenceLevel, 2);
});

test('Fortifications cannot be saved without a district', async t => {
  // Given empty campaign storage
  const stored = mockStorage(t, []);
  // When a client tries to save unassigned Fortifications
  const response = await create(event('POST', { title: 'Fortifications', markerType: 'racket', faction }));
  // Then the assignment is required by the API as well as the form
  assert.equal(response.statusCode, 400);
  assert.match(JSON.parse(response.body).error, /Select a district/);
  assert.deepEqual(stored(), []);
});

test('legacy Fortifications can be assigned a district through an update', async t => {
  // Given an older racket without a district
  const stored = mockStorage(t, [{ id: 'existing', title: 'Fortifications', faction }]);
  // When its district is confirmed
  const response = await update(event('PUT', { districtId: 3, markerType: 'racket' }));
  // Then the racket retains its identity and gains the assignment
  assert.equal(response.statusCode, 200);
  assert.equal(stored()[0].districtId, 3);
  assert.equal(stored()[0].id, 'existing');
});

test('a second Stronghold is rejected even when the existing Stronghold is legacy data', async t => {
  // Given a faction already owns a legacy Stronghold
  const stored = mockStorage(t, [{ id: 'existing', title: 'Stronghold', faction }]);
  // When a second Stronghold is created in another district
  const response = await create(event('POST', { title: 'Stronghold', markerType: 'racket', faction, districtId: 2 }));
  // Then the API enforces one Stronghold across the whole faction
  assert.equal(response.statusCode, 400);
  assert.match(JSON.parse(response.body).error, /Only one is allowed/);
  assert.equal(stored().length, 1);
});

test('changing another racket to a second Stronghold is rejected', async t => {
  // Given a faction already owns a Stronghold and a Safe House
  const stored = mockStorage(t, [{ id: 'stronghold', title: 'Stronghold', markerType: 'racket', faction, districtId: 1 },
    { id: 'existing', title: 'Safe House', markerType: 'racket', faction, districtId: 2 }]);
  // When the Safe House is changed into another Stronghold
  const response = await update(event('PUT', { title: 'Stronghold' }));
  // Then the original racket is preserved
  assert.equal(response.statusCode, 400);
  assert.equal(stored()[1].title, 'Safe House');
});

test('editing a faction’s existing Stronghold is allowed', async t => {
  // Given a faction owns a single Stronghold
  const stored = mockStorage(t, [{ id: 'existing', title: 'Stronghold', markerType: 'racket', faction, districtId: 1 }]);
  // When its district is updated
  const response = await update(event('PUT', { districtId: 2 }));
  // Then the same Stronghold is updated without a false duplicate error
  assert.equal(response.statusCode, 200);
  assert.equal(stored()[0].districtId, 2);
});

test('each faction may own its own Stronghold', async t => {
  // Given Undergrid already owns a Stronghold
  const stored = mockStorage(t, [{ id: 'existing', title: 'Stronghold', markerType: 'racket', faction, districtId: 1 }]);
  // When Static Dominion creates its own Stronghold
  const response = await create(event('POST', { title: 'Stronghold', markerType: 'racket', faction: 'Static Dominion', districtId: 1 }));
  // Then both factions retain a Stronghold
  assert.equal(response.statusCode, 201);
  assert.equal(stored().length, 2);
});
