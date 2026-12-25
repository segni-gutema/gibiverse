CREATE EXTENSION IF NOT EXISTS pg_trgm;--> statement-breakpoint
ALTER TABLE "course" ADD COLUMN "search_vector" tsvector GENERATED ALWAYS AS (to_tsvector('english', coalesce("code", '') || ' ' || coalesce("name", ''))) STORED NOT NULL;--> statement-breakpoint
ALTER TABLE "course_material" ADD COLUMN "search_vector" tsvector GENERATED ALWAYS AS (to_tsvector('english', coalesce("title", ''))) STORED NOT NULL;--> statement-breakpoint
ALTER TABLE "question" ADD COLUMN "search_vector" tsvector GENERATED ALWAYS AS (setweight(to_tsvector('english', coalesce("title", '')), 'A') || setweight(to_tsvector('english', coalesce("body", '')), 'B')) STORED NOT NULL;--> statement-breakpoint
CREATE INDEX "course_search_vector_gin_idx" ON "course" USING gin ("search_vector");--> statement-breakpoint
CREATE INDEX "course_material_search_vector_gin_idx" ON "course_material" USING gin ("search_vector");--> statement-breakpoint
CREATE INDEX "question_search_vector_gin_idx" ON "question" USING gin ("search_vector");--> statement-breakpoint
CREATE INDEX "course_code_trgm_idx" ON "course" USING gin ("code" gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "course_name_trgm_idx" ON "course" USING gin ("name" gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "course_material_title_trgm_idx" ON "course_material" USING gin ("title" gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "question_title_trgm_idx" ON "question" USING gin ("title" gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "course_code_lower_prefix_idx" ON "course" (lower("code") text_pattern_ops);
