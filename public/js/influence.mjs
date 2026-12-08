import config from '../data/config.js';
import districtData from '../data/districts.js';

export function isInfluence(marker) {
  return marker.markerType === 'influence' || marker.markerType === 'power' ||
    /^(?:Influence|Power) Level/.test(marker.title || '');
}

export function getInfluenceLevel(marker) {
  return marker.influenceLevel ?? marker.powerLevel ??
    Number(marker.title?.match(/^(?:Influence|Power) Level (\d+)$/)?.[1] ?? NaN);
}

function getDistrictAssignmentError(marker) {
  if (!Object.hasOwn(config.factions, marker.faction)) return 'Unknown faction. Select a faction.';
  if (!districtData.districts.some(district => district.id === marker.districtId)) {
    return 'District not assigned. Select a district.';
  }
  return null;
}

function getAssignmentError(marker) {
  const error = getDistrictAssignmentError(marker);
  if (error) return error;
  const level = getInfluenceLevel(marker);
  if (!Number.isInteger(level) || level < 0 || level > 4) return 'Influence must be a whole number from 0 to 4.';
  return null;
}

export function isFortifications(marker) {
  return marker.title === 'Fortifications' &&
    (!marker.markerType || marker.markerType === 'racket' || marker.markerType === 'infrastructure');
}

export function validateRacket(marker) {
  if (marker.markerType !== 'racket' && marker.markerType !== 'infrastructure' && !isFortifications(marker)) return null;
  return getDistrictAssignmentError(marker);
}

export function getInfluenceBreakdown(marker, markers) {
  const base = getInfluenceLevel(marker);
  const valid = !getAssignmentError(marker);
  const fortifications = valid && markers.some(racket =>
    isFortifications(racket) && racket.faction === marker.faction && racket.districtId === marker.districtId
  ) ? 1 : 0;
  return { base, fortifications, total: valid ? Math.min(4, base + fortifications) : base };
}

export function validateInfluence(marker, markers, excludedId = null) {
  if (!isInfluence(marker)) return null;
  const error = getAssignmentError(marker);
  if (error) return error;
  if (markers.some(existing => existing.id !== excludedId && isInfluence(existing) &&
    existing.faction === marker.faction && existing.districtId === marker.districtId)) {
    return 'This faction already has influence in that district. Edit its existing marker instead.';
  }
  return null;
}

export function getInfluenceTotals(markers) {
  const factions = Object.keys(config.factions).map(name => ({
    name,
    rows: districtData.districts.map(district => ({ district, level: 0, markers: [], conflict: false })),
    total: 0,
    incomplete: false
  }));
  const issues = [];

  for (const marker of markers.filter(isFortifications)) {
    const error = getDistrictAssignmentError(marker);
    if (error) {
      issues.push({ marker, message: `${error} Fortifications grants no bonus until assigned.` });
      const faction = factions.find(faction => faction.name === marker.faction);
      if (faction) faction.incomplete = true;
    }
  }

  for (const marker of markers.filter(isInfluence)) {
    const faction = factions.find(faction => faction.name === marker.faction);
    const error = getAssignmentError(marker);
    if (error) {
      issues.push({ marker, message: error });
      if (faction) faction.incomplete = true;
      continue;
    }
    faction.rows.find(row => row.district.id === marker.districtId).markers.push(marker);
  }

  for (const faction of factions) {
    for (const row of faction.rows) {
      if (row.markers.length > 1) {
        row.conflict = true;
        faction.incomplete = true;
        for (const marker of row.markers) {
          issues.push({ marker, message: `Duplicate influence in ${row.district.name}. Keep one marker for this faction and district.` });
        }
      } else if (row.markers.length === 1) {
        row.level = getInfluenceBreakdown(row.markers[0], markers).total;
        faction.total += row.level;
      }
    }
  }
  return { factions, issues };
}
