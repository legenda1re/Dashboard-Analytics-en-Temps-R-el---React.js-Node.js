import { defineConfig } from 'vitest/config';
import path from 'path';

export default defineConfig({
  test: {
    // Environnement Node.js pour le backend
    environment: 'node',

    // Activer les globals (describe, it, expect) sans import
    globals: true,

    // Dossiers de tests
    include: ['src/**/*.test.ts', 'src/**/*.spec.ts'],
    exclude: ['node_modules', 'dist'],

    // Couverture de code
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'html'],
      include: ['src/**/*.ts'],
      exclude: [
        'src/server.ts',       // point d'entrée
        'src/**/*.test.ts',
        'src/**/*.spec.ts',
        'src/types/**',
      ],
      thresholds: {
        lines: 70,
        functions: 70,
        branches: 70,
        statements: 70,
      },
    },

    // Timeout par test (10s pour les tests avec DB)
    testTimeout: 10_000,
    hookTimeout: 10_000,

    // Fichier de setup global (mock DB, variables d'env, etc.)
    setupFiles: ['src/tests/setup.ts'],

    // Résolution des alias de chemins
    alias: {
      '@': path.resolve(__dirname, './src'),
    },

    // Affichage
    reporters: ['verbose'],

    // Isolation entre fichiers de test
    isolate: true,
  },

  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
});