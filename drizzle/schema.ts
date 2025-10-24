import {
  int,
  mysqlEnum,
  mysqlTable,
  text,
  timestamp,
  varchar,
  decimal,
  boolean,
  json,
  index,
} from "drizzle-orm/mysql-core";

/**
 * Core user table backing auth flow.
 * Extend this file with additional tables as your product grows.
 */
export const users = mysqlTable(
  "users",
  {
    id: int("id").autoincrement().primaryKey(),
    openId: varchar("openId", { length: 64 }).notNull().unique(),
    name: text("name"),
    email: varchar("email", { length: 320 }).unique(),
    phone: varchar("phone", { length: 20 }),
    loginMethod: varchar("loginMethod", { length: 64 }),
    role: mysqlEnum("role", ["user", "admin"]).default("user").notNull(),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
    lastSignedIn: timestamp("lastSignedIn").defaultNow().notNull(),
  },
  (table) => ({
    emailIdx: index("email_idx").on(table.email),
    openIdIdx: index("openId_idx").on(table.openId),
  })
);

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;

/**
 * Chama (group savings) table
 * Represents a digital chama/group with members, goals, and contribution rules
 */
export const chamas = mysqlTable(
  "chamas",
  {
    id: int("id").autoincrement().primaryKey(),
    name: varchar("name", { length: 255 }).notNull(),
    description: text("description"),
    adminId: int("adminId").notNull(),
    status: mysqlEnum("status", ["active", "inactive", "archived"]).default("active").notNull(),
    savingsGoal: int("savingsGoal").default(0), // in cents (KES)
    contributionFrequency: mysqlEnum("contributionFrequency", [
      "daily",
      "weekly",
      "biweekly",
      "monthly",
      "quarterly",
      "annual",
    ]).notNull(),
    contributionAmount: int("contributionAmount").notNull(), // in cents
    minMembers: int("minMembers").default(2),
    maxMembers: int("maxMembers"),
    riskProfile: mysqlEnum("riskProfile", ["conservative", "moderate", "aggressive"]).default(
      "moderate"
    ),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  },
  (table) => ({
    adminIdx: index("chama_admin_idx").on(table.adminId),
    statusIdx: index("chama_status_idx").on(table.status),
  })
);

export type Chama = typeof chamas.$inferSelect;
export type InsertChama = typeof chamas.$inferInsert;

/**
 * Chama members table
 * Links users to chamas with specific roles
 */
export const chamaMembers = mysqlTable(
  "chama_members",
  {
    id: int("id").autoincrement().primaryKey(),
    chamaId: int("chamaId").notNull(),
    userId: int("userId").notNull(),
    role: mysqlEnum("role", ["admin", "treasurer", "member"]).default("member").notNull(),
    joinedAt: timestamp("joinedAt").defaultNow().notNull(),
    status: mysqlEnum("status", ["active", "inactive", "suspended"]).default("active").notNull(),
    totalContributions: int("totalContributions").default(0), // in cents
    missedContributions: int("missedContributions").default(0),
  },
  (table) => ({
    chamaIdx: index("member_chama_idx").on(table.chamaId),
    userIdx: index("member_user_idx").on(table.userId),
    chamaUserIdx: index("member_chama_user_idx").on(table.chamaId, table.userId),
  })
);

export type ChamaMember = typeof chamaMembers.$inferSelect;
export type InsertChamaMember = typeof chamaMembers.$inferInsert;

/**
 * Contributions table
 * Tracks all contributions made by members
 */
export const contributions = mysqlTable(
  "contributions",
  {
    id: int("id").autoincrement().primaryKey(),
    chamaId: int("chamaId").notNull(),
    memberId: int("memberId").notNull(),
    userId: int("userId").notNull(),
    amount: int("amount").notNull(), // in cents
    paymentMethod: mysqlEnum("paymentMethod", ["mpesa", "airtel", "bank", "cash", "manual"]).notNull(),
    transactionRef: varchar("transactionRef", { length: 255 }),
    status: mysqlEnum("status", ["pending", "confirmed", "failed", "reversed"]).default("pending").notNull(),
    scheduledDate: timestamp("scheduledDate"),
    confirmedAt: timestamp("confirmedAt"),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  (table) => ({
    chamaIdx: index("contrib_chama_idx").on(table.chamaId),
    memberIdx: index("contrib_member_idx").on(table.memberId),
    userIdx: index("contrib_user_idx").on(table.userId),
    statusIdx: index("contrib_status_idx").on(table.status),
  })
);

export type Contribution = typeof contributions.$inferSelect;
export type InsertContribution = typeof contributions.$inferInsert;

/**
 * Chama wallets table
 * Unified group wallet for each chama
 */
export const chamaWallets = mysqlTable(
  "chama_wallets",
  {
    id: int("id").autoincrement().primaryKey(),
    chamaId: int("chamaId").notNull().unique(),
    balance: int("balance").default(0), // in cents
    investedAmount: int("investedAmount").default(0), // in cents
    idleAmount: int("idleAmount").default(0), // in cents
    lastUpdated: timestamp("lastUpdated").defaultNow().onUpdateNow().notNull(),
  },
  (table) => ({
    chamaIdx: index("wallet_chama_idx").on(table.chamaId),
  })
);

export type ChamaWallet = typeof chamaWallets.$inferSelect;
export type InsertChamaWallet = typeof chamaWallets.$inferInsert;

/**
 * Market instruments table
 * Available investment products (T-bills, bonds, unit trusts, stocks)
 */
export const marketInstruments = mysqlTable(
  "market_instruments",
  {
    id: int("id").autoincrement().primaryKey(),
    name: varchar("name", { length: 255 }).notNull(),
    type: mysqlEnum("type", ["tbill", "bond", "unitTrust", "stock", "sacco"]).notNull(),
    symbol: varchar("symbol", { length: 50 }).unique(),
    issuer: varchar("issuer", { length: 255 }),
    currentYield: int("currentYield"), // basis points (e.g., 600 = 6%)
    maturityDate: timestamp("maturityDate"),
    minInvestment: int("minInvestment"), // in cents
    liquidity: mysqlEnum("liquidity", ["high", "medium", "low"]).default("medium"),
    riskLevel: mysqlEnum("riskLevel", ["low", "medium", "high"]).default("medium"),
    description: text("description"),
    isActive: boolean("isActive").default(true),
    lastUpdated: timestamp("lastUpdated").defaultNow().onUpdateNow().notNull(),
  },
  (table) => ({
    typeIdx: index("instrument_type_idx").on(table.type),
    symbolIdx: index("instrument_symbol_idx").on(table.symbol),
  })
);

export type MarketInstrument = typeof marketInstruments.$inferSelect;
export type InsertMarketInstrument = typeof marketInstruments.$inferInsert;

/**
 * Investments table
 * Tracks chama investments in various instruments
 */
export const investments = mysqlTable(
  "investments",
  {
    id: int("id").autoincrement().primaryKey(),
    chamaId: int("chamaId").notNull(),
    instrumentId: int("instrumentId").notNull(),
    amount: int("amount").notNull(), // in cents
    units: int("units"), // for unit trusts/stocks
    purchasePrice: int("purchasePrice"), // in cents per unit
    purchaseDate: timestamp("purchaseDate").defaultNow().notNull(),
    maturityDate: timestamp("maturityDate"),
    status: mysqlEnum("status", ["active", "matured", "liquidated", "cancelled"]).default("active").notNull(),
    expectedReturn: int("expectedReturn"), // in cents
    actualReturn: int("actualReturn"), // in cents
    brokerRef: varchar("brokerRef", { length: 255 }),
    notes: text("notes"),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  },
  (table) => ({
    chamaIdx: index("invest_chama_idx").on(table.chamaId),
    instrumentIdx: index("invest_instrument_idx").on(table.instrumentId),
    statusIdx: index("invest_status_idx").on(table.status),
  })
);

export type Investment = typeof investments.$inferSelect;
export type InsertInvestment = typeof investments.$inferInsert;

/**
 * Chama meetings table
 * Records live collaboration meetings with transcripts and decisions
 */
export const chamaMeetings = mysqlTable(
  "chama_meetings",
  {
    id: int("id").autoincrement().primaryKey(),
    chamaId: int("chamaId").notNull(),
    title: varchar("title", { length: 255 }).notNull(),
    description: text("description"),
    scheduledAt: timestamp("scheduledAt").notNull(),
    startedAt: timestamp("startedAt"),
    endedAt: timestamp("endedAt"),
    status: mysqlEnum("status", ["scheduled", "ongoing", "completed", "cancelled"]).default("scheduled").notNull(),
    agendaItems: json("agendaItems"), // JSON array of agenda items
    transcript: text("transcript"), // AI-generated transcript
    summary: text("summary"), // AI-generated summary
    decisions: json("decisions"), // JSON array of decisions made
    participantCount: int("participantCount").default(0),
    recordingUrl: varchar("recordingUrl", { length: 500 }),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  (table) => ({
    chamaIdx: index("meeting_chama_idx").on(table.chamaId),
    statusIdx: index("meeting_status_idx").on(table.status),
  })
);

export type ChamaMeeting = typeof chamaMeetings.$inferSelect;
export type InsertChamaMeeting = typeof chamaMeetings.$inferInsert;

/**
 * AI Insights table
 * Stores AI-generated insights, recommendations, and predictions
 */
export const aiInsights = mysqlTable(
  "ai_insights",
  {
    id: int("id").autoincrement().primaryKey(),
    chamaId: int("chamaId"),
    userId: int("userId"),
    type: mysqlEnum("type", [
      "advisory",
      "trend",
      "alert",
      "nudge",
      "education",
      "prediction",
    ]).notNull(),
    title: varchar("title", { length: 255 }).notNull(),
    content: text("content").notNull(),
    recommendation: text("recommendation"),
    confidence: int("confidence"), // 0-100
    metadata: json("metadata"), // Additional context
    isRead: boolean("isRead").default(false),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  (table) => ({
    chamaIdx: index("insight_chama_idx").on(table.chamaId),
    userIdx: index("insight_user_idx").on(table.userId),
    typeIdx: index("insight_type_idx").on(table.type),
  })
);

export type AIInsight = typeof aiInsights.$inferSelect;
export type InsertAIInsight = typeof aiInsights.$inferInsert;

/**
 * AI Lessons table
 * Personalized learning content generated for members
 */
export const aiLessons = mysqlTable(
  "ai_lessons",
  {
    id: int("id").autoincrement().primaryKey(),
    userId: int("userId").notNull(),
    chamaId: int("chamaId"),
    topic: varchar("topic", { length: 255 }).notNull(),
    content: text("content").notNull(),
    difficulty: mysqlEnum("difficulty", ["beginner", "intermediate", "advanced"]).default("beginner"),
    estimatedDuration: int("estimatedDuration"), // in minutes
    visualContent: text("visualContent"), // JSON with infographic data
    isCompleted: boolean("isCompleted").default(false),
    completedAt: timestamp("completedAt"),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  (table) => ({
    userIdx: index("lesson_user_idx").on(table.userId),
    chamaIdx: index("lesson_chama_idx").on(table.chamaId),
  })
);

export type AILesson = typeof aiLessons.$inferSelect;
export type InsertAILesson = typeof aiLessons.$inferInsert;

/**
 * Behavior signals table
 * Tracks user behavior for AI-driven nudges and personalization
 */
export const behaviorSignals = mysqlTable(
  "behavior_signals",
  {
    id: int("id").autoincrement().primaryKey(),
    userId: int("userId").notNull(),
    chamaId: int("chamaId"),
    eventType: varchar("eventType", { length: 100 }).notNull(),
    eventData: json("eventData"),
    timestamp: timestamp("timestamp").defaultNow().notNull(),
  },
  (table) => ({
    userIdx: index("signal_user_idx").on(table.userId),
    chamaIdx: index("signal_chama_idx").on(table.chamaId),
    eventIdx: index("signal_event_idx").on(table.eventType),
  })
);

export type BehaviorSignal = typeof behaviorSignals.$inferSelect;
export type InsertBehaviorSignal = typeof behaviorSignals.$inferInsert;

/**
 * Audit logs table
 * Immutable record of all significant actions for compliance
 */
export const auditLogs = mysqlTable(
  "audit_logs",
  {
    id: int("id").autoincrement().primaryKey(),
    chamaId: int("chamaId"),
    userId: int("userId"),
    action: varchar("action", { length: 255 }).notNull(),
    entityType: varchar("entityType", { length: 100 }).notNull(),
    entityId: varchar("entityId", { length: 255 }),
    changes: json("changes"), // Before/after values
    ipAddress: varchar("ipAddress", { length: 45 }),
    userAgent: text("userAgent"),
    timestamp: timestamp("timestamp").defaultNow().notNull(),
  },
  (table) => ({
    chamaIdx: index("audit_chama_idx").on(table.chamaId),
    userIdx: index("audit_user_idx").on(table.userId),
    actionIdx: index("audit_action_idx").on(table.action),
  })
);

export type AuditLog = typeof auditLogs.$inferSelect;
export type InsertAuditLog = typeof auditLogs.$inferInsert;

/**
 * Chama votes table
 * Records votes on investment decisions and group actions
 */
export const chamaVotes = mysqlTable(
  "chama_votes",
  {
    id: int("id").autoincrement().primaryKey(),
    chamaId: int("chamaId").notNull(),
    proposalId: varchar("proposalId", { length: 255 }).notNull(),
    proposalType: mysqlEnum("proposalType", ["investment", "payout", "rule_change", "member_action"]).notNull(),
    title: varchar("title", { length: 255 }).notNull(),
    description: text("description"),
    status: mysqlEnum("status", ["open", "closed", "executed"]).default("open").notNull(),
    votesFor: int("votesFor").default(0),
    votesAgainst: int("votesAgainst").default(0),
    votesAbstain: int("votesAbstain").default(0),
    requiredQuorum: int("requiredQuorum").default(50), // percentage
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    closesAt: timestamp("closesAt"),
    executedAt: timestamp("executedAt"),
  },
  (table) => ({
    chamaIdx: index("vote_chama_idx").on(table.chamaId),
    statusIdx: index("vote_status_idx").on(table.status),
  })
);

export type ChamaVote = typeof chamaVotes.$inferSelect;
export type InsertChamaVote = typeof chamaVotes.$inferInsert;

/**
 * Member votes table
 * Individual votes on proposals
 */
export const memberVotes = mysqlTable(
  "member_votes",
  {
    id: int("id").autoincrement().primaryKey(),
    voteId: int("voteId").notNull(),
    memberId: int("memberId").notNull(),
    userId: int("userId").notNull(),
    voteChoice: mysqlEnum("voteChoice", ["for", "against", "abstain"]).notNull(),
    votedAt: timestamp("votedAt").defaultNow().notNull(),
  },
  (table) => ({
    voteIdx: index("mvote_vote_idx").on(table.voteId),
    memberIdx: index("mvote_member_idx").on(table.memberId),
    userIdx: index("mvote_user_idx").on(table.userId),
  })
);

export type MemberVote = typeof memberVotes.$inferSelect;
export type InsertMemberVote = typeof memberVotes.$inferInsert;

