CREATE TABLE `activity` (
	`id` text PRIMARY KEY NOT NULL,
	`shop` text NOT NULL,
	`actor` text NOT NULL,
	`action` text NOT NULL,
	`ref` text NOT NULL,
	`created` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `workspace_activity` ON `activity` (`shop`,`created`);--> statement-breakpoint
CREATE TABLE `shifts` (
	`id` text PRIMARY KEY NOT NULL,
	`shop` text NOT NULL,
	`name` text NOT NULL,
	`role` text NOT NULL,
	`token` text NOT NULL,
	`state` text NOT NULL,
	`created` integer NOT NULL,
	`expires` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `team_workspace` ON `shifts` (`shop`,`created`);--> statement-breakpoint
CREATE INDEX `shift_key` ON `shifts` (`token`);--> statement-breakpoint
CREATE TABLE `versions` (
	`shop` text NOT NULL,
	`rev` integer NOT NULL,
	`data` text NOT NULL,
	`created` integer NOT NULL,
	PRIMARY KEY(`shop`, `rev`)
);
