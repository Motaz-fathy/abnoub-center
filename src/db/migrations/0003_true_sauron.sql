CREATE TABLE "accounts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by_id" uuid,
	"name" text NOT NULL,
	"type" text NOT NULL,
	"purpose" text,
	"opening_balance" numeric(14, 2) DEFAULT '0.00' NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL
);
--> statement-breakpoint
CREATE TABLE "activities" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by_id" uuid,
	"fiscal_year_id" uuid NOT NULL,
	"budget_line_id" uuid NOT NULL,
	"name" text NOT NULL,
	"age_group" text DEFAULT 'ALL' NOT NULL,
	"beneficiaries_male" integer DEFAULT 0 NOT NULL,
	"beneficiaries_female" integer DEFAULT 0 NOT NULL,
	"location" text DEFAULT 'مقر المركز' NOT NULL,
	"planned_amount" numeric(14, 2) NOT NULL,
	"planned_month" integer NOT NULL,
	"status" text DEFAULT 'PLANNED' NOT NULL
);
--> statement-breakpoint
CREATE TABLE "budget_lines" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by_id" uuid,
	"fiscal_year_id" uuid NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"type" text NOT NULL,
	"share_percent" numeric(5, 2),
	"extra_percent" numeric(5, 2),
	"planned_amount" numeric(14, 2) NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL
);
--> statement-breakpoint
CREATE TABLE "payment_vouchers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by_id" uuid,
	"fiscal_year_id" uuid NOT NULL,
	"number" text NOT NULL,
	"date" date NOT NULL,
	"payee" text NOT NULL,
	"amount" numeric(14, 2) NOT NULL,
	"amount_in_words" text NOT NULL,
	"budget_line_id" uuid NOT NULL,
	"activity_id" uuid,
	"account_id" uuid NOT NULL,
	"workbook_category" text,
	"description" text NOT NULL,
	"method" text DEFAULT 'CASH' NOT NULL,
	"status" text DEFAULT 'DRAFT' NOT NULL,
	"status_reason" text,
	"overrun_approved" boolean DEFAULT false NOT NULL,
	"reversed_from_id" uuid,
	"paid_by_id" uuid,
	"paid_at" timestamp with time zone,
	"version" integer DEFAULT 1 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "receipts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by_id" uuid,
	"fiscal_year_id" uuid NOT NULL,
	"number" text NOT NULL,
	"date" date NOT NULL,
	"payer_name" text NOT NULL,
	"member_id" uuid,
	"amount" numeric(14, 2) NOT NULL,
	"amount_in_words" text NOT NULL,
	"purpose" text NOT NULL,
	"budget_line_id" uuid NOT NULL,
	"account_id" uuid NOT NULL,
	"workbook_category" text,
	"method" text DEFAULT 'CASH' NOT NULL,
	"paper_serial_no" text,
	"receiver_name" text NOT NULL,
	"status" text DEFAULT 'DRAFT' NOT NULL,
	"status_reason" text,
	"reversed_from_id" uuid,
	"posted_by_id" uuid,
	"posted_at" timestamp with time zone,
	"version" integer DEFAULT 1 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "workbook_category_mappings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by_id" uuid,
	"direction" text NOT NULL,
	"category_name" text NOT NULL,
	"budget_line_id" uuid NOT NULL
);
--> statement-breakpoint
ALTER TABLE "subscriptions" ADD COLUMN "receipt_id" uuid;--> statement-breakpoint
ALTER TABLE "activities" ADD CONSTRAINT "activities_fiscal_year_id_fiscal_years_id_fk" FOREIGN KEY ("fiscal_year_id") REFERENCES "public"."fiscal_years"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "activities" ADD CONSTRAINT "activities_budget_line_id_budget_lines_id_fk" FOREIGN KEY ("budget_line_id") REFERENCES "public"."budget_lines"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "budget_lines" ADD CONSTRAINT "budget_lines_fiscal_year_id_fiscal_years_id_fk" FOREIGN KEY ("fiscal_year_id") REFERENCES "public"."fiscal_years"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_vouchers" ADD CONSTRAINT "payment_vouchers_fiscal_year_id_fiscal_years_id_fk" FOREIGN KEY ("fiscal_year_id") REFERENCES "public"."fiscal_years"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_vouchers" ADD CONSTRAINT "payment_vouchers_budget_line_id_budget_lines_id_fk" FOREIGN KEY ("budget_line_id") REFERENCES "public"."budget_lines"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_vouchers" ADD CONSTRAINT "payment_vouchers_activity_id_activities_id_fk" FOREIGN KEY ("activity_id") REFERENCES "public"."activities"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_vouchers" ADD CONSTRAINT "payment_vouchers_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_vouchers" ADD CONSTRAINT "payment_vouchers_paid_by_id_users_id_fk" FOREIGN KEY ("paid_by_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "receipts" ADD CONSTRAINT "receipts_fiscal_year_id_fiscal_years_id_fk" FOREIGN KEY ("fiscal_year_id") REFERENCES "public"."fiscal_years"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "receipts" ADD CONSTRAINT "receipts_member_id_members_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."members"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "receipts" ADD CONSTRAINT "receipts_budget_line_id_budget_lines_id_fk" FOREIGN KEY ("budget_line_id") REFERENCES "public"."budget_lines"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "receipts" ADD CONSTRAINT "receipts_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "receipts" ADD CONSTRAINT "receipts_posted_by_id_users_id_fk" FOREIGN KEY ("posted_by_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workbook_category_mappings" ADD CONSTRAINT "workbook_category_mappings_budget_line_id_budget_lines_id_fk" FOREIGN KEY ("budget_line_id") REFERENCES "public"."budget_lines"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "accounts_name_uidx" ON "accounts" USING btree ("name");--> statement-breakpoint
CREATE INDEX "activities_fy_line_idx" ON "activities" USING btree ("fiscal_year_id","budget_line_id");--> statement-breakpoint
CREATE UNIQUE INDEX "budget_lines_fy_code_uidx" ON "budget_lines" USING btree ("fiscal_year_id","code");--> statement-breakpoint
CREATE INDEX "budget_lines_fy_type_idx" ON "budget_lines" USING btree ("fiscal_year_id","type");--> statement-breakpoint
CREATE UNIQUE INDEX "payment_vouchers_number_uidx" ON "payment_vouchers" USING btree ("number");--> statement-breakpoint
CREATE INDEX "payment_vouchers_fy_status_idx" ON "payment_vouchers" USING btree ("fiscal_year_id","status");--> statement-breakpoint
CREATE INDEX "payment_vouchers_budget_line_idx" ON "payment_vouchers" USING btree ("budget_line_id");--> statement-breakpoint
CREATE INDEX "payment_vouchers_account_idx" ON "payment_vouchers" USING btree ("account_id");--> statement-breakpoint
CREATE UNIQUE INDEX "receipts_number_uidx" ON "receipts" USING btree ("number");--> statement-breakpoint
CREATE UNIQUE INDEX "receipts_paper_serial_uidx" ON "receipts" USING btree ("paper_serial_no");--> statement-breakpoint
CREATE INDEX "receipts_fy_status_idx" ON "receipts" USING btree ("fiscal_year_id","status");--> statement-breakpoint
CREATE INDEX "receipts_account_idx" ON "receipts" USING btree ("account_id");--> statement-breakpoint
CREATE UNIQUE INDEX "workbook_cat_map_dir_name_uidx" ON "workbook_category_mappings" USING btree ("direction","category_name");