CREATE TABLE `tower_registered_models` (
  `account_id` text NOT NULL,
  `provider` text NOT NULL,
  `model` text NOT NULL,
  PRIMARY KEY(`account_id`, `provider`, `model`)
);
