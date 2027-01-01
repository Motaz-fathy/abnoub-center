CREATE TABLE "correspondences" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by_id" uuid,
	"number" text NOT NULL,
	"direction" text NOT NULL,
	"external_ref" text,
	"party_id" uuid NOT NULL,
	"subject" text NOT NULL,
	"subject_normalized" text NOT NULL,
	"summary" text,
	"doc_date" date NOT NULL,
	"registered_at" timestamp with time zone DEFAULT now() NOT NULL,
	"priority" text DEFAULT 'NORMAL' NOT NULL,
	"confidentiality" text DEFAULT 'NORMAL' NOT NULL,
	"due_at" date,
	"status" text NOT NULL,
	"status_reason" text,
	"reply_to_id" uuid,
	"annotation" text,
	"annotated_by_id" uuid,
	"annotated_at" timestamp with time zone,
	"sent_at" timestamp with time zone,
	"sent_method" text,
	"version" integer DEFAULT 1 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "parties" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by_id" uuid,
	"name" text NOT NULL,
	"name_normalized" text NOT NULL,
	"type" text DEFAULT 'GOVERNMENT' NOT NULL,
	"phone" text,
	"address" text,
	"is_active" boolean DEFAULT true NOT NULL
);
--> statement-breakpoint
CREATE TABLE "referrals" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by_id" uuid,
	"correspondence_id" uuid NOT NULL,
	"from_user_id" uuid NOT NULL,
	"to_user_id" uuid NOT NULL,
	"note" text NOT NULL,
	"due_at" date,
	"completed_at" timestamp with time zone,
	"completion_note" text
);
--> statement-breakpoint
ALTER TABLE "correspondences" ADD CONSTRAINT "correspondences_party_id_parties_id_fk" FOREIGN KEY ("party_id") REFERENCES "public"."parties"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "correspondences" ADD CONSTRAINT "correspondences_annotated_by_id_users_id_fk" FOREIGN KEY ("annotated_by_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "referrals" ADD CONSTRAINT "referrals_correspondence_id_correspondences_id_fk" FOREIGN KEY ("correspondence_id") REFERENCES "public"."correspondences"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "referrals" ADD CONSTRAINT "referrals_from_user_id_users_id_fk" FOREIGN KEY ("from_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "referrals" ADD CONSTRAINT "referrals_to_user_id_users_id_fk" FOREIGN KEY ("to_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "correspondences_number_uidx" ON "correspondences" USING btree ("number");--> statement-breakpoint
CREATE INDEX "correspondences_direction_status_idx" ON "correspondences" USING btree ("direction","status");--> statement-breakpoint
CREATE INDEX "correspondences_subject_norm_idx" ON "correspondences" USING btree ("subject_normalized");--> statement-breakpoint
CREATE INDEX "correspondences_due_at_idx" ON "correspondences" USING btree ("due_at");--> statement-breakpoint
CREATE UNIQUE INDEX "parties_name_uidx" ON "parties" USING btree ("name");--> statement-breakpoint
CREATE INDEX "parties_name_norm_idx" ON "parties" USING btree ("name_normalized");--> statement-breakpoint
CREATE INDEX "referrals_correspondence_idx" ON "referrals" USING btree ("correspondence_id");--> statement-breakpoint
CREATE INDEX "referrals_to_user_idx" ON "referrals" USING btree ("to_user_id");