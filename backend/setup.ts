/**
 * src/tests/setup.ts
 * Fichier de setup global Vitest — exécuté avant chaque fichier de test
 * Référencé dans vitest.config.ts → setupFiles: ['src/tests/setup.ts']
 */

import { beforeAll, afterAll, vi } from 'vitest';
import dotenv from 'dotenv';

// ─── Variables d'environnement ────────────────────────────────────────────────
// Charger .env.test en priorité, sinon fallback sur .env
dotenv.config({ path: '.env.test' });

process.env.NODE_ENV          = 'test';
process.env.JWT_SECRET        = 'test-secret-key-for-vitest-32chars!!';
process.env.JWT_EXPIRES_IN    = '7d';
process.env.PORT              = '4001'; // port dédié aux tests (évite les conflits)
process.env.BCRYPT_ROUNDS     = '4';    // réduit à 4 rounds pour accélérer les tests
process.env.RATE_LIMIT_MAX    = '9999'; // désactive le rate limiting en test
process.env.DATABASE_URL      =
  process.env.TEST_DATABASE_URL ??
  process.env.DATABASE_URL ??
  'postgresql://test:test@localhost:5432/analytics_test';
process.env.REDIS_URL         =
  process.env.TEST_REDIS_URL ?? 'redis://localhost:6379/1'; // DB Redis dédiée aux tests

// ─── Mock global : console.error silencieux ───────────────────────────────────
// Évite que les erreurs intentionnelles dans les tests polluent la sortie
const originalConsoleError = console.error;
const originalConsoleWarn  = console.warn;

// ─── Mock global : Date.now() contrôlable ────────────────────────────────────
// Permet de figer le temps dans les tests JWT (expiration, timestamps)
export const mockNow = new Date('2024-06-15T12:00:00.000Z').getTime();

// ─── beforeAll ───────────────────────────────────────────────────────────────
beforeAll(async () => {
  // Silencer console.error et console.warn dans les tests
  // (les erreurs volontaires, ex: login échoué, ne polluent pas la sortie)
  console.error = vi.fn();
  console.warn  = vi.fn();

  // Vérifier que les variables critiques sont bien définies
  if (!process.env.JWT_SECRET) {
    throw new Error('[setup.ts] JWT_SECRET manquant — tests impossibles');
  }

  if (!process.env.DATABASE_URL) {
    throw new Error('[setup.ts] DATABASE_URL manquante — tests impossibles');
  }
});

// ─── afterAll ────────────────────────────────────────────────────────────────
afterAll(async () => {
  // Restaurer console.error et console.warn
  console.error = originalConsoleError;
  console.warn  = originalConsoleWarn;

  // Nettoyer tous les mocks et timers résiduels
  vi.clearAllMocks();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

// ─── Helpers exportés (réutilisables dans tous les fichiers de test) ──────────

/**
 * Crée un utilisateur factice complet pour les tests
 */
export const createMockUser = (overrides: Partial<MockUser> = {}): MockUser => ({
  id:        'user-uuid-test-001',
  email:     'demo@analytics.io',
  name:      'Demo User',
  password:  '$2b$04$hashedPasswordForTesting',
  createdAt: new Date('2024-01-15T10:00:00Z'),
  updatedAt: new Date('2024-01-15T10:00:00Z'),
  ...overrides,
});

/**
 * Crée une transaction factice pour les tests
 */
export const createMockTransaction = (overrides: Partial<MockTransaction> = {}): MockTransaction => ({
  id:        'TXN-10400',
  userId:    'user-uuid-test-001',
  amount:    4200,
  status:    'Completed',
  type:      'B2B',
  region:    'Europe',
  createdAt: new Date('2024-06-15T10:00:00Z').toISOString(),
  ...overrides,
});

/**
 * Crée un snapshot KPI factice pour les tests
 */
export const createMockKPISnapshot = (overrides: Partial<MockKPISnapshot> = {}): MockKPISnapshot => ({
  revenue:        2_470_000,
  transactions:   18_342,
  activeUsers:    4_219,
  conversionRate: 3.5,
  bounceRate:     42.1,
  arpu:           134,
  period:         '30d',
  region:         'All',
  category:       'All',
  ...overrides,
});

// ─── Types des helpers ────────────────────────────────────────────────────────

export interface MockUser {
  id:        string;
  email:     string;
  name:      string;
  password:  string;
  createdAt: Date;
  updatedAt: Date;
}

export interface MockTransaction {
  id:        string;
  userId:    string;
  amount:    number;
  status:    'Completed' | 'Pending' | 'Failed';
  type:      'B2B' | 'B2C' | 'SaaS';
  region:    'Europe' | 'APAC' | 'Americas' | 'MENA' | 'Africa';
  createdAt: string;
}

export interface MockKPISnapshot {
  revenue:        number;
  transactions:   number;
  activeUsers:    number;
  conversionRate: number;
  bounceRate:     number;
  arpu:           number;
  period:         'today' | '7d' | '30d' | 'custom';
  region:         'All' | 'Africa' | 'Europe' | 'APAC' | 'Americas' | 'MENA';
  category:       'All' | 'E-commerce' | 'SaaS' | 'Marketing';
}