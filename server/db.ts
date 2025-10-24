import { eq, and, desc, gte, lte } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";
import {
  InsertUser,
  users,
  chamas,
  chamaMembers,
  contributions,
  chamaWallets,
  investments,
  aiInsights,
  auditLogs,
  chamaVotes,
  memberVotes,
  marketInstruments,
} from "../drizzle/schema";
import { ENV } from "./_core/env";

let _db: ReturnType<typeof drizzle> | null = null;

export async function getDb() {
  if (!_db && process.env.DATABASE_URL) {
    try {
      _db = drizzle(process.env.DATABASE_URL);
    } catch (error) {
      console.warn("[Database] Failed to connect:", error);
      _db = null;
    }
  }
  return _db;
}

export async function upsertUser(user: InsertUser): Promise<void> {
  if (!user.openId) {
    throw new Error("User openId is required for upsert");
  }

  const db = await getDb();
  if (!db) {
    console.warn("[Database] Cannot upsert user: database not available");
    return;
  }

  try {
    const values: InsertUser = {
      openId: user.openId,
    };
    const updateSet: Record<string, unknown> = {};

    const textFields = ["name", "email", "phone", "loginMethod"] as const;
    type TextField = (typeof textFields)[number];

    const assignNullable = (field: TextField) => {
      const value = user[field];
      if (value === undefined) return;
      const normalized = value ?? null;
      values[field] = normalized;
      updateSet[field] = normalized;
    };

    textFields.forEach(assignNullable);

    if (user.lastSignedIn !== undefined) {
      values.lastSignedIn = user.lastSignedIn;
      updateSet.lastSignedIn = user.lastSignedIn;
    }
    if (user.role !== undefined) {
      values.role = user.role;
      updateSet.role = user.role;
    } else if (user.openId === ENV.ownerId) {
      values.role = "admin";
      updateSet.role = "admin";
    }

    if (!values.lastSignedIn) {
      values.lastSignedIn = new Date();
    }

    if (Object.keys(updateSet).length === 0) {
      updateSet.lastSignedIn = new Date();
    }

    await db.insert(users).values(values).onDuplicateKeyUpdate({
      set: updateSet,
    });
  } catch (error) {
    console.error("[Database] Failed to upsert user:", error);
    throw error;
  }
}

export async function getUser(openId: string) {
  const db = await getDb();
  if (!db) {
    console.warn("[Database] Cannot get user: database not available");
    return undefined;
  }

  const result = await db
    .select()
    .from(users)
    .where(eq(users.openId, openId))
    .limit(1);

  return result.length > 0 ? result[0] : undefined;
}

export async function getUserById(userId: number) {
  const db = await getDb();
  if (!db) return undefined;

  const result = await db.select().from(users).where(eq(users.id, userId)).limit(1);
  return result.length > 0 ? result[0] : undefined;
}

// CHAMA QUERIES

export async function createChama(data: {
  name: string;
  description?: string;
  adminId: number;
  contributionFrequency: string;
  contributionAmount: number;
  savingsGoal?: number;
  riskProfile?: string;
}) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  const result = await db.insert(chamas).values({
    name: data.name,
    description: data.description,
    adminId: data.adminId,
    contributionFrequency: data.contributionFrequency as any,
    contributionAmount: data.contributionAmount,
    savingsGoal: data.savingsGoal || 0,
    riskProfile: (data.riskProfile || "moderate") as any,
  });

  const chamaId = result[0].insertId as number;

  // Create wallet for chama
  await db.insert(chamaWallets).values({
    chamaId,
    balance: 0,
    investedAmount: 0,
    idleAmount: 0,
  });

  // Add admin as member
  await db.insert(chamaMembers).values({
    chamaId,
    userId: data.adminId,
    role: "admin",
  });

  return chamaId;
}

export async function getChamaById(chamaId: number) {
  const db = await getDb();
  if (!db) return undefined;

  const result = await db.select().from(chamas).where(eq(chamas.id, chamaId)).limit(1);
  return result.length > 0 ? result[0] : undefined;
}

export async function getUserChamas(userId: number) {
  const db = await getDb();
  if (!db) return [];

  const result = await db
    .select()
    .from(chamas)
    .innerJoin(chamaMembers, eq(chamas.id, chamaMembers.chamaId))
    .where(eq(chamaMembers.userId, userId));

  return result.map((r) => r.chamas);
}

export async function getChamaMembersWithDetails(chamaId: number) {
  const db = await getDb();
  if (!db) return [];

  const result = await db
    .select()
    .from(chamaMembers)
    .innerJoin(users, eq(chamaMembers.userId, users.id))
    .where(eq(chamaMembers.chamaId, chamaId));

  return result.map((r) => ({
    ...r.chama_members,
    user: r.users,
  }));
}

export async function addChamaMember(chamaId: number, userId: number, role: string = "member") {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  await db.insert(chamaMembers).values({
    chamaId,
    userId,
    role: role as any,
  });
}

// CONTRIBUTION QUERIES

export async function recordContribution(data: {
  chamaId: number;
  memberId: number;
  userId: number;
  amount: number;
  paymentMethod: string;
  transactionRef?: string;
}) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  const result = await db.insert(contributions).values({
    chamaId: data.chamaId,
    memberId: data.memberId,
    userId: data.userId,
    amount: data.amount,
    paymentMethod: data.paymentMethod as any,
    transactionRef: data.transactionRef,
    status: "confirmed",
    confirmedAt: new Date(),
  });

  // Update wallet balance
  const wallet = await db
    .select()
    .from(chamaWallets)
    .where(eq(chamaWallets.chamaId, data.chamaId))
    .limit(1);

  if (wallet.length > 0) {
    const walletData = wallet[0];
    const newBalance = (walletData.balance || 0) + data.amount;
    const newIdle = (walletData.idleAmount || 0) + data.amount;

    await db
      .update(chamaWallets)
      .set({
        balance: newBalance,
        idleAmount: newIdle,
      })
      .where(eq(chamaWallets.chamaId, data.chamaId));
  }

  // Update member total contributions
  const memberData = await db
    .select()
    .from(chamaMembers)
    .where(eq(chamaMembers.id, data.memberId))
    .limit(1);
  
  if (memberData.length > 0) {
    const memberInfo = memberData[0];
    await db
      .update(chamaMembers)
      .set({
        totalContributions: (memberInfo.totalContributions || 0) + data.amount,
      })
      .where(eq(chamaMembers.id, data.memberId));
  }

  return result[0].insertId;
}

export async function getChamaContributions(chamaId: number, limit: number = 50) {
  const db = await getDb();
  if (!db) return [];

  const result = await db
    .select()
    .from(contributions)
    .where(eq(contributions.chamaId, chamaId))
    .orderBy(desc(contributions.createdAt))
    .limit(limit);

  return result;
}

// WALLET QUERIES

export async function getChamaWallet(chamaId: number) {
  const db = await getDb();
  if (!db) return undefined;

  const result = await db
    .select()
    .from(chamaWallets)
    .where(eq(chamaWallets.chamaId, chamaId))
    .limit(1);

  return result.length > 0 ? result[0] : undefined;
}

// INVESTMENT QUERIES

export async function recordInvestment(data: {
  chamaId: number;
  instrumentId: number;
  amount: number;
  units?: number;
  purchasePrice?: number;
  maturityDate?: Date;
  expectedReturn?: number;
}) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  const result = await db.insert(investments).values({
    chamaId: data.chamaId,
    instrumentId: data.instrumentId,
    amount: data.amount,
    units: data.units,
    purchasePrice: data.purchasePrice,
    maturityDate: data.maturityDate,
    expectedReturn: data.expectedReturn,
    status: "active",
  });

  // Update wallet
  const wallet = await getChamaWallet(data.chamaId);
  if (wallet) {
    const investedAmount = wallet.investedAmount || 0;
    const idleAmount = wallet.idleAmount || 0;
    await db
      .update(chamaWallets)
      .set({
        investedAmount: investedAmount + data.amount,
        idleAmount: Math.max(0, idleAmount - data.amount),
      })
      .where(eq(chamaWallets.chamaId, data.chamaId));
  }

  return result[0].insertId;
}

export async function getChamaInvestments(chamaId: number) {
  const db = await getDb();
  if (!db) return [];

  const result = await db
    .select()
    .from(investments)
    .innerJoin(marketInstruments, eq(investments.instrumentId, marketInstruments.id))
    .where(eq(investments.chamaId, chamaId))
    .orderBy(desc(investments.createdAt));

  return result.map((r) => ({
    ...r.investments,
    instrument: r.market_instruments,
  }));
}

// AI INSIGHTS QUERIES

export async function createAIInsight(data: {
  chamaId?: number;
  userId?: number;
  type: string;
  title: string;
  content: string;
  recommendation?: string;
  confidence?: number;
  metadata?: any;
}) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  const result = await db.insert(aiInsights).values({
    chamaId: data.chamaId,
    userId: data.userId,
    type: data.type as any,
    title: data.title,
    content: data.content,
    recommendation: data.recommendation,
    confidence: data.confidence,
    metadata: data.metadata,
  });

  return result[0].insertId;
}

export async function getUserAIInsights(userId: number, limit: number = 10) {
  const db = await getDb();
  if (!db) return [];

  const result = await db
    .select()
    .from(aiInsights)
    .where(eq(aiInsights.userId, userId))
    .orderBy(desc(aiInsights.createdAt))
    .limit(limit);

  return result;
}

// AUDIT LOG QUERIES

export async function logAuditAction(data: {
  chamaId?: number;
  userId?: number;
  action: string;
  entityType: string;
  entityId?: string;
  changes?: any;
  ipAddress?: string;
  userAgent?: string;
}) {
  const db = await getDb();
  if (!db) return;

  await db.insert(auditLogs).values({
    chamaId: data.chamaId,
    userId: data.userId,
    action: data.action,
    entityType: data.entityType,
    entityId: data.entityId,
    changes: data.changes,
    ipAddress: data.ipAddress,
    userAgent: data.userAgent,
  });
}

// VOTE QUERIES

export async function createVote(data: {
  chamaId: number;
  proposalId: string;
  proposalType: string;
  title: string;
  description?: string;
  closesAt: Date;
  requiredQuorum?: number;
}) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  const result = await db.insert(chamaVotes).values({
    chamaId: data.chamaId,
    proposalId: data.proposalId,
    proposalType: data.proposalType as any,
    title: data.title,
    description: data.description,
    closesAt: data.closesAt,
    requiredQuorum: data.requiredQuorum || 50,
    status: "open",
  });

  return result[0].insertId;
}

export async function recordMemberVote(data: {
  voteId: number;
  memberId: number;
  userId: number;
  voteChoice: string;
}) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  await db.insert(memberVotes).values({
    voteId: data.voteId,
    memberId: data.memberId,
    userId: data.userId,
    voteChoice: data.voteChoice as any,
  });

  // Update vote counts
  const votes = await db
    .select()
    .from(memberVotes)
    .where(eq(memberVotes.voteId, data.voteId));

  const forCount = votes.filter((v) => v.voteChoice === "for").length;
  const againstCount = votes.filter((v) => v.voteChoice === "against").length;
  const abstainCount = votes.filter((v) => v.voteChoice === "abstain").length;

  await db
    .update(chamaVotes)
    .set({
      votesFor: forCount,
      votesAgainst: againstCount,
      votesAbstain: abstainCount,
    })
    .where(eq(chamaVotes.id, data.voteId));
}

// MARKET INSTRUMENTS QUERIES

export async function getMarketInstruments(type?: string) {
  const db = await getDb();
  if (!db) return [];

  let query = db.select().from(marketInstruments).where(eq(marketInstruments.isActive, true));

  if (type) {
    query = db
      .select()
      .from(marketInstruments)
      .where(and(eq(marketInstruments.isActive, true), eq(marketInstruments.type, type as any)));
  }

  return query;
}

export async function getMarketInstrumentById(instrumentId: number) {
  const db = await getDb();
  if (!db) return undefined;

  const result = await db
    .select()
    .from(marketInstruments)
    .where(eq(marketInstruments.id, instrumentId))
    .limit(1);

  return result.length > 0 ? result[0] : undefined;
}

