import { beforeAll, afterAll } from 'vitest';
import dotenv from 'dotenv';

// Charger les variables d'environnement de test
dotenv.config({ path: '.env.test' });

// Variables d'environnement par défaut pour les tests
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret-key-for-vitest';
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL ?? process.env.DATABASE_URL ?? '';

beforeAll(async () => {
  // Initialisation globale avant tous les tests
});

afterAll(async () => {
  // Nettoyage global après tous les tests
});