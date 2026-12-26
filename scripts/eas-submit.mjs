#!/usr/bin/env node
/**
 * Submits the latest iOS production build to App Store Connect.
 *
 *   npm run submit:ios
 *   npm run submit:ios -- --latest     extra options go to eas submit
 *
 * `npm run submit:ios` loads .env first. eas.json's production submit profile
 * reads the App Store Connect API key from EXPO_ASC_KEY_ID, EXPO_ASC_ISSUER_ID and
 * EXPO_ASC_API_KEY_PATH ("$EXPO_ASC_..." values), so no key needs to be stored on
 * EAS. EAS does not read .env on its own.
 */
import { spawnSync } from 'node:child_process';

const missing = ['EXPO_ASC_KEY_ID', 'EXPO_ASC_ISSUER_ID', 'EXPO_ASC_API_KEY_PATH'].filter((name) => !process.env[name]);
if (missing.length) {
  console.error(`Missing from .env: ${missing.join(', ')}`);
  process.exit(1);
}

const args = ['eas-cli', 'submit', '--platform', 'ios', '--profile', 'production', ...process.argv.slice(2)];
const result = spawnSync('npx', args, { stdio: 'inherit' });
process.exit(result.status ?? 1);
