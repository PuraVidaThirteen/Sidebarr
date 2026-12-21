/**
 * App Store Connect helper for Sidebarr (6829309201).
 * Reads the local API key (EXPO_ASC_* in .env), never prints it.
 *
 *   node asc.mjs inspect
 *   node asc.mjs update
 */
import { createSign } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { fileURLToPath } from 'node:url';

// App Store Connect API key, from the project's .env or the environment:
// EXPO_ASC_KEY_ID, EXPO_ASC_ISSUER_ID, EXPO_ASC_API_KEY_PATH (the .p8 file).
try {
  process.loadEnvFile(fileURLToPath(new URL('../.env', import.meta.url)));
} catch {
  // No .env: use the environment as it is.
}
const { EXPO_ASC_KEY_ID: KEY_ID, EXPO_ASC_ISSUER_ID: ISSUER, EXPO_ASC_API_KEY_PATH: KEY_PATH } = process.env;
if (!KEY_ID || !ISSUER || !KEY_PATH) {
  console.error('Set EXPO_ASC_KEY_ID, EXPO_ASC_ISSUER_ID and EXPO_ASC_API_KEY_PATH in .env');
  process.exit(1);
}
const APP_ID = '6829309201';
const ROOT = fileURLToPath(new URL('./app-store', import.meta.url));

const DESCRIPTION = `Sidebarr is where the people, events, and conversations that grow your career live in one place.

Meet people whose goals line up with yours, not just their job title. Each profile can carry a short record of experience and the subjects someone actually knows. When a gathering is worth showing up for, it is here. When you need someone who has already solved the problem, you can ask.

People
• Recommendations based on what you are looking for, your interests, and your expertise
• Up to four chapters of experience, and the subjects you know
• A clear look at why you match, including shared interests and mutual connections
• Bring in the connections you already have from a LinkedIn export

Events
• In-person events near you that match your focus
• Add a Luma or Eventbrite event
• Start a Sidebarr, a private gathering, in your own words

Experts
• State a specific problem
• People who know that subject can answer

Sign in with Apple, Google, GitHub, LinkedIn, or email.

Sidebarr is made by Pura Vida Software.`;

const LOCALIZATION = {
  description: DESCRIPTION,
  keywords: 'networking,events,founders,experts,professional,meetups,career,gatherings,mentors,community',
  promotionalText:
    'Find people whose goals match yours, gather them around an event, and ask someone who knows the subject.',
  supportUrl: 'https://www.puravidasoftware.tech',
  marketingUrl: 'https://www.puravidasoftware.tech',
};

const INFO = {
  subtitle: 'People, events, and experts',
  privacyPolicyUrl: 'https://www.puravidasoftware.tech/gathering-privacy-policy',
};

function b64url(input) {
  return Buffer.from(input).toString('base64url');
}

function derToRaw(der) {
  let offset = 2;
  if (der[1] & 0x80) offset = 2 + (der[1] & 0x7f);
  if (der[offset] !== 0x02) throw new Error('bad signature');
  const rLen = der[offset + 1];
  let r = der.subarray(offset + 2, offset + 2 + rLen);
  offset = offset + 2 + rLen;
  if (der[offset] !== 0x02) throw new Error('bad signature');
  const sLen = der[offset + 1];
  let s = der.subarray(offset + 2, offset + 2 + sLen);
  const trim = (buf) => (buf.length > 32 ? buf.subarray(buf.length - 32) : buf);
  r = trim(r);
  s = trim(s);
  const raw = Buffer.alloc(64);
  r.copy(raw, 32 - r.length);
  s.copy(raw, 64 - s.length);
  return raw;
}

function token() {
  const now = Math.floor(Date.now() / 1000);
  const header = b64url(JSON.stringify({ alg: 'ES256', kid: KEY_ID, typ: 'JWT' }));
  const payload = b64url(
    JSON.stringify({ iss: ISSUER, iat: now, exp: now + 900, aud: 'appstoreconnect-v1' }),
  );
  const data = `${header}.${payload}`;
  const sign = createSign('SHA256');
  sign.update(data);
  const raw = derToRaw(sign.sign({ key: readFileSync(KEY_PATH), dsaEncoding: 'der' }));
  return `${data}.${b64url(raw)}`;
}

async function api(path, { method = 'GET', body } = {}) {
  const res = await fetch(`https://api.appstoreconnect.apple.com${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${token()}`,
      'Content-Type': 'application/json',
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json;
  try {
    json = text ? JSON.parse(text) : {};
  } catch {
    json = { raw: text.slice(0, 500) };
  }
  if (!res.ok) {
    const err = new Error(`${method} ${path} -> ${res.status}`);
    err.detail = json;
    throw err;
  }
  return json;
}

function brief(resource) {
  if (!resource) return null;
  const { id, type, attributes } = resource;
  return { id, type, ...attributes };
}

async function inspect() {
  const app = await api(`/v1/apps/${APP_ID}`);
  const versions = await api(
    `/v1/apps/${APP_ID}/appStoreVersions?filter[platform]=IOS&limit=10`,
  );
  const infos = await api(`/v1/apps/${APP_ID}/appInfos?limit=5`);
  const report = {
    app: brief(app.data),
    versions: versions.data.map(brief),
    infos: infos.data.map(brief),
    versionLocalizations: {},
    infoLocalizations: {},
    screenshotSets: {},
  };
  for (const version of versions.data) {
    const locs = await api(`/v1/appStoreVersions/${version.id}/appStoreVersionLocalizations?limit=10`);
    report.versionLocalizations[version.id] = locs.data.map(brief);
    for (const loc of locs.data) {
      const sets = await api(
        `/v1/appStoreVersionLocalizations/${loc.id}/appScreenshotSets?limit=20`,
      );
      report.screenshotSets[loc.id] = sets.data.map(brief);
    }
  }
  for (const info of infos.data) {
    const locs = await api(`/v1/appInfos/${info.id}/appInfoLocalizations?limit=10`);
    report.infoLocalizations[info.id] = locs.data.map(brief);
  }
  console.log(JSON.stringify(report, null, 2));
}

const ORDER = ['welcome', 'people', 'events', 'profile', 'person', 'relations'];

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function uploadParts(ops, bytes) {
  for (const op of ops) {
    const headers = {};
    for (const header of op.requestHeaders ?? []) headers[header.name] = header.value;
    const start = op.offset ?? 0;
    const length = op.length ?? bytes.length - start;
    const res = await fetch(op.url, {
      method: op.method,
      headers,
      body: bytes.subarray(start, start + length),
    });
    if (!res.ok) throw new Error(`upload part ${res.status}`);
  }
}

async function reserveImage(file, category, referenceName) {
  const bytes = readFileSync(file);
  const created = await api('/v1/appAssetLibraryImages', {
    method: 'POST',
    body: {
      data: {
        type: 'appAssetLibraryImages',
        attributes: {
          fileName: basename(file),
          fileSize: bytes.length,
          category,
          referenceName,
        },
        relationships: {
          assetLibrary: { data: { type: 'appAssetLibraries', id: APP_ID } },
        },
      },
    },
  });
  await uploadParts(created.data.attributes.uploadOperations ?? [], bytes);
  await api(`/v1/appAssetLibraryImages/${created.data.id}`, {
    method: 'PATCH',
    body: {
      data: {
        type: 'appAssetLibraryImages',
        id: created.data.id,
        attributes: { uploaded: true },
      },
    },
  });
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const current = await api(`/v1/appAssetLibraryImages/${created.data.id}`);
    const state = current.data.attributes.state;
    if (['COMPLETE', 'PREPARE_FOR_SUBMISSION', 'APPROVED', 'READY_FOR_REVIEW'].includes(state)) {
      console.log('image ready', referenceName, state, current.data.attributes.imageAsset);
      return current.data.id;
    }
    if (state === 'FAILED') {
      throw new Error(`image failed ${referenceName} ${JSON.stringify(current.data.attributes.stateDetails)}`);
    }
    await sleep(3000);
  }
  throw new Error(`image still processing ${referenceName}`);
}

async function placeImage(localizationId, imageId, placementType) {
  const created = await api('/v1/appAssetLibraryPlacements', {
    method: 'POST',
    body: {
      data: {
        type: 'appAssetLibraryPlacements',
        attributes: { placementType, placementGroup: 'DEFAULT_PROFILE' },
        relationships: {
          image: { data: { type: 'appAssetLibraryImages', id: imageId } },
          appStoreVersionLocalization: {
            data: { type: 'appStoreVersionLocalizations', id: localizationId },
          },
        },
      },
    },
  });
  console.log('placed', placementType, created.data.id, created.data.attributes?.state);
}

async function uploadSet(localizationId, displayType, dir) {
  const existing = await api(
    `/v1/appStoreVersionLocalizations/${localizationId}/appScreenshotSets?limit=20`,
  );
  let set = existing.data.find((item) => item.attributes.screenshotDisplayType === displayType);
  if (!set) {
    const created = await api('/v1/appScreenshotSets', {
      method: 'POST',
      body: {
        data: {
          type: 'appScreenshotSets',
          attributes: { screenshotDisplayType: displayType },
          relationships: {
            appStoreVersionLocalization: { data: { type: 'appStoreVersionLocalizations', id: localizationId } },
          },
        },
      },
    });
    set = created.data;
  }
  const shots = await api(`/v1/appScreenshotSets/${set.id}/appScreenshots?limit=20`);
  for (const shot of shots.data) {
    await api(`/v1/appScreenshots/${shot.id}`, { method: 'DELETE' });
  }
  for (const name of ORDER) {
    const file = `${ROOT}/${dir}/${name}.png`;
    const bytes = readFileSync(file);
    const created = await api('/v1/appScreenshots', {
      method: 'POST',
      body: {
        data: {
          type: 'appScreenshots',
          attributes: { fileName: `${name}.png`, fileSize: bytes.length },
          relationships: {
            appScreenshotSet: { data: { type: 'appScreenshotSets', id: set.id } },
          },
        },
      },
    });
    await uploadParts(created.data.attributes.uploadOperations ?? [], bytes);
    await api(`/v1/appScreenshots/${created.data.id}`, {
      method: 'PATCH',
      body: {
        data: {
          type: 'appScreenshots',
          id: created.data.id,
          attributes: { uploaded: true, sourceFileChecksum: created.data.attributes.sourceFileChecksum },
        },
      },
    });
    console.log('uploaded', displayType, basename(file));
  }
}

async function update() {
  const versions = await api(`/v1/apps/${APP_ID}/appStoreVersions?filter[platform]=IOS&limit=10`);
  const editable = versions.data.find((version) =>
    ['PREPARE_FOR_SUBMISSION', 'DEVELOPER_REJECTED', 'REJECTED', 'METADATA_REJECTED', 'INVALID_BINARY'].includes(
      version.attributes.appStoreState,
    ),
  );
  if (!editable) {
    console.log('no editable version', versions.data.map((v) => v.attributes.appStoreState));
    return;
  }
  const locs = await api(`/v1/appStoreVersions/${editable.id}/appStoreVersionLocalizations?limit=10`);
  const en = locs.data.find((loc) => loc.attributes.locale === 'en-US') ?? locs.data[0];
  await api(`/v1/appStoreVersionLocalizations/${en.id}`, {
    method: 'PATCH',
    body: { data: { type: 'appStoreVersionLocalizations', id: en.id, attributes: LOCALIZATION } },
  });
  console.log('version localization updated', en.attributes.locale);

  const infos = await api(`/v1/apps/${APP_ID}/appInfos?limit=5`);
  const info = infos.data.find((item) => item.attributes.appStoreState === editable.attributes.appStoreState) ?? infos.data[0];
  const infoLocs = await api(`/v1/appInfos/${info.id}/appInfoLocalizations?limit=10`);
  const infoEn = infoLocs.data.find((loc) => loc.attributes.locale === 'en-US') ?? infoLocs.data[0];
  await api(`/v1/appInfoLocalizations/${infoEn.id}`, {
    method: 'PATCH',
    body: { data: { type: 'appInfoLocalizations', id: infoEn.id, attributes: INFO } },
  });
  console.log('app info updated', infoEn.attributes.locale);

  await api(`/v1/appStoreVersions/${editable.id}`, {
    method: 'PATCH',
    body: {
      data: {
        type: 'appStoreVersions',
        id: editable.id,
        attributes: { copyright: '2026 Pura Vida Software, LLC' },
      },
    },
  });
  await api(`/v1/appInfos/${info.id}`, {
    method: 'PATCH',
    body: {
      data: {
        type: 'appInfos',
        id: info.id,
        relationships: {
          primaryCategory: { data: { type: 'appCategories', id: 'SOCIAL_NETWORKING' } },
          secondaryCategory: { data: { type: 'appCategories', id: 'BUSINESS' } },
        },
      },
    },
  });
  console.log('copyright and categories set');

  try {
    const none = 'NONE';
    await api(`/v1/ageRatingDeclarations/${info.id}`, {
    method: 'PATCH',
    body: {
      data: {
        type: 'ageRatingDeclarations',
        id: info.id,
        attributes: {
          advertising: false,
          alcoholTobaccoOrDrugUseOrReferences: none,
          contests: none,
          gambling: false,
          gamblingSimulated: none,
          gunsOrOtherWeapons: none,
          healthOrWellnessTopics: false,
          lootBox: false,
          medicalOrTreatmentInformation: none,
          messagingAndChat: true,
          parentalControls: false,
          profanityOrCrudeHumor: none,
          ageAssurance: false,
          sexualContentGraphicAndNudity: none,
          sexualContentOrNudity: none,
          socialMedia: true,
          socialMediaAgeRestricted: false,
          horrorOrFearThemes: none,
          matureOrSuggestiveThemes: none,
          unrestrictedWebAccess: false,
          userGeneratedContent: true,
          violenceCartoonOrFantasy: none,
          violenceRealisticProlongedGraphicOrSadistic: none,
          violenceRealistic: none,
        },
      },
    },
  });
    console.log('age rating set');
  } catch (error) {
    console.error('age rating not saved:', error.message);
    if (error.detail) console.error(JSON.stringify(error.detail).slice(0, 800));
  }

  await uploadSet(en.id, 'APP_IPHONE_67', 'raw/iphone');
  await uploadSet(en.id, 'APP_IPAD_PRO_3GEN_129', 'raw/ipad');

  const headerId = await reserveImage(`${ROOT}/header-21x9.jpg`, 'CREATIVE_ASSETS', 'Product page header');
  const searchId = await reserveImage(`${ROOT}/search-3x2.jpg`, 'CREATIVE_ASSETS', 'Search results');
  await placeImage(en.id, headerId, 'PRODUCT_PAGE_HEADER_ASSET');
  await placeImage(en.id, searchId, 'APP_STORE_SEARCH_RESULTS_ASSET');
}

const command = process.argv[2] ?? 'inspect';
try {
  if (command === 'inspect') await inspect();
  else if (command === 'update') await update();
  else throw new Error(`unknown command ${command}`);
} catch (error) {
  console.error(error.message);
  if (error.detail) console.error(JSON.stringify(error.detail, null, 2).slice(0, 2000));
  process.exit(1);
}
