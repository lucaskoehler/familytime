import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Settings } from '../shared/types.ts';
import { DEFAULT_SETTINGS } from './defaults.ts';

const DIR = process.env.FAMILYTIME_DATA ?? './data';
mkdirSync(join(DIR, 'cache'), { recursive: true });

function writeAtomic(file: string, text: string, mode = 0o600) {
  writeFileSync(`${file}.tmp`, text, { mode });
  renameSync(`${file}.tmp`, file);
}

function secretKey(): Buffer {
  const file = join(DIR, 'secret.key');
  if (!existsSync(file)) writeAtomic(file, randomBytes(32).toString('hex'));
  return Buffer.from(readFileSync(file, 'utf8').trim(), 'hex');
}

export function encrypt(text: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', secretKey(), iv);
  const body = Buffer.concat([c.update(text, 'utf8'), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), body]).toString('base64');
}

export function decrypt(data: string): string {
  const b = Buffer.from(data, 'base64');
  const d = createDecipheriv('aes-256-gcm', secretKey(), b.subarray(0, 12));
  d.setAuthTag(b.subarray(12, 28));
  return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8');
}

interface Stored extends Settings { passwordEnc?: string }
const FILE = join(DIR, 'settings.json');

function load(): Stored {
  const base = structuredClone(DEFAULT_SETTINGS) as Stored;
  if (!existsSync(FILE)) return base;
  const s = JSON.parse(readFileSync(FILE, 'utf8')) as Partial<Stored>;
  return { ...base, ...s, sources: { ...base.sources, ...s.sources }, calendar: { ...base.calendar, ...s.calendar } };
}

let current = load();

export const settings = (): Settings => current;

/** Für die Oberfläche: nie das Passwort, nur ob eins da ist */
export function publicSettings(): Settings {
  const { passwordEnc, ...rest } = structuredClone(current);
  rest.calendar.hasPassword = !!passwordEnc;
  return rest;
}

export function saveSettings(patch: Partial<Settings>): void {
  const next = { ...current, ...patch };
  next.calendar = { ...current.calendar, ...patch.calendar };
  delete next.calendar.hasPassword;
  current = next;
  writeAtomic(FILE, JSON.stringify(current, null, 2));
}

export function setPassword(password: string | null): void {
  if (password === null) delete current.passwordEnc;
  else current.passwordEnc = encrypt(password);
  writeAtomic(FILE, JSON.stringify(current, null, 2));
}

export const getPassword = (): string | undefined => (current.passwordEnc ? decrypt(current.passwordEnc) : undefined);

export const dataDir = DIR;
