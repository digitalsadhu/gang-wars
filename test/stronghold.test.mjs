import test from 'node:test';
import assert from 'node:assert/strict';
import { getInfluenceBreakdown, getInfluenceTotals } from '../public/js/influence.mjs';

const faction = 'Static Dominion';
const influence = { id: 'influence', markerType: 'influence', influenceLevel: 4, faction, districtId: 3 };
const stronghold = { id: 'stronghold', markerType: 'racket', title: 'Stronghold', faction, districtId: 3 };

test('a Stronghold adds three to its faction total separately from district influence', () => {
  // Given four influence and a Stronghold in Trade Hub
  const markers = [influence, stronghold];
  // When faction influence is totalled
  const result = getInfluenceTotals(markers).factions[1];
  // Then the faction gains three while the district remains capped at four
  assert.equal(result.districtTotal, 4);
  assert.equal(result.strongholdBonus, 3);
  assert.equal(result.total, 7);
  assert.equal(result.rows[2].level, 4);
  assert.equal(getInfluenceBreakdown(influence, markers).total, 4);
});

test('a Stronghold bonus belongs only to its owning faction', () => {
  // Given Static Dominion owns the only Stronghold
  const markers = [stronghold];
  // When all faction totals are calculated
  const result = getInfluenceTotals(markers);
  // Then only Static Dominion receives the bonus
  assert.equal(result.factions[0].total, 0);
  assert.equal(result.factions[1].total, 3);
  assert.equal(result.factions[2].total, 0);
});

test('a faction without a Stronghold receives no Stronghold bonus', () => {
  // Given district influence with no Stronghold
  const markers = [influence];
  // When faction influence is totalled
  const result = getInfluenceTotals(markers).factions[1];
  // Then its total contains only district influence
  assert.equal(result.strongholdBonus, 0);
  assert.equal(result.total, result.districtTotal);
});

test('Stronghold and Fortifications bonuses contribute at their respective levels', () => {
  // Given two base influence, friendly Fortifications, and a Stronghold
  const marker = { ...influence, influenceLevel: 2 };
  const fortifications = { id: 'fortifications', markerType: 'racket', title: 'Fortifications', faction, districtId: 3 };
  // When faction influence is totalled
  const result = getInfluenceTotals([marker, fortifications, stronghold]).factions[1];
  // Then Fortifications raises district influence to three and Stronghold raises the faction total to six
  assert.equal(result.districtTotal, 3);
  assert.equal(result.strongholdBonus, 3);
  assert.equal(result.total, 6);
});

test('existing Strongholds without district assignments still grant the faction bonus', () => {
  // Given an older Stronghold marker identifies its faction but has no district
  const legacy = { id: 'legacy', title: 'Stronghold', faction };
  // When faction influence is totalled
  const result = getInfluenceTotals([legacy]).factions[1];
  // Then the faction-wide bonus does not require an invented district assignment
  assert.equal(result.strongholdBonus, 3);
  assert.equal(result.total, 3);
  assert.equal(result.incomplete, false);
});

test('a Stronghold bonus is retained when district influence is incomplete', () => {
  // Given a Stronghold and an unassigned influence marker
  const unassigned = { ...influence, districtId: undefined };
  // When the faction subtotal is calculated
  const result = getInfluenceTotals([unassigned, stronghold]).factions[1];
  // Then the known bonus is included and the subtotal remains clearly incomplete
  assert.equal(result.districtTotal, 0);
  assert.equal(result.strongholdBonus, 3);
  assert.equal(result.total, 3);
  assert.equal(result.incomplete, true);
});

test('multiple Stronghold markers do not multiply the faction bonus', () => {
  // Given two Stronghold markers belong to the same faction
  const second = { ...stronghold, id: 'second', districtId: 1 };
  // When faction influence is totalled
  const totals = getInfluenceTotals([influence, stronghold, second]);
  const result = totals.factions[1];
  // Then the faction receives the bonus only once
  assert.equal(result.strongholdBonus, 3);
  assert.equal(result.total, 7);
  assert.equal(result.incomplete, true);
  assert.equal(totals.issues.length, 2);
  assert.match(totals.issues[0].message, /only have one/);
});

test('removing the last Stronghold removes the faction bonus', () => {
  // Given a faction previously had a Stronghold
  assert.equal(getInfluenceTotals([influence, stronghold]).factions[1].total, 7);
  // When its Stronghold is removed
  const result = getInfluenceTotals([influence]).factions[1];
  // Then the total returns to district influence alone
  assert.equal(result.strongholdBonus, 0);
  assert.equal(result.total, 4);
});
