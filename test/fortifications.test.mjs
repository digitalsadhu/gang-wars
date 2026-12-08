import test from 'node:test';
import assert from 'node:assert/strict';
import { getInfluenceBreakdown, getInfluenceTotals } from '../public/js/influence.mjs';

const influence = { id: 'influence', markerType: 'influence', influenceLevel: 2, faction: 'Static Dominion', districtId: 3 };
const fortifications = { id: 'fort', markerType: 'racket', title: 'Fortifications', faction: 'Static Dominion', districtId: 3 };

test('Fortifications raises Static Dominion influence in Trade Hub from two to three', () => {
  // Given two base influence and friendly Fortifications in Trade Hub
  const markers = [influence, fortifications];
  // When the displayed value and faction total are calculated
  const value = getInfluenceBreakdown(influence, markers);
  const totals = getInfluenceTotals(markers);
  // Then both include the bonus without changing the stored base
  assert.deepEqual(value, { base: 2, fortifications: 1, total: 3 });
  assert.equal(totals.factions[1].rows[2].level, 3);
  assert.equal(totals.factions[1].total, 3);
  assert.equal(influence.influenceLevel, 2);
});

test('Fortifications cannot raise influence above four', () => {
  // Given a faction already has four base influence
  const marker = { ...influence, influenceLevel: 4 };
  // When matching Fortifications grants its bonus
  const result = getInfluenceBreakdown(marker, [marker, fortifications]);
  // Then influence stays at four
  assert.deepEqual(result, { base: 4, fortifications: 1, total: 4 });
});

test('enemy Fortifications does not grant influence', () => {
  // Given Fortifications belongs to an opposing faction in the same district
  const enemy = { ...fortifications, faction: 'Ashfall Covenant' };
  // When Static Dominion influence is calculated
  const result = getInfluenceBreakdown(influence, [influence, enemy]);
  // Then its influence remains at the base value
  assert.equal(result.total, 2);
  assert.equal(result.fortifications, 0);
});

test('Fortifications in a different district does not grant influence', () => {
  // Given friendly Fortifications is assigned to another district
  const elsewhere = { ...fortifications, districtId: 1 };
  // When influence in Trade Hub is calculated
  const result = getInfluenceBreakdown(influence, [influence, elsewhere]);
  // Then its influence remains at the base value
  assert.equal(result.total, 2);
});

test('other racket types do not grant the Fortifications bonus', () => {
  // Given the faction has a Stronghold in the district
  const racket = { ...fortifications, title: 'Stronghold' };
  // When its influence is calculated
  const result = getInfluenceBreakdown(influence, [influence, racket]);
  // Then the Stronghold does not grant an automatic bonus
  assert.equal(result.total, 2);
});

test('multiple Fortifications entries grant only one bonus', () => {
  // Given duplicate friendly Fortifications markers in the same district
  const duplicate = { ...fortifications, id: 'second-fort' };
  // When influence is calculated
  const result = getInfluenceBreakdown(influence, [influence, fortifications, duplicate]);
  // Then the district receives only one extra influence
  assert.equal(result.total, 3);
});

test('removing Fortifications restores the base influence', () => {
  // Given influence previously benefited from friendly Fortifications
  assert.equal(getInfluenceBreakdown(influence, [influence, fortifications]).total, 3);
  // When the Fortifications marker is removed
  const result = getInfluenceBreakdown(influence, [influence]);
  // Then the unchanged base value is displayed again
  assert.deepEqual(result, { base: 2, fortifications: 0, total: 2 });
});

test('unassigned Fortifications is flagged and grants no guessed bonus', () => {
  // Given friendly Fortifications without a district assignment
  const unassigned = { ...fortifications, districtId: undefined };
  // When campaign totals are calculated
  const result = getInfluenceTotals([influence, unassigned]);
  // Then its faction keeps the base subtotal and receives an actionable issue
  assert.equal(result.factions[1].total, 2);
  assert.equal(result.factions[1].incomplete, true);
  assert.match(result.issues[0].message, /Fortifications grants no bonus until assigned/);
});

test('Fortifications without an influence marker does not create influence', () => {
  // Given only a Fortifications racket in Trade Hub
  const markers = [fortifications];
  // When faction totals are calculated
  const result = getInfluenceTotals(markers);
  // Then no base influence entry is invented
  assert.equal(result.factions[1].total, 0);
});

test('Fortifications raises an explicitly recorded zero influence to one', () => {
  // Given an assigned marker explicitly records zero base influence
  const marker = { ...influence, influenceLevel: 0 };
  // When matching Fortifications is present
  const result = getInfluenceBreakdown(marker, [marker, fortifications]);
  // Then its influence is one
  assert.equal(result.total, 1);
});

test('legacy infrastructure markers still grant the Fortifications bonus', () => {
  // Given Fortifications stored using the older infrastructure marker type
  const legacy = { ...fortifications, markerType: 'infrastructure' };
  // When influence is calculated
  const result = getInfluenceBreakdown(influence, [influence, legacy]);
  // Then the assigned legacy racket grants its bonus
  assert.equal(result.total, 3);
});
