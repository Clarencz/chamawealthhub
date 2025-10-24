import { COOKIE_NAME } from "@shared/const";
import { getSessionCookieOptions } from "./_core/cookies";
import { systemRouter } from "./_core/systemRouter";
import { publicProcedure, router, protectedProcedure } from "./_core/trpc";
import { z } from "zod";
import * as db from "./db";
import { invokeLLM } from "./_core/llm";

export const appRouter = router({
  system: systemRouter,

  auth: router({
    me: publicProcedure.query((opts) => opts.ctx.user),
    logout: publicProcedure.mutation(({ ctx }) => {
      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
      return {
        success: true,
      } as const;
    }),
  }),

  // CHAMA OPERATIONS
  chama: router({
    // Create a new chama
    create: protectedProcedure
      .input(
        z.object({
          name: z.string().min(1),
          description: z.string().optional(),
          contributionFrequency: z.enum([
            "daily",
            "weekly",
            "biweekly",
            "monthly",
            "quarterly",
            "annual",
          ]),
          contributionAmount: z.number().int().positive(),
          savingsGoal: z.number().int().optional(),
          riskProfile: z.enum(["conservative", "moderate", "aggressive"]).optional(),
        })
      )
      .mutation(async ({ ctx, input }) => {
        const chamaId = await db.createChama({
          name: input.name,
          description: input.description,
          adminId: ctx.user.id,
          contributionFrequency: input.contributionFrequency,
          contributionAmount: input.contributionAmount,
          savingsGoal: input.savingsGoal,
          riskProfile: input.riskProfile,
        });

        // Log audit action
        await db.logAuditAction({
          chamaId,
          userId: ctx.user.id,
          action: "CREATE_CHAMA",
          entityType: "chama",
          entityId: chamaId.toString(),
        });

        return { id: chamaId, success: true };
      }),

    // Get user's chamas
    list: protectedProcedure.query(async ({ ctx }) => {
      return await db.getUserChamas(ctx.user.id);
    }),

    // Get chama details
    getById: protectedProcedure.input(z.object({ id: z.number() })).query(async ({ input }) => {
      return await db.getChamaById(input.id);
    }),

    // Get chama members
    getMembers: protectedProcedure
      .input(z.object({ chamaId: z.number() }))
      .query(async ({ input }) => {
        return await db.getChamaMembersWithDetails(input.chamaId);
      }),

    // Add member to chama
    addMember: protectedProcedure
      .input(
        z.object({
          chamaId: z.number(),
          userId: z.number(),
          role: z.enum(["admin", "treasurer", "member"]).optional(),
        })
      )
      .mutation(async ({ ctx, input }) => {
        await db.addChamaMember(input.chamaId, input.userId, input.role || "member");

        await db.logAuditAction({
          chamaId: input.chamaId,
          userId: ctx.user.id,
          action: "ADD_MEMBER",
          entityType: "chama_member",
          entityId: input.userId.toString(),
        });

        return { success: true };
      }),

    // Get chama wallet
    getWallet: protectedProcedure
      .input(z.object({ chamaId: z.number() }))
      .query(async ({ input }) => {
        return await db.getChamaWallet(input.chamaId);
      }),

    // Get chama contributions
    getContributions: protectedProcedure
      .input(z.object({ chamaId: z.number(), limit: z.number().optional() }))
      .query(async ({ input }) => {
        return await db.getChamaContributions(input.chamaId, input.limit);
      }),

    // Get chama investments
    getInvestments: protectedProcedure
      .input(z.object({ chamaId: z.number() }))
      .query(async ({ input }) => {
        return await db.getChamaInvestments(input.chamaId);
      }),
  }),

  // CONTRIBUTION OPERATIONS
  contribution: router({
    // Record a contribution
    record: protectedProcedure
      .input(
        z.object({
          chamaId: z.number(),
          memberId: z.number(),
          amount: z.number().int().positive(),
          paymentMethod: z.enum(["mpesa", "airtel", "bank", "cash", "manual"]),
          transactionRef: z.string().optional(),
        })
      )
      .mutation(async ({ ctx, input }) => {
        const contributionId = await db.recordContribution({
          chamaId: input.chamaId,
          memberId: input.memberId,
          userId: ctx.user.id,
          amount: input.amount,
          paymentMethod: input.paymentMethod,
          transactionRef: input.transactionRef,
        });

        await db.logAuditAction({
          chamaId: input.chamaId,
          userId: ctx.user.id,
          action: "RECORD_CONTRIBUTION",
          entityType: "contribution",
          entityId: contributionId.toString(),
          changes: { amount: input.amount, method: input.paymentMethod },
        });

        // Trigger AI nudge if contribution is significant
        await db.createAIInsight({
          chamaId: input.chamaId,
          userId: ctx.user.id,
          type: "nudge",
          title: "Great contribution!",
          content: `You've contributed KES ${(input.amount / 100).toFixed(2)} to your chama. Keep up the consistency!`,
          confidence: 85,
        });

        return { id: contributionId, success: true };
      }),
  }),

  // INVESTMENT OPERATIONS
  investment: router({
    // Get available market instruments
    getInstruments: publicProcedure
      .input(z.object({ type: z.string().optional() }))
      .query(async ({ input }) => {
        return await db.getMarketInstruments(input.type);
      }),

    // Record an investment
    record: protectedProcedure
      .input(
        z.object({
          chamaId: z.number(),
          instrumentId: z.number(),
          amount: z.number().int().positive(),
          units: z.number().optional(),
          purchasePrice: z.number().optional(),
          maturityDate: z.date().optional(),
          expectedReturn: z.number().optional(),
        })
      )
      .mutation(async ({ ctx, input }) => {
        const investmentId = await db.recordInvestment({
          chamaId: input.chamaId,
          instrumentId: input.instrumentId,
          amount: input.amount,
          units: input.units,
          purchasePrice: input.purchasePrice,
          maturityDate: input.maturityDate,
          expectedReturn: input.expectedReturn,
        });

        const instrument = await db.getMarketInstrumentById(input.instrumentId);

        await db.logAuditAction({
          chamaId: input.chamaId,
          userId: ctx.user.id,
          action: "RECORD_INVESTMENT",
          entityType: "investment",
          entityId: investmentId.toString(),
          changes: { amount: input.amount, instrument: instrument?.name },
        });

        // Generate AI advisory insight
        await db.createAIInsight({
          chamaId: input.chamaId,
          type: "advisory",
          title: `Investment in ${instrument?.name}`,
          content: `Your chama has invested KES ${(input.amount / 100).toFixed(2)} in ${instrument?.name}. Expected yield: ${instrument?.currentYield || 0}% per annum.`,
          recommendation: `Monitor this investment closely. Consider reinvesting returns to maximize compound growth.`,
          confidence: 78,
          metadata: { instrumentId: input.instrumentId, yield: instrument?.currentYield },
        });

        return { id: investmentId, success: true };
      }),
  }),

  // AI OPERATIONS
  ai: router({
    // Get AI insights for user
    getInsights: protectedProcedure
      .input(z.object({ limit: z.number().optional() }))
      .query(async ({ ctx, input }) => {
        return await db.getUserAIInsights(ctx.user.id, input.limit);
      }),

    // Generate AI advisory for a chama
    generateAdvisory: protectedProcedure
      .input(z.object({ chamaId: z.number() }))
      .mutation(async ({ ctx, input }) => {
        const chama = await db.getChamaById(input.chamaId);
        const wallet = await db.getChamaWallet(input.chamaId);
        const investments = await db.getChamaInvestments(input.chamaId);

        if (!chama || !wallet) {
          throw new Error("Chama or wallet not found");
        }

        // Use LLM to generate advisory
        const balanceAmt = wallet.balance || 0;
        const investedAmt = wallet.investedAmount || 0;
        const idleAmt = wallet.idleAmount || 0;
        const savingsGoal = chama.savingsGoal || 0;

        const response = await invokeLLM({
          messages: [
            {
              role: "system",
              content:
                "You are MaliBot, an AI financial advisor for chama groups in Kenya. Provide clear, actionable, and encouraging financial advice.",
            },
            {
              role: "user",
              content: `Generate a financial advisory for a chama named "${chama.name}" with the following profile:
- Current balance: KES ${(balanceAmt / 100).toFixed(2)}
- Invested amount: KES ${(investedAmt / 100).toFixed(2)}
- Idle amount: KES ${(idleAmt / 100).toFixed(2)}
- Risk profile: ${chama.riskProfile}
- Number of investments: ${investments.length}
- Savings goal: KES ${(savingsGoal / 100).toFixed(2)}

Provide a brief, encouraging advisory with 1-2 specific recommendations.`,
            },
          ],
        });

        const advisoryContent = typeof response.choices[0].message.content === 'string' 
          ? response.choices[0].message.content 
          : "Consider diversifying your portfolio";

        const insightId = await db.createAIInsight({
          chamaId: input.chamaId,
          type: "advisory",
          title: "MaliBot Financial Advisory",
          content: advisoryContent,
          confidence: 82,
          metadata: { walletBalance: balanceAmt, investmentCount: investments.length },
        });

        return { id: insightId, content: advisoryContent };
      }),

    // Generate personalized learning content
    generateLesson: protectedProcedure
      .input(z.object({ topic: z.string(), chamaId: z.number().optional() }))
      .mutation(async ({ ctx, input }) => {
        const response = await invokeLLM({
          messages: [
            {
              role: "system",
              content:
                "You are an educational AI tutor for financial literacy in Kenya. Create engaging, simple explanations of financial concepts.",
            },
            {
              role: "user",
              content: `Create a short, engaging lesson (200-300 words) about "${input.topic}" for a Kenyan audience. Use simple language and relatable examples. Include 2-3 key takeaways.`,
            },
          ],
        });

        const lessonContent = typeof response.choices[0].message.content === 'string'
          ? response.choices[0].message.content
          : "Coming soon";

        return {
          topic: input.topic,
          content: lessonContent,
          estimatedDuration: 5,
        };
      }),

    // MaliBot chat interaction
    chat: protectedProcedure
      .input(z.object({ message: z.string(), chamaId: z.number().optional() }))
      .mutation(async ({ ctx, input }) => {
        const response = await invokeLLM({
          messages: [
            {
              role: "system",
              content: `You are MaliBot, a friendly AI financial assistant for Kenyan chama groups. 
You help members understand investments, savings strategies, and financial concepts.
Keep responses concise (2-3 sentences), encouraging, and practical.
Use Kenyan context and examples when relevant.`,
            },
            {
              role: "user",
              content: input.message,
            },
          ],
        });

        const reply = typeof response.choices[0].message.content === 'string'
          ? response.choices[0].message.content
          : "I'm here to help! Ask me anything about your chama's finances.";

        return {
          reply: reply as string,
          timestamp: new Date(),
        };
      }),
  }),

  // VOTING OPERATIONS
  vote: router({
    // Create a proposal vote
    create: protectedProcedure
      .input(
        z.object({
          chamaId: z.number(),
          proposalId: z.string(),
          proposalType: z.enum(["investment", "payout", "rule_change", "member_action"]),
          title: z.string(),
          description: z.string().optional(),
          closesAt: z.date(),
          requiredQuorum: z.number().optional(),
        })
      )
      .mutation(async ({ ctx, input }) => {
        const voteId = await db.createVote({
          chamaId: input.chamaId,
          proposalId: input.proposalId,
          proposalType: input.proposalType,
          title: input.title,
          description: input.description,
          closesAt: input.closesAt,
          requiredQuorum: input.requiredQuorum,
        });

        return { id: voteId, success: true };
      }),

    // Record a member's vote
    vote: protectedProcedure
      .input(
        z.object({
          voteId: z.number(),
          memberId: z.number(),
          voteChoice: z.enum(["for", "against", "abstain"]),
        })
      )
      .mutation(async ({ ctx, input }) => {
        await db.recordMemberVote({
          voteId: input.voteId,
          memberId: input.memberId,
          userId: ctx.user.id,
          voteChoice: input.voteChoice,
        });

        return { success: true };
      }),
  }),
});

export type AppRouter = typeof appRouter;

