CREATE TABLE `leads` (
	`shop` text NOT NULL,
	`room` text NOT NULL,
	`id` text NOT NULL,
	`data` text NOT NULL,
	`stage` text NOT NULL,
	`created` integer NOT NULL,
	`updated` integer NOT NULL,
	PRIMARY KEY(`shop`, `id`)
);
--> statement-breakpoint
CREATE INDEX `lead_queue` ON `leads` (`shop`,`created`);