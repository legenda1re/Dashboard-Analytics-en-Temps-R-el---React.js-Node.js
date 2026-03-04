/**
 * auth.service.test.ts
 * Tests unitaires & d'intégration pour le service d'authentification
 * Stack : Vitest + Supertest + Prisma (mock) + bcrypt + JWT
 */

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import { AuthService } from "../src/services/authService";
import { prisma } from "../src/utils/prismaClient";

// ─── Mocks ────────────────────────────────────────────────────────────────────

vi.mock("../src/utils/prismaClient", () => ({
  prisma: {
    user: {
      findUnique: vi.fn(),
      create: vi.fn(),
    },
  },
}));

const JWT_SECRET = "test_secret_key_long_random";
process.env.JWT_SECRET = JWT_SECRET;
process.env.NODE_ENV = "test";

// ─── Fixtures ────────────────────────────────────────────────────────────────

const mockHashedPassword = bcrypt.hashSync("demo1234", 12);

const mockUser = {
  id: "user-uuid-001",
  email: "demo@analytics.io",
  password: mockHashedPassword,
  name: "Demo User",
  createdAt: new Date("2024-01-15T10:00:00Z"),
  updatedAt: new Date("2024-01-15T10:00:00Z"),
};

// ─── Tests : hashPassword ─────────────────────────────────────────────────────

describe("AuthService.hashPassword", () => {
  it("doit hacher un mot de passe avec bcrypt (12 rounds)", async () => {
    const hashed = await AuthService.hashPassword("monMotDePasse123");
    expect(hashed).not.toBe("monMotDePasse123");
    expect(hashed.startsWith("$2b$12$")).toBe(true);
  });

  it("deux hachages du même mot de passe doivent être différents (salt)", async () => {
    const hash1 = await AuthService.hashPassword("samePassword");
    const hash2 = await AuthService.hashPassword("samePassword");
    expect(hash1).not.toBe(hash2);
  });

  it("doit rejeter un mot de passe vide", async () => {
    await expect(AuthService.hashPassword("")).rejects.toThrow();
  });

  it("doit gérer un mot de passe très long (512 chars)", async () => {
    const longPassword = "a".repeat(512);
    const hashed = await AuthService.hashPassword(longPassword);
    expect(hashed).toBeTruthy();
    expect(typeof hashed).toBe("string");
  });
});

// ─── Tests : comparePassword ──────────────────────────────────────────────────

describe("AuthService.comparePassword", () => {
  it("doit retourner true pour un mot de passe correct", async () => {
    const result = await AuthService.comparePassword("demo1234", mockHashedPassword);
    expect(result).toBe(true);
  });

  it("doit retourner false pour un mot de passe incorrect", async () => {
    const result = await AuthService.comparePassword("mauvaisMotDePasse", mockHashedPassword);
    expect(result).toBe(false);
  });

  it("doit retourner false pour une chaîne vide", async () => {
    const result = await AuthService.comparePassword("", mockHashedPassword);
    expect(result).toBe(false);
  });

  it("doit être case-sensitive", async () => {
    const result = await AuthService.comparePassword("DEMO1234", mockHashedPassword);
    expect(result).toBe(false);
  });
});

// ─── Tests : generateToken ────────────────────────────────────────────────────

describe("AuthService.generateToken", () => {
  it("doit générer un token JWT valide", () => {
    const token = AuthService.generateToken(mockUser.id, mockUser.email);
    expect(token).toBeTruthy();
    expect(typeof token).toBe("string");
    expect(token.split(".").length).toBe(3); // header.payload.signature
  });

  it("le token doit contenir userId et email dans le payload", () => {
    const token = AuthService.generateToken(mockUser.id, mockUser.email);
    const decoded = jwt.verify(token, JWT_SECRET) as jwt.JwtPayload;
    expect(decoded.userId).toBe(mockUser.id);
    expect(decoded.email).toBe(mockUser.email);
  });

  it("le token doit expirer dans 7 jours", () => {
    const token = AuthService.generateToken(mockUser.id, mockUser.email);
    const decoded = jwt.verify(token, JWT_SECRET) as jwt.JwtPayload;
    const now = Math.floor(Date.now() / 1000);
    const sevenDaysInSeconds = 7 * 24 * 60 * 60;
    expect(decoded.exp! - now).toBeCloseTo(sevenDaysInSeconds, -2);
  });

  it("doit lever une erreur avec un secret invalide lors de la vérification", () => {
    const token = AuthService.generateToken(mockUser.id, mockUser.email);
    expect(() => jwt.verify(token, "mauvais_secret")).toThrow();
  });
});

// ─── Tests : verifyToken ──────────────────────────────────────────────────────

describe("AuthService.verifyToken", () => {
  it("doit retourner le payload pour un token valide", () => {
    const token = AuthService.generateToken(mockUser.id, mockUser.email);
    const payload = AuthService.verifyToken(token);
    expect(payload).not.toBeNull();
    expect(payload!.userId).toBe(mockUser.id);
  });

  it("doit retourner null pour un token expiré", () => {
    const expiredToken = jwt.sign(
      { userId: mockUser.id, email: mockUser.email },
      JWT_SECRET,
      { expiresIn: -1 }
    );
    const payload = AuthService.verifyToken(expiredToken);
    expect(payload).toBeNull();
  });

  it("doit retourner null pour un token malformé", () => {
    const payload = AuthService.verifyToken("token.invalide.ici");
    expect(payload).toBeNull();
  });

  it("doit retourner null pour une chaîne vide", () => {
    const payload = AuthService.verifyToken("");
    expect(payload).toBeNull();
  });
});

// ─── Tests : login ────────────────────────────────────────────────────────────

describe("AuthService.login", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("doit retourner un token et l'utilisateur pour des identifiants valides", async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue(mockUser as any);

    const result = await AuthService.login("demo@analytics.io", "demo1234");

    expect(result.token).toBeTruthy();
    expect(result.user.email).toBe("demo@analytics.io");
    expect(result.user).not.toHaveProperty("password"); // le mot de passe ne doit jamais être renvoyé
  });

  it("doit lever une erreur si l'utilisateur n'existe pas", async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue(null);

    await expect(
      AuthService.login("inexistant@test.io", "demo1234")
    ).rejects.toThrow("Identifiants invalides");
  });

  it("doit lever une erreur si le mot de passe est incorrect", async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue(mockUser as any);

    await expect(
      AuthService.login("demo@analytics.io", "mauvaisMotDePasse")
    ).rejects.toThrow("Identifiants invalides");
  });

  it("doit normaliser l'email en minuscules", async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue(mockUser as any);

    await AuthService.login("DEMO@ANALYTICS.IO", "demo1234");

    expect(prisma.user.findUnique).toHaveBeenCalledWith({
      where: { email: "demo@analytics.io" },
    });
  });

  it("doit appeler prisma.user.findUnique avec le bon email", async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue(null);

    try {
      await AuthService.login("test@test.io", "password");
    } catch {}

    expect(prisma.user.findUnique).toHaveBeenCalledTimes(1);
    expect(prisma.user.findUnique).toHaveBeenCalledWith({
      where: { email: "test@test.io" },
    });
  });
});

// ─── Tests : register ────────────────────────────────────────────────────────

describe("AuthService.register", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("doit créer un utilisateur et retourner un token", async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue(null);
    vi.mocked(prisma.user.create).mockResolvedValue({
      ...mockUser,
      email: "nouveau@test.io",
    } as any);

    const result = await AuthService.register("Nouveau User", "nouveau@test.io", "password123");

    expect(result.token).toBeTruthy();
    expect(prisma.user.create).toHaveBeenCalledTimes(1);
  });

  it("doit lever une erreur si l'email est déjà utilisé", async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue(mockUser as any);

    await expect(
      AuthService.register("Test", "demo@analytics.io", "password123")
    ).rejects.toThrow("Email déjà utilisé");
  });

  it("le mot de passe stocké doit être haché, pas en clair", async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue(null);
    vi.mocked(prisma.user.create).mockResolvedValue(mockUser as any);

    await AuthService.register("User", "new@test.io", "monSecret");

    const createCall = vi.mocked(prisma.user.create).mock.calls[0][0];
    const storedPassword = (createCall as any).data.password;
    expect(storedPassword).not.toBe("monSecret");
    expect(storedPassword.startsWith("$2b$")).toBe(true);
  });

  it("doit rejeter un email invalide", async () => {
    await expect(
      AuthService.register("User", "pas-un-email", "password123")
    ).rejects.toThrow();
  });

  it("doit rejeter un mot de passe de moins de 8 caractères", async () => {
    await expect(
      AuthService.register("User", "user@test.io", "abc")
    ).rejects.toThrow();
  });
});

// ─── Tests : getCurrentUser ───────────────────────────────────────────────────

describe("AuthService.getCurrentUser", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("doit retourner l'utilisateur sans son mot de passe", async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue(mockUser as any);

    const user = await AuthService.getCurrentUser(mockUser.id);

    expect(user).not.toBeNull();
    expect(user!.email).toBe(mockUser.email);
    expect(user).not.toHaveProperty("password");
  });

  it("doit retourner null si l'utilisateur n'existe pas", async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue(null);

    const user = await AuthService.getCurrentUser("id-inexistant");
    expect(user).toBeNull();
  });

  it("doit interroger prisma avec le bon userId", async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue(mockUser as any);

    await AuthService.getCurrentUser("user-uuid-001");

    expect(prisma.user.findUnique).toHaveBeenCalledWith({
      where: { id: "user-uuid-001" },
      select: expect.objectContaining({ password: false }),
    });
  });
});

// ─── Tests : rate limiting simulation ────────────────────────────────────────

describe("AuthService - sécurité & cas limites", () => {
  it("doit gérer les tentatives de login simultanées sans crash", async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue(null);

    const attempts = Array.from({ length: 10 }, () =>
      AuthService.login("attaque@brute.io", "motdepasse").catch(() => null)
    );

    const results = await Promise.all(attempts);
    expect(results.every(r => r === null)).toBe(true);
  });

  it("doit rejeter un token JWT avec un payload injecté", () => {
    const forgedToken = jwt.sign(
      { userId: "admin", email: "hacker@evil.com", role: "superadmin" },
      "mauvais_secret_attaque"
    );
    const payload = AuthService.verifyToken(forgedToken);
    expect(payload).toBeNull();
  });

  it("ne doit pas révéler si l'email existe ou non (timing safe)", async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue(null);
    const t1 = Date.now();
    await AuthService.login("inexistant@test.io", "password").catch(() => {});
    const d1 = Date.now() - t1;

    vi.mocked(prisma.user.findUnique).mockResolvedValue(mockUser as any);
    const t2 = Date.now();
    await AuthService.login("demo@analytics.io", "mauvaismdp").catch(() => {});
    const d2 = Date.now() - t2;

    // Les deux erreurs doivent prendre un temps similaire (bcrypt dans les deux cas)
    expect(Math.abs(d1 - d2)).toBeLessThan(500);
  });
});