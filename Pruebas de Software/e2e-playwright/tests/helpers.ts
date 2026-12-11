import fs from 'node:fs';
import path from 'node:path';
import { expect, type Page } from '@playwright/test';

export const ACCOUNTS = {
  admin: { user: 'jperez', pass: 'ClaveSegura2026!' },
  presidente: { user: 'mgomez', pass: 'ClaveSegura2026!' },
  secretario: { user: 'cvega', pass: 'ClaveSegura2026!' },
  tesorero: { user: 'amendoza', pass: 'ClaveSegura2026!' },
  residente: { user: 'lcastro', pass: 'ClaveSegura2026!' },
} as const;

export function attachErrorMonitors(page: Page) {
  const pageErrors: string[] = [];
  const serverErrors: string[] = [];

  page.on('pageerror', (err) => pageErrors.push(err.message));
  page.on('response', (res) => {
    if (res.status() >= 500) {
      serverErrors.push(`${res.status()} ${res.url()}`);
    }
  });

  return {
    assertClean: () => {
      expect(pageErrors, `Errores JS no controlados: ${pageErrors.join(' | ')}`).toEqual([]);
      expect(serverErrors, `Errores HTTP 5xx: ${serverErrors.join(' | ')}`).toEqual([]);
    },
  };
}

type CachedSession = { jwt: string; profile: string | null; savedAt: number };
const CACHE_FILE = path.resolve(process.cwd(), 'test-results', '.auth-cache.json');
const CACHE_TTL_MS = 10 * 60 * 1000;

function readCache(): Record<string, CachedSession> {
  try {
    if (!fs.existsSync(CACHE_FILE)) return {};
    return JSON.parse(fs.readFileSync(CACHE_FILE, 'utf-8')) as Record<string, CachedSession>;
  } catch {
    return {};
  }
}

function writeCache(data: Record<string, CachedSession>) {
  try {
    fs.mkdirSync(path.dirname(CACHE_FILE), { recursive: true });
    fs.writeFileSync(CACHE_FILE, JSON.stringify(data), 'utf-8');
  } catch {
    // Ignorar errores de caché en disco
  }
}

export async function loginAs(page: Page, account: { user: string; pass: string }) {
  const cache = readCache();
  const cached = cache[account.user];
  if (cached && Date.now() - cached.savedAt < CACHE_TTL_MS && cached.jwt) {
    await page.addInitScript(
      ({ jwt, profile }) => {
        sessionStorage.setItem('app_jwt', jwt);
        if (profile) localStorage.setItem('user_profile', profile);
      },
      cached,
    );
    await page.goto('/');
    try {
      await expect(page.locator('.protected-sidebar')).toBeVisible({ timeout: 12_000 });
      return;
    } catch {
      delete cache[account.user];
      writeCache(cache);
    }
  }

  await page.goto('/login');
  await page.locator('input[type="text"], input[name="username"], input[placeholder*="usuario" i]').first().fill(account.user);
  await page.locator('input[type="password"]').first().fill(account.pass);
  await page.locator('button[type="submit"]').click();
  await expect(page).not.toHaveURL(/\/login$/, { timeout: 15_000 });
  await expect(page.locator('.protected-sidebar')).toBeVisible({ timeout: 15_000 });

  const session = await page.evaluate(() => ({
    jwt: sessionStorage.getItem('app_jwt') ?? '',
    profile: localStorage.getItem('user_profile'),
  }));
  if (session.jwt) {
    cache[account.user] = { ...session, savedAt: Date.now() };
    writeCache(cache);
  }
}
