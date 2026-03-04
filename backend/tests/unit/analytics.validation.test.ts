/**
 * analytics.validation.test.ts
 * Tests unitaires pour la validation des données analytiques
 * Couvre : formatage, couleurs KPI, calculs, filtres, cas limites
 * Stack : Vitest + Zod
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import { z } from "zod";

// ─── Utilitaires reproduits depuis src/utils ──────────────────────────────────
// (dans le projet réel, ces fonctions seraient importées directement)

/**
 * Formate un nombre en devise Euro
 */
const formatCurrency = (value: number, locale = "fr-FR", currency = "EUR"): string => {
  if (value === null || value === undefined || isNaN(value)) return "—";
  return new Intl.NumberFormat(locale, { style: "currency", currency, maximumFractionDigits: 0 }).format(value);
};

/**
 * Formate un grand nombre avec séparateurs (ex: 18342 → "18 342")
 */
const formatNumber = (value: number): string => {
  if (value === null || value === undefined || isNaN(value)) return "—";
  return new Intl.NumberFormat("fr-FR").format(value);
};

/**
 * Calcule le pourcentage de variation entre deux valeurs
 */
const calcDelta = (current: number, previous: number): number => {
  if (previous === 0) return current > 0 ? 100 : 0;
  return Math.round(((current - previous) / Math.abs(previous)) * 100 * 10) / 10;
};

/**
 * Retourne la couleur de performance selon le % atteint de l'objectif
 * >100% → green | 80-100% → amber | <80% → red
 */
const getPerformanceColor = (actual: number, target: number): "green" | "amber" | "red" => {
  if (target <= 0) return "red";
  const ratio = actual / target;
  if (ratio >= 1) return "green";
  if (ratio >= 0.8) return "amber";
  return "red";
};

/**
 * Calcule le taux de conversion
 */
const calcConversionRate = (conversions: number, sessions: number): number => {
  if (sessions <= 0) return 0;
  return Math.round((conversions / sessions) * 10000) / 100; // 2 décimales
};

/**
 * Calcule le panier moyen
 */
const calcAverageBasket = (revenue: number, transactions: number): number => {
  if (transactions <= 0) return 0;
  return Math.round(revenue / transactions);
};

/**
 * Normalise une région pour l'API
 */
const normalizeRegion = (region: string): string => {
  const map: Record<string, string> = {
    "afrique": "Africa",
    "africa": "Africa",
    "europe": "Europe",
    "eu": "Europe",
    "asie": "APAC",
    "asia": "APAC",
    "apac": "APAC",
    "amerique": "Americas",
    "americas": "Americas",
    "mena": "MENA",
  };
  return map[region.toLowerCase()] ?? region;
};

// ─── Schémas Zod (validation des inputs API) ──────────────────────────────────

const KPISnapshotSchema = z.object({
  revenue: z.number().nonnegative(),
  transactions: z.number().int().nonnegative(),
  activeUsers: z.number().int().nonnegative(),
  conversionRate: z.number().min(0).max(100),
  bounceRate: z.number().min(0).max(100),
  arpu: z.number().nonnegative(),
  period: z.enum(["today", "7d", "30d", "custom"]),
  region: z.enum(["All", "Africa", "Europe", "APAC", "Americas", "MENA"]),
  category: z.enum(["All", "E-commerce", "SaaS", "Marketing"]),
});

const TransactionRowSchema = z.object({
  id: z.string().regex(/^TXN-\d{5,}$/),
  userId: z.string().uuid(),
  amount: z.number().positive().max(1_000_000),
  status: z.enum(["Completed", "Pending", "Failed"]),
  type: z.enum(["B2B", "B2C", "SaaS"]),
  region: z.enum(["Africa", "Europe", "APAC", "Americas", "MENA"]),
  createdAt: z.string().datetime(),
});

const DashboardFilterSchema = z.object({
  period: z.enum(["today", "7d", "30d", "custom"]).default("30d"),
  region: z.string().optional(),
  category: z.string().optional(),
  status: z.string().optional(),
  page: z.number().int().positive().default(1),
  limit: z.enum(["10", "50", "100"]).default("10"),
});

const LoginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8).max(128),
});

// ─── TESTS : formatCurrency ───────────────────────────────────────────────────

describe("formatCurrency", () => {
  it("doit formater 2470000 en '2 470 000 €'", () => {
    const result = formatCurrency(2470000);
    expect(result).toContain("2");
    expect(result).toContain("470");
    expect(result).toContain("€");
  });

  it("doit retourner '—' pour NaN", () => {
    expect(formatCurrency(NaN)).toBe("—");
  });

  it("doit retourner '—' pour undefined (cast)", () => {
    expect(formatCurrency(undefined as any)).toBe("—");
  });

  it("doit gérer 0 correctement", () => {
    const result = formatCurrency(0);
    expect(result).toContain("0");
    expect(result).toContain("€");
  });

  it("doit gérer les nombres négatifs", () => {
    const result = formatCurrency(-1500);
    expect(result).toContain("-");
    expect(result).toContain("€");
  });

  it("doit formater 134 (ARPU) sans décimales superflues", () => {
    const result = formatCurrency(134);
    expect(result).toContain("134");
    expect(result).not.toContain(".00");
  });

  it("doit supporter le dollar USD", () => {
    const result = formatCurrency(5000, "en-US", "USD");
    expect(result).toContain("$");
  });
});

// ─── TESTS : formatNumber ─────────────────────────────────────────────────────

describe("formatNumber", () => {
  it("doit formater 18342 avec séparateurs", () => {
    const result = formatNumber(18342);
    expect(result.replace(/\s/g, "")).toContain("18342");
  });

  it("doit retourner '—' pour NaN", () => {
    expect(formatNumber(NaN)).toBe("—");
  });

  it("doit retourner '—' pour null (cast)", () => {
    expect(formatNumber(null as any)).toBe("—");
  });

  it("doit formater 0 en '0'", () => {
    expect(formatNumber(0)).toBe("0");
  });

  it("doit gérer 1 000 000", () => {
    const result = formatNumber(1000000);
    expect(result.replace(/\s/g, "")).toContain("1000000");
  });
});

// ─── TESTS : calcDelta ────────────────────────────────────────────────────────

describe("calcDelta (variation en %)", () => {
  it("doit calculer +12.4% correctement", () => {
    expect(calcDelta(112.4, 100)).toBe(12.4);
  });

  it("doit calculer -2.3% correctement", () => {
    expect(calcDelta(97.7, 100)).toBe(-2.3);
  });

  it("doit retourner 0 si les deux valeurs sont égales", () => {
    expect(calcDelta(100, 100)).toBe(0);
  });

  it("doit retourner 100 si la valeur précédente était 0 et actuelle > 0", () => {
    expect(calcDelta(500, 0)).toBe(100);
  });

  it("doit retourner 0 si les deux valeurs sont 0", () => {
    expect(calcDelta(0, 0)).toBe(0);
  });

  it("doit gérer une baisse de 100%", () => {
    expect(calcDelta(0, 1000)).toBe(-100);
  });

  it("doit arrondir à 1 décimale", () => {
    const delta = calcDelta(105.123456, 100);
    expect(delta.toString().split(".")[1]?.length ?? 0).toBeLessThanOrEqual(1);
  });
});

// ─── TESTS : getPerformanceColor ─────────────────────────────────────────────

describe("getPerformanceColor", () => {
  it("doit retourner 'green' si actual >= target (≥100%)", () => {
    expect(getPerformanceColor(100, 100)).toBe("green");
    expect(getPerformanceColor(120, 100)).toBe("green");
  });

  it("doit retourner 'amber' si entre 80% et 100% de l'objectif", () => {
    expect(getPerformanceColor(80, 100)).toBe("amber");
    expect(getPerformanceColor(95, 100)).toBe("amber");
  });

  it("doit retourner 'red' si < 80% de l'objectif", () => {
    expect(getPerformanceColor(70, 100)).toBe("red");
    expect(getPerformanceColor(0, 100)).toBe("red");
  });

  it("doit retourner 'red' si target = 0 (division par zéro)", () => {
    expect(getPerformanceColor(100, 0)).toBe("red");
  });

  it("cas limite à exactement 80% → amber", () => {
    expect(getPerformanceColor(80, 100)).toBe("amber");
  });

  it("revenu 1.97M sur objectif 2.47M → amber (~80%)", () => {
    expect(getPerformanceColor(1_970_000, 2_470_000)).toBe("amber");
  });

  it("revenu 1.5M sur objectif 2.47M → red (~61%)", () => {
    expect(getPerformanceColor(1_500_000, 2_470_000)).toBe("red");
  });
});

// ─── TESTS : calcConversionRate ───────────────────────────────────────────────

describe("calcConversionRate", () => {
  it("doit calculer 3.5% correctement", () => {
    expect(calcConversionRate(35, 1000)).toBe(3.5);
  });

  it("doit retourner 0 si sessions = 0", () => {
    expect(calcConversionRate(10, 0)).toBe(0);
  });

  it("doit retourner 100% si toutes les sessions convertissent", () => {
    expect(calcConversionRate(500, 500)).toBe(100);
  });

  it("doit arrondir à 2 décimales", () => {
    const rate = calcConversionRate(1, 3); // 33.333...%
    expect(rate.toString().split(".")[1]?.length ?? 0).toBeLessThanOrEqual(2);
  });

  it("alerte conversion < 2% correctement détectable", () => {
    const rate = calcConversionRate(15, 1000); // 1.5%
    expect(rate).toBeLessThan(2);
  });
});

// ─── TESTS : calcAverageBasket ────────────────────────────────────────────────

describe("calcAverageBasket", () => {
  it("doit calculer le panier moyen correctement", () => {
    expect(calcAverageBasket(134000, 1000)).toBe(134);
  });

  it("doit retourner 0 si transactions = 0", () => {
    expect(calcAverageBasket(50000, 0)).toBe(0);
  });

  it("doit retourner 0 si revenue = 0", () => {
    expect(calcAverageBasket(0, 100)).toBe(0);
  });

  it("doit arrondir à l'entier le plus proche", () => {
    const result = calcAverageBasket(10, 3); // 3.333...
    expect(Number.isInteger(result)).toBe(true);
  });
});

// ─── TESTS : normalizeRegion ──────────────────────────────────────────────────

describe("normalizeRegion", () => {
  it("doit mapper 'afrique' → 'Africa'", () => {
    expect(normalizeRegion("afrique")).toBe("Africa");
  });

  it("doit mapper 'EU' → 'Europe'", () => {
    expect(normalizeRegion("EU")).toBe("Europe");
  });

  it("doit mapper 'APAC' → 'APAC'", () => {
    expect(normalizeRegion("APAC")).toBe("APAC");
  });

  it("doit être insensible à la casse", () => {
    expect(normalizeRegion("AFRIQUE")).toBe("Africa");
    expect(normalizeRegion("Europe")).toBe("Europe");
  });

  it("doit retourner la valeur telle quelle si inconnue", () => {
    expect(normalizeRegion("Inconnue")).toBe("Inconnue");
  });
});

// ─── TESTS : Validation Zod — KPISnapshotSchema ───────────────────────────────

describe("KPISnapshotSchema (Zod)", () => {
  const validSnapshot = {
    revenue: 2470000,
    transactions: 18342,
    activeUsers: 4219,
    conversionRate: 3.5,
    bounceRate: 42.1,
    arpu: 134,
    period: "30d" as const,
    region: "All" as const,
    category: "All" as const,
  };

  it("doit valider un snapshot KPI correct", () => {
    const result = KPISnapshotSchema.safeParse(validSnapshot);
    expect(result.success).toBe(true);
  });

  it("doit rejeter un revenu négatif", () => {
    const result = KPISnapshotSchema.safeParse({ ...validSnapshot, revenue: -1 });
    expect(result.success).toBe(false);
  });

  it("doit rejeter un taux de rebond > 100", () => {
    const result = KPISnapshotSchema.safeParse({ ...validSnapshot, bounceRate: 150 });
    expect(result.success).toBe(false);
  });

  it("doit rejeter une période invalide", () => {
    const result = KPISnapshotSchema.safeParse({ ...validSnapshot, period: "1year" });
    expect(result.success).toBe(false);
  });

  it("doit rejeter une région inconnue", () => {
    const result = KPISnapshotSchema.safeParse({ ...validSnapshot, region: "Mars" });
    expect(result.success).toBe(false);
  });

  it("doit rejeter des transactions non-entières", () => {
    const result = KPISnapshotSchema.safeParse({ ...validSnapshot, transactions: 18.5 });
    expect(result.success).toBe(false);
  });
});

// ─── TESTS : Validation Zod — TransactionRowSchema ────────────────────────────

describe("TransactionRowSchema (Zod)", () => {
  const validTxn = {
    id: "TXN-10405",
    userId: "550e8400-e29b-41d4-a716-446655440000",
    amount: 4200,
    status: "Completed" as const,
    type: "B2B" as const,
    region: "Europe" as const,
    createdAt: "2024-03-15T10:30:00.000Z",
  };

  it("doit valider une transaction correcte", () => {
    const result = TransactionRowSchema.safeParse(validTxn);
    expect(result.success).toBe(true);
  });

  it("doit rejeter un ID mal formaté", () => {
    const result = TransactionRowSchema.safeParse({ ...validTxn, id: "TX-123" });
    expect(result.success).toBe(false);
  });

  it("doit rejeter un UUID invalide", () => {
    const result = TransactionRowSchema.safeParse({ ...validTxn, userId: "pas-un-uuid" });
    expect(result.success).toBe(false);
  });

  it("doit rejeter un montant négatif", () => {
    const result = TransactionRowSchema.safeParse({ ...validTxn, amount: -100 });
    expect(result.success).toBe(false);
  });

  it("doit rejeter un montant > 1 000 000", () => {
    const result = TransactionRowSchema.safeParse({ ...validTxn, amount: 2_000_000 });
    expect(result.success).toBe(false);
  });

  it("doit rejeter un statut inconnu", () => {
    const result = TransactionRowSchema.safeParse({ ...validTxn, status: "Refunded" });
    expect(result.success).toBe(false);
  });

  it("doit rejeter une date invalide", () => {
    const result = TransactionRowSchema.safeParse({ ...validTxn, createdAt: "pas-une-date" });
    expect(result.success).toBe(false);
  });
});

// ─── TESTS : Validation Zod — DashboardFilterSchema ──────────────────────────

describe("DashboardFilterSchema (Zod)", () => {
  it("doit appliquer les valeurs par défaut", () => {
    const result = DashboardFilterSchema.parse({});
    expect(result.period).toBe("30d");
    expect(result.page).toBe(1);
    expect(result.limit).toBe("10");
  });

  it("doit accepter un filtre complet valide", () => {
    const result = DashboardFilterSchema.safeParse({
      period: "7d",
      region: "Europe",
      category: "SaaS",
      status: "Completed",
      page: 2,
      limit: "50",
    });
    expect(result.success).toBe(true);
  });

  it("doit rejeter une limite non autorisée", () => {
    const result = DashboardFilterSchema.safeParse({ limit: "25" });
    expect(result.success).toBe(false);
  });

  it("doit rejeter une page négative", () => {
    const result = DashboardFilterSchema.safeParse({ page: -1 });
    expect(result.success).toBe(false);
  });
});

// ─── TESTS : Validation Zod — LoginSchema ────────────────────────────────────

describe("LoginSchema (Zod)", () => {
  it("doit valider des identifiants corrects", () => {
    const result = LoginSchema.safeParse({ email: "demo@analytics.io", password: "demo1234" });
    expect(result.success).toBe(true);
  });

  it("doit rejeter un email invalide", () => {
    const result = LoginSchema.safeParse({ email: "pas-un-email", password: "demo1234" });
    expect(result.success).toBe(false);
  });

  it("doit rejeter un mot de passe trop court (< 8 chars)", () => {
    const result = LoginSchema.safeParse({ email: "demo@analytics.io", password: "abc" });
    expect(result.success).toBe(false);
  });

  it("doit rejeter un mot de passe trop long (> 128 chars)", () => {
    const result = LoginSchema.safeParse({
      email: "demo@analytics.io",
      password: "a".repeat(129),
    });
    expect(result.success).toBe(false);
  });

  it("doit rejeter un objet vide", () => {
    const result = LoginSchema.safeParse({});
    expect(result.success).toBe(false);
  });
});

// ─── TESTS : Cas limites & valeurs extrêmes ───────────────────────────────────

describe("Cas limites & dépassements", () => {
  it("formatCurrency doit gérer Number.MAX_SAFE_INTEGER sans crash", () => {
    expect(() => formatCurrency(Number.MAX_SAFE_INTEGER)).not.toThrow();
  });

  it("calcDelta doit gérer des valeurs négatives (ex: churn inversé)", () => {
    const delta = calcDelta(-0.4, -0.8); // amélioration du churn
    expect(typeof delta).toBe("number");
    expect(isFinite(delta)).toBe(true);
  });

  it("calcConversionRate ne doit pas dépasser 100%", () => {
    const rate = calcConversionRate(5000, 4000); // plus de conversions que de sessions → anomalie
    expect(rate).toBeLessThanOrEqual(100);
  });

  it("getPerformanceColor avec target très petit doit fonctionner", () => {
    const color = getPerformanceColor(1, 0.001);
    expect(["green", "amber", "red"]).toContain(color);
  });

  it("formatNumber doit gérer Infinity sans crash", () => {
    const result = formatNumber(Infinity);
    expect(typeof result).toBe("string");
  });

  it("calcDelta avec valeur précédente = 0 et actuelle = 0 → 0", () => {
    expect(calcDelta(0, 0)).toBe(0);
  });

  it("alertes : bounceRate 61% doit déclencher la couleur rouge", () => {
    const color = getPerformanceColor(100 - 61, 100); // 39% de bon vs objectif 100%
    expect(color).toBe("red");
  });

  it("alertes : conversionRate 1.5% doit être < 2 (seuil d'alerte)", () => {
    const rate = calcConversionRate(15, 1000);
    expect(rate).toBeLessThan(2);
  });
});

// ─── TESTS : WebSocket payload validation ────────────────────────────────────

describe("WebSocket — validation des payloads", () => {
  const KPIUpdateSchema = z.object({
    type: z.literal("kpi:update"),
    data: KPISnapshotSchema,
    timestamp: z.number().positive(),
  });

  const LiveEventSchema = z.object({
    type: z.literal("event:live"),
    eventType: z.enum(["sale", "signup", "traffic_spike"]),
    message: z.string().min(1).max(200),
    amount: z.number().optional(),
    region: z.string().optional(),
  });

  it("doit valider un payload kpi:update valide", () => {
    const payload = {
      type: "kpi:update" as const,
      data: {
        revenue: 2470000,
        transactions: 18342,
        activeUsers: 4219,
        conversionRate: 3.5,
        bounceRate: 42.1,
        arpu: 134,
        period: "30d" as const,
        region: "All" as const,
        category: "All" as const,
      },
      timestamp: Date.now(),
    };
    const result = KPIUpdateSchema.safeParse(payload);
    expect(result.success).toBe(true);
  });

  it("doit valider un événement live de type 'sale'", () => {
    const event = {
      type: "event:live" as const,
      eventType: "sale" as const,
      message: "New B2B deal closed — €4,200",
      amount: 4200,
      region: "Europe",
    };
    const result = LiveEventSchema.safeParse(event);
    expect(result.success).toBe(true);
  });

  it("doit rejeter un eventType inconnu dans le flux live", () => {
    const event = {
      type: "event:live",
      eventType: "unknown_event",
      message: "Something happened",
    };
    const result = LiveEventSchema.safeParse(event);
    expect(result.success).toBe(false);
  });

  it("doit rejeter un payload kpi:update avec timestamp manquant", () => {
    const result = KPIUpdateSchema.safeParse({ type: "kpi:update", data: {} });
    expect(result.success).toBe(false);
  });
});