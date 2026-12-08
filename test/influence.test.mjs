import test from 'node:test';
import assert from 'node:assert/strict';
import { getInfluenceTotals, validateInfluence } from '../public/js/influence.mjs';

const faction = 'The Undergrid Syndicate';
const influence = (overrides = {}) => ({
  id: 'one', markerType: 'influence', influenceLevel: 3, districtId: 1, faction, ...overrides
});

test('sums districts separately for each faction and includes zero influence districts', () => {
  // Given influence in two districts and another faction in a shared district
  const markers = [influence(), influence({ id: 'two', districtId: 3, influenceLevel: 4 }),
    influence({ id: 'three', faction: 'Static Dominion', influenceLevel: 2 })];
  // When campaign influence is totalled
  const result = getInfluenceTotals(markers);
  // Then every district appears and each faction receives only its own influence
  assert.equal(result.factions[0].total, 7);
  assert.equal(result.factions[0].rows.length, 9);
  assert.equal(result.factions[0].rows[1].level, 0);
  assert.equal(result.factions[1].total, 2);
  assert.equal(result.factions[2].total, 0);
  assert.equal(result.issues.length, 0);
});

test('flags existing unassigned markers without guessing their districts', () => {
  // Given an older influence marker without a district
  const marker = { id: 'old', title: 'Influence Level 4', faction, x: 2000, y: 1800 };
  // When the totals are calculated
  const result = getInfluenceTotals([marker]);
  // Then it remains an issue rather than contributing an invented assignment
  assert.equal(result.factions[0].total, 0);
  assert.equal(result.factions[0].incomplete, true);
  assert.match(result.issues[0].message, /District not assigned/);
});

test('excludes conflicting duplicate entries instead of inflating a faction total', () => {
  // Given two markers for one faction and district and a valid marker elsewhere
  const markers = [influence(), influence({ id: 'two', influenceLevel: 4 }),
    influence({ id: 'three', districtId: 2, influenceLevel: 1 })];
  // When the totals are calculated
  const result = getInfluenceTotals(markers);
  // Then the conflicting district is flagged and only the valid district contributes
  assert.equal(result.factions[0].total, 1);
  assert.equal(result.factions[0].incomplete, true);
  assert.equal(result.factions[0].rows[0].conflict, true);
  assert.equal(result.issues.length, 2);
});

test('ignores gangs and rackets without influence bonuses when calculating influence', () => {
  // Given a gang and a racket sharing a faction with an influence marker
  const markers = [influence(), { title: 'Safe House', faction, districtId: 1 }, { title: 'William', faction }];
  // When totals are calculated
  const result = getInfluenceTotals(markers);
  // Then only the influence marker contributes
  assert.equal(result.factions[0].total, 3);
  assert.equal(result.issues.length, 0);
});

test('counts assigned legacy Power Level markers', () => {
  // Given a legacy marker with an assigned district
  const marker = { id: 'old', title: 'Power Level 2', faction, districtId: 1 };
  // When totals are calculated
  const result = getInfluenceTotals([marker]);
  // Then its legacy level contributes normally
  assert.equal(result.factions[0].total, 2);
  assert.equal(result.issues.length, 0);
});

test('flags out of range influence instead of adding it to the total', () => {
  // Given a marker with an invalid influence value
  const marker = influence({ influenceLevel: 8 });
  // When totals are calculated
  const result = getInfluenceTotals([marker]);
  // Then the faction subtotal excludes the invalid entry
  assert.equal(result.factions[0].total, 0);
  assert.equal(result.factions[0].incomplete, true);
  assert.match(result.issues[0].message, /0 to 4/);
});

test('rejects a second influence entry for the same faction and district', () => {
  // Given an existing faction district assignment
  const markers = [influence()];
  // When a second marker targets that same assignment
  const error = validateInfluence(influence({ id: 'two' }), markers);
  // Then saving is rejected with an actionable explanation
  assert.match(error, /already has influence/);
});

test('allows updating the existing marker without treating it as a duplicate', () => {
  // Given an existing influence marker
  const markers = [influence()];
  // When its own influence is updated
  const error = validateInfluence(influence({ influenceLevel: 4 }), markers, 'one');
  // Then the assignment remains valid
  assert.equal(error, null);
});

test('requires a known district when saving influence', () => {
  // Given a marker referencing a district that does not exist
  const marker = influence({ districtId: 99 });
  // When it is validated for saving
  const error = validateInfluence(marker, []);
  // Then a district must be selected
  assert.match(error, /Select a district/);
});

test('allows separate factions to hold influence in the same district', () => {
  // Given one faction already has influence in a district
  const markers = [influence()];
  // When another faction claims influence in that district
  const error = validateInfluence(influence({ id: 'two', faction: 'Static Dominion' }), markers);
  // Then both assignments are valid
  assert.equal(error, null);
});

test('accepts zero as a valid influence level', () => {
  // Given an assigned marker with no influence
  const marker = influence({ influenceLevel: 0 });
  // When it is validated and totalled
  const error = validateInfluence(marker, []);
  const result = getInfluenceTotals([marker]);
  // Then zero is accepted without a data issue
  assert.equal(error, null);
  assert.equal(result.factions[0].total, 0);
  assert.equal(result.issues.length, 0);
});
