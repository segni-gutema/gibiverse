import { relations } from "drizzle-orm/_relations"
import { sql } from "drizzle-orm"
import { check, integer, pgTable, text, timestamp } from "drizzle-orm/pg-core"
import { answer, question } from "./question.js"

export const qaAttachment = pgTable(
  "qa_attachment",
  {
    id: text("id").primaryKey(),
    questionId: text("question_id").references(() => question.id, {
      onDelete: "cascade",
    }),
    answerId: text("answer_id").references(() => answer.id, {
      onDelete: "cascade",
    }),
    filePath: text("file_path").notNull(),
    fileName: text("file_name").notNull(),
    mimeType: text("mime_type").notNull(),
    fileSize: integer("file_size").notNull(),
    altText: text("alt_text"),
    sortOrder: integer("sort_order").default(0).notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    check(
      "qa_attachment_single_target_check",
      sql`num_nonnulls(${table.questionId}, ${table.answerId}) = 1`
    ),
  ]
)

export const qaAttachmentRelations = relations(qaAttachment, ({ one }) => ({
  question: one(question, {
    fields: [qaAttachment.questionId],
    references: [question.id],
  }),
  answer: one(answer, {
    fields: [qaAttachment.answerId],
    references: [answer.id],
  }),
}))
