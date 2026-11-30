CREATE TABLE `tower_model_keys` (
	`account_id` text NOT NULL,
	`provider` text NOT NULL,
	`sealed_key` text NOT NULL,
	PRIMARY KEY(`account_id`, `provider`)
);
--> statement-breakpoint
CREATE TABLE `tower_model_selection` (
	`account_id` text PRIMARY KEY NOT NULL,
	`provider` text NOT NULL,
	`model` text NOT NULL,
	FOREIGN KEY (`account_id`,`provider`) REFERENCES `tower_model_keys`(`account_id`,`provider`) ON UPDATE no action ON DELETE cascade
);
