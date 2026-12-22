ALTER TYPE "public"."tipo_ficha" ADD VALUE 'tecnico';--> statement-breakpoint
ALTER TABLE "fichas" DROP CONSTRAINT "fichas_propia_en_dinamica";--> statement-breakpoint
ALTER TABLE "fichas" ADD COLUMN "cargo" text;--> statement-breakpoint
ALTER TABLE "fichas" ADD CONSTRAINT "fichas_tecnico" CHECK (CASE WHEN "fichas"."tipo"::text = 'tecnico' THEN "fichas"."cargo" IS NOT NULL AND btrim("fichas"."cargo") <> '' AND "fichas"."dorsal" IS NULL AND "fichas"."posicion" IS NULL AND NOT "fichas"."en_dinamica" ELSE "fichas"."cargo" IS NULL END);--> statement-breakpoint
ALTER TABLE "fichas" ADD CONSTRAINT "fichas_propia_en_dinamica" CHECK ("fichas"."tipo" <> 'propia' OR "fichas"."en_dinamica");