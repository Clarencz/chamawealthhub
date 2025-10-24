CREATE TABLE `ai_insights` (
	`id` int AUTO_INCREMENT NOT NULL,
	`chamaId` int,
	`userId` int,
	`type` enum('advisory','trend','alert','nudge','education','prediction') NOT NULL,
	`title` varchar(255) NOT NULL,
	`content` text NOT NULL,
	`recommendation` text,
	`confidence` int,
	`metadata` json,
	`isRead` boolean DEFAULT false,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `ai_insights_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `ai_lessons` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`chamaId` int,
	`topic` varchar(255) NOT NULL,
	`content` text NOT NULL,
	`difficulty` enum('beginner','intermediate','advanced') DEFAULT 'beginner',
	`estimatedDuration` int,
	`visualContent` text,
	`isCompleted` boolean DEFAULT false,
	`completedAt` timestamp,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `ai_lessons_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `audit_logs` (
	`id` int AUTO_INCREMENT NOT NULL,
	`chamaId` int,
	`userId` int,
	`action` varchar(255) NOT NULL,
	`entityType` varchar(100) NOT NULL,
	`entityId` varchar(255),
	`changes` json,
	`ipAddress` varchar(45),
	`userAgent` text,
	`timestamp` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `audit_logs_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `behavior_signals` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`chamaId` int,
	`eventType` varchar(100) NOT NULL,
	`eventData` json,
	`timestamp` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `behavior_signals_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `chama_meetings` (
	`id` int AUTO_INCREMENT NOT NULL,
	`chamaId` int NOT NULL,
	`title` varchar(255) NOT NULL,
	`description` text,
	`scheduledAt` timestamp NOT NULL,
	`startedAt` timestamp,
	`endedAt` timestamp,
	`status` enum('scheduled','ongoing','completed','cancelled') NOT NULL DEFAULT 'scheduled',
	`agendaItems` json,
	`transcript` text,
	`summary` text,
	`decisions` json,
	`participantCount` int DEFAULT 0,
	`recordingUrl` varchar(500),
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `chama_meetings_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `chama_members` (
	`id` int AUTO_INCREMENT NOT NULL,
	`chamaId` int NOT NULL,
	`userId` int NOT NULL,
	`role` enum('admin','treasurer','member') NOT NULL DEFAULT 'member',
	`joinedAt` timestamp NOT NULL DEFAULT (now()),
	`status` enum('active','inactive','suspended') NOT NULL DEFAULT 'active',
	`totalContributions` int DEFAULT 0,
	`missedContributions` int DEFAULT 0,
	CONSTRAINT `chama_members_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `chama_votes` (
	`id` int AUTO_INCREMENT NOT NULL,
	`chamaId` int NOT NULL,
	`proposalId` varchar(255) NOT NULL,
	`proposalType` enum('investment','payout','rule_change','member_action') NOT NULL,
	`title` varchar(255) NOT NULL,
	`description` text,
	`status` enum('open','closed','executed') NOT NULL DEFAULT 'open',
	`votesFor` int DEFAULT 0,
	`votesAgainst` int DEFAULT 0,
	`votesAbstain` int DEFAULT 0,
	`requiredQuorum` int DEFAULT 50,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`closesAt` timestamp,
	`executedAt` timestamp,
	CONSTRAINT `chama_votes_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `chama_wallets` (
	`id` int AUTO_INCREMENT NOT NULL,
	`chamaId` int NOT NULL,
	`balance` int DEFAULT 0,
	`investedAmount` int DEFAULT 0,
	`idleAmount` int DEFAULT 0,
	`lastUpdated` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `chama_wallets_id` PRIMARY KEY(`id`),
	CONSTRAINT `chama_wallets_chamaId_unique` UNIQUE(`chamaId`)
);
--> statement-breakpoint
CREATE TABLE `chamas` (
	`id` int AUTO_INCREMENT NOT NULL,
	`name` varchar(255) NOT NULL,
	`description` text,
	`adminId` int NOT NULL,
	`status` enum('active','inactive','archived') NOT NULL DEFAULT 'active',
	`savingsGoal` int DEFAULT 0,
	`contributionFrequency` enum('daily','weekly','biweekly','monthly','quarterly','annual') NOT NULL,
	`contributionAmount` int NOT NULL,
	`minMembers` int DEFAULT 2,
	`maxMembers` int,
	`riskProfile` enum('conservative','moderate','aggressive') DEFAULT 'moderate',
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `chamas_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `contributions` (
	`id` int AUTO_INCREMENT NOT NULL,
	`chamaId` int NOT NULL,
	`memberId` int NOT NULL,
	`userId` int NOT NULL,
	`amount` int NOT NULL,
	`paymentMethod` enum('mpesa','airtel','bank','cash','manual') NOT NULL,
	`transactionRef` varchar(255),
	`status` enum('pending','confirmed','failed','reversed') NOT NULL DEFAULT 'pending',
	`scheduledDate` timestamp,
	`confirmedAt` timestamp,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `contributions_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `investments` (
	`id` int AUTO_INCREMENT NOT NULL,
	`chamaId` int NOT NULL,
	`instrumentId` int NOT NULL,
	`amount` int NOT NULL,
	`units` int,
	`purchasePrice` int,
	`purchaseDate` timestamp NOT NULL DEFAULT (now()),
	`maturityDate` timestamp,
	`status` enum('active','matured','liquidated','cancelled') NOT NULL DEFAULT 'active',
	`expectedReturn` int,
	`actualReturn` int,
	`brokerRef` varchar(255),
	`notes` text,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `investments_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `market_instruments` (
	`id` int AUTO_INCREMENT NOT NULL,
	`name` varchar(255) NOT NULL,
	`type` enum('tbill','bond','unitTrust','stock','sacco') NOT NULL,
	`symbol` varchar(50),
	`issuer` varchar(255),
	`currentYield` int,
	`maturityDate` timestamp,
	`minInvestment` int,
	`liquidity` enum('high','medium','low') DEFAULT 'medium',
	`riskLevel` enum('low','medium','high') DEFAULT 'medium',
	`description` text,
	`isActive` boolean DEFAULT true,
	`lastUpdated` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `market_instruments_id` PRIMARY KEY(`id`),
	CONSTRAINT `market_instruments_symbol_unique` UNIQUE(`symbol`)
);
--> statement-breakpoint
CREATE TABLE `member_votes` (
	`id` int AUTO_INCREMENT NOT NULL,
	`voteId` int NOT NULL,
	`memberId` int NOT NULL,
	`userId` int NOT NULL,
	`voteChoice` enum('for','against','abstain') NOT NULL,
	`votedAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `member_votes_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `users` ADD `phone` varchar(20);--> statement-breakpoint
ALTER TABLE `users` ADD CONSTRAINT `users_email_unique` UNIQUE(`email`);--> statement-breakpoint
CREATE INDEX `insight_chama_idx` ON `ai_insights` (`chamaId`);--> statement-breakpoint
CREATE INDEX `insight_user_idx` ON `ai_insights` (`userId`);--> statement-breakpoint
CREATE INDEX `insight_type_idx` ON `ai_insights` (`type`);--> statement-breakpoint
CREATE INDEX `lesson_user_idx` ON `ai_lessons` (`userId`);--> statement-breakpoint
CREATE INDEX `lesson_chama_idx` ON `ai_lessons` (`chamaId`);--> statement-breakpoint
CREATE INDEX `audit_chama_idx` ON `audit_logs` (`chamaId`);--> statement-breakpoint
CREATE INDEX `audit_user_idx` ON `audit_logs` (`userId`);--> statement-breakpoint
CREATE INDEX `audit_action_idx` ON `audit_logs` (`action`);--> statement-breakpoint
CREATE INDEX `signal_user_idx` ON `behavior_signals` (`userId`);--> statement-breakpoint
CREATE INDEX `signal_chama_idx` ON `behavior_signals` (`chamaId`);--> statement-breakpoint
CREATE INDEX `signal_event_idx` ON `behavior_signals` (`eventType`);--> statement-breakpoint
CREATE INDEX `meeting_chama_idx` ON `chama_meetings` (`chamaId`);--> statement-breakpoint
CREATE INDEX `meeting_status_idx` ON `chama_meetings` (`status`);--> statement-breakpoint
CREATE INDEX `member_chama_idx` ON `chama_members` (`chamaId`);--> statement-breakpoint
CREATE INDEX `member_user_idx` ON `chama_members` (`userId`);--> statement-breakpoint
CREATE INDEX `member_chama_user_idx` ON `chama_members` (`chamaId`,`userId`);--> statement-breakpoint
CREATE INDEX `vote_chama_idx` ON `chama_votes` (`chamaId`);--> statement-breakpoint
CREATE INDEX `vote_status_idx` ON `chama_votes` (`status`);--> statement-breakpoint
CREATE INDEX `wallet_chama_idx` ON `chama_wallets` (`chamaId`);--> statement-breakpoint
CREATE INDEX `chama_admin_idx` ON `chamas` (`adminId`);--> statement-breakpoint
CREATE INDEX `chama_status_idx` ON `chamas` (`status`);--> statement-breakpoint
CREATE INDEX `contrib_chama_idx` ON `contributions` (`chamaId`);--> statement-breakpoint
CREATE INDEX `contrib_member_idx` ON `contributions` (`memberId`);--> statement-breakpoint
CREATE INDEX `contrib_user_idx` ON `contributions` (`userId`);--> statement-breakpoint
CREATE INDEX `contrib_status_idx` ON `contributions` (`status`);--> statement-breakpoint
CREATE INDEX `invest_chama_idx` ON `investments` (`chamaId`);--> statement-breakpoint
CREATE INDEX `invest_instrument_idx` ON `investments` (`instrumentId`);--> statement-breakpoint
CREATE INDEX `invest_status_idx` ON `investments` (`status`);--> statement-breakpoint
CREATE INDEX `instrument_type_idx` ON `market_instruments` (`type`);--> statement-breakpoint
CREATE INDEX `instrument_symbol_idx` ON `market_instruments` (`symbol`);--> statement-breakpoint
CREATE INDEX `mvote_vote_idx` ON `member_votes` (`voteId`);--> statement-breakpoint
CREATE INDEX `mvote_member_idx` ON `member_votes` (`memberId`);--> statement-breakpoint
CREATE INDEX `mvote_user_idx` ON `member_votes` (`userId`);--> statement-breakpoint
CREATE INDEX `email_idx` ON `users` (`email`);--> statement-breakpoint
CREATE INDEX `openId_idx` ON `users` (`openId`);