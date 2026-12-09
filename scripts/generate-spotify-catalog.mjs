import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const source = process.argv[2];
const yaml = source
  ? fs.readFileSync(source, 'utf8')
  : await (
      await fetch('https://developer.spotify.com/reference/web-api/open-api-schema.yaml')
    ).text();

const lines = yaml.split(/\r?\n/);
const operations = [];
const schemeScopes = [];
let spotifyPath = '';
let operation = null;
let section = '';
let sectionIndent = 0;
let pendingName = '';
let inPaths = false;
let inSchemeScopes = false;
let schemeScopeIndent = 0;

function flush() {
  if (!operation) {
    return;
  }
  operations.push(operation);
  operation = null;
}

function leaveSection(indent) {
  if (section && indent <= sectionIndent) {
    section = '';
  }
}

for (const line of lines) {
  if (line === 'paths:') {
    inPaths = true;
    continue;
  }
  if (line === 'components:') {
    inPaths = false;
  }

  const indent = line.match(/^ */)?.[0].length ?? 0;
  const trimmed = line.trim();
  if (!trimmed || trimmed.startsWith('#')) {
    continue;
  }

  if (!inPaths && trimmed === 'scopes:' && indent >= 6) {
    inSchemeScopes = true;
    schemeScopeIndent = indent;
    continue;
  }
  if (inSchemeScopes) {
    if (indent <= schemeScopeIndent) {
      inSchemeScopes = false;
    } else {
      const scope = trimmed.match(/^([a-z0-9-]+):/);
      if (scope) {
        schemeScopes.push(scope[1]);
      }
      continue;
    }
  }

  if (!inPaths) {
    continue;
  }

  if (indent === 2 && /^\/[^:]+:$/.test(trimmed)) {
    flush();
    spotifyPath = trimmed.slice(0, -1);
    section = '';
    continue;
  }

  if (indent === 4 && /^(get|post|put|delete|patch):$/.test(trimmed)) {
    flush();
    operation = {
      operationId: '',
      summary: '',
      path: spotifyPath,
      method: trimmed.slice(0, -1),
      query: [],
      scopes: [],
      body: 'none',
    };
    section = '';
    pendingName = '';
    continue;
  }

  if (!operation) {
    continue;
  }

  leaveSection(indent);

  if (indent === 6 && trimmed.startsWith('operationId:')) {
    operation.operationId = trimmed.slice('operationId:'.length).trim();
    continue;
  }
  if (indent === 6 && (trimmed === 'summary: |' || trimmed.startsWith('summary:'))) {
    section = 'summary';
    sectionIndent = indent;
    const inline = trimmed.slice('summary:'.length).trim();
    if (inline && inline !== '|') {
      operation.summary = inline.replace(/^["']|["']$/g, '');
      section = '';
    }
    continue;
  }
  if (section === 'summary' && indent > sectionIndent && operation.summary === '') {
    operation.summary = trimmed;
    section = '';
    continue;
  }
  if (indent === 6 && trimmed === 'parameters:') {
    section = 'parameters';
    sectionIndent = indent;
    continue;
  }
  if (indent === 6 && trimmed === 'requestBody:') {
    section = 'body';
    sectionIndent = indent;
    continue;
  }
  if (indent === 6 && trimmed === 'security:') {
    section = 'security';
    sectionIndent = indent;
    continue;
  }

  if (section === 'parameters') {
    const ref = trimmed.match(/#\/components\/parameters\/([A-Za-z0-9]+)/);
    if (ref) {
      const name = parameterName(ref[1]);
      if (name && !operation.query.includes(name)) {
        operation.query.push(name);
      }
      continue;
    }
    const named = trimmed.match(/^- name:\s*([A-Za-z0-9_]+)/);
    if (named) {
      pendingName = named[1];
      continue;
    }
    if (trimmed === 'in: query' && pendingName && !operation.query.includes(pendingName)) {
      operation.query.push(pendingName);
      pendingName = '';
    }
    if (trimmed === 'in: path' || trimmed === 'in: header') {
      pendingName = '';
    }
  }

  if (section === 'body' && trimmed === 'image/jpeg:') {
    operation.body = 'jpeg';
  }
  if (section === 'body' && trimmed === 'application/json:') {
    operation.body = 'json';
  }

  if (section === 'security') {
    const scope = trimmed.match(/^- ([a-z0-9-]+)$/);
    if (scope && scope[1] !== 'oauth_2_0' && !operation.scopes.includes(scope[1])) {
      operation.scopes.push(scope[1]);
    }
  }
}
flush();

function parameterName(ref) {
  const query = {
    QueryMarket: 'market',
    QueryLimit: 'limit',
    QueryPlaylistItemsLimit: 'limit',
    QueryOffset: 'offset',
    QueryAdditionalTypes: 'additional_types',
    QueryAlbumIds: 'ids',
    QueryAudiobookIds: 'ids',
    QueryChapterIds: 'ids',
    QueryTrackIds: 'ids',
    QueryIncludeGroups: 'include_groups',
    QueryShowIds: 'ids',
    QueryEpisodeIds: 'ids',
    QueryArtistIds: 'ids',
  };
  if (ref.startsWith('Path')) {
    return null;
  }
  if (!query[ref]) {
    throw new Error(`Unmapped parameter ${ref}`);
  }
  return query[ref];
}

const scopes = [...new Set([...schemeScopes, ...operations.flatMap((item) => item.scopes)])].sort();
const rendered = `/* Generated from the Spotify Web API OpenAPI spec. Do not edit by hand.
   Regenerate with: node scripts/generate-spotify-catalog.mjs

   Each entry is one personal-tier endpoint. Routes and OpenAPI are built from
   this list. path still uses Spotify's {id} form. query names are the only
   query fields forwarded. body is none, json, or jpeg (playlist cover).
   scopes lists what that call needs; an empty list means any linked user token.
*/
export type SpotifyBodyKind = 'none' | 'json' | 'jpeg';

export interface SpotifyOperation {
  operationId: string;
  summary: string;
  path: string;
  method: 'get' | 'post' | 'put' | 'delete' | 'patch';
  query: string[];
  scopes: string[];
  body: SpotifyBodyKind;
}

export const SPOTIFY_SCOPES = ${JSON.stringify(scopes, null, 2)} as const;

export const SPOTIFY_OPERATIONS: readonly SpotifyOperation[] = ${JSON.stringify(operations, null, 2)};
`;

const target = path.resolve('src/modules/spotify/domain/catalog.ts');
fs.mkdirSync(path.dirname(target), { recursive: true });
fs.writeFileSync(target, rendered);
const prettier = path.resolve('node_modules/prettier/bin/prettier.cjs');
const formatted = spawnSync(process.execPath, [prettier, '--write', target], { stdio: 'inherit' });
if (formatted.status !== 0) {
  process.exit(formatted.status ?? 1);
}
console.log(`Wrote ${operations.length} operations and ${scopes.length} scopes`);
