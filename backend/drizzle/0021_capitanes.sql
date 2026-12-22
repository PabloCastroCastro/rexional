ALTER TABLE "fichas" ADD COLUMN "capitan" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "plantillas" ADD COLUMN "capitanes_pagan_doble" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "fichas" ADD CONSTRAINT "fichas_capitan_propia" CHECK (NOT "fichas"."capitan" OR "fichas"."tipo" = 'propia');