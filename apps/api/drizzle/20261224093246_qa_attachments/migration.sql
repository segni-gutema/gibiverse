CREATE TABLE "qa_attachment" (
	"id" text PRIMARY KEY,
	"question_id" text,
	"answer_id" text,
	"file_path" text NOT NULL,
	"file_name" text NOT NULL,
	"mime_type" text NOT NULL,
	"file_size" integer NOT NULL,
	"alt_text" text,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "qa_attachment_single_target_check" CHECK (num_nonnulls("question_id", "answer_id") = 1)
);
--> statement-breakpoint
ALTER TABLE "qa_attachment" ADD CONSTRAINT "qa_attachment_question_id_question_id_fkey" FOREIGN KEY ("question_id") REFERENCES "question"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "qa_attachment" ADD CONSTRAINT "qa_attachment_answer_id_answer_id_fkey" FOREIGN KEY ("answer_id") REFERENCES "answer"("id") ON DELETE CASCADE;