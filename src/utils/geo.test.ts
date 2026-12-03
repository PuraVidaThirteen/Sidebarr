/**
 * Event radius: city names and Luma venue pins.
 *
 *   npx tsx src/utils/geo.test.ts
 */
import { cityKey, eventWithinRadius, milesBetween, placeWithinRadius, coordsForCity } from './geo';

let failed = 0;
function check(name: string, ok: boolean): void {
  if (ok) {
    console.log(`  ok  ${name}`);
    return;
  }
  failed += 1;
  console.error(`  FAIL  ${name}`);
}

check('south san francisco stays its own city', cityKey('South San Francisco') === 'south san francisco');
check('a bay-area label is not downtown', cityKey('Bay Area') !== 'san francisco');

const sf = coordsForCity('San Francisco');
const south = coordsForCity('South San Francisco');
check('south san francisco is several miles out', !!sf && !!south && milesBetween(sf, south) > 5);

check(
  'a 5 mile radius keeps south san francisco out',
  eventWithinRadius('South San Francisco', 'San Francisco, CA', 5) === false,
);
check(
  'a 30 mile radius keeps south san francisco in',
  eventWithinRadius('South San Francisco', 'San Francisco, CA', 30) === true,
);

// Palo Alto venue that Luma still labels San Francisco.
const paloAlto = { lat: 37.4419, lon: -122.143 };
check(
  'a pin 20+ miles away is outside 10 miles even when the city says San Francisco',
  placeWithinRadius(
    { city: 'San Francisco', latitude: paloAlto.lat, longitude: paloAlto.lon },
    'San Francisco',
    10,
  ) === false,
);
check(
  'that same pin is inside 40 miles',
  placeWithinRadius(
    { city: 'San Francisco', latitude: paloAlto.lat, longitude: paloAlto.lon },
    'San Francisco',
    40,
  ) === true,
);
check(
  'santa clara is inside a 50 mile radius once it has a city center',
  eventWithinRadius('Santa Clara', 'San Francisco', 50) === true,
);
check('virtual-distance fallback still allows an unknown identical city', eventWithinRadius('SoMa', 'SoMa', 5) === true);
check('london is not within 30 miles of san francisco', eventWithinRadius('London', 'San Francisco', 30) === false);
check(
  'a london venue with no pin is still outside 30 miles of san francisco',
  placeWithinRadius({ city: 'London' }, 'San Francisco', 30) === false,
);
check(
  'a london pin is outside 30 miles of san francisco',
  placeWithinRadius({ city: 'London', latitude: 51.5246, longitude: -0.0837 }, 'San Francisco', 30) === false,
);
check('a blank home city is not treated as nearby', eventWithinRadius('London', '', 30) === false);
check('a blank home city does not accept a pin', placeWithinRadius({ city: 'London', latitude: 51.5, longitude: -0.1 }, ' ', 30) === false);

if (failed) {
  console.error(`\n${failed} failed`);
  process.exit(1);
}
console.log('\ngeo ok');
