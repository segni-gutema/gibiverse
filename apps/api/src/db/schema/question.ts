import { relations } from "drizzle-orm/_relations"
import {
  type AnyPgColumn,
  integer,
  pgTable,
  text,
  timestamp,
} from "drizzle-orm/pg-core"
import { course } from "./academic.js"
import { user } from "./auth.js"

export const question = pgTable("question", {
  id: text("id").primaryKey(),
  title: text("title").notNull(),
  body: text("body").notNull(),
  courseId: text("course_id")
    .notNull()
    .references(() => course.id),
  userId: text("user_id").references(() => user.id, { onDelete: "set null" }),
  acceptedAnswerId: text("accepted_answer_id").references(
    (): AnyPgColumn => answer.id,
    {
      onDelete: "set null",
    }
  ),
  answerCount: integer("answer_count").default(0).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at")
    .defaultNow()
    .$onUpdate(() => /* @__PURE__ */ new Date())
    .notNull(),
  editedAt: timestamp("edited_at"),
})

export const answer = pgTable("answer", {
  id: text("id").primaryKey(),
  body: text("body").notNull(),
  questionId: text("question_id")
    .notNull()
    .references(() => question.id, { onDelete: "cascade" }),
  userId: text("user_id").references(() => user.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at")
    .defaultNow()
    .$onUpdate(() => /* @__PURE__ */ new Date())
    .notNull(),
  editedAt: timestamp("edited_at"),
})

export const questionRelations = relations(question, ({ one, many }) => ({
  course: one(course, {
    fields: [question.courseId],
    references: [course.id],
  }),
  author: one(user, {
    fields: [question.userId],
    references: [user.id],
  }),
  acceptedAnswer: one(answer, {
    fields: [question.acceptedAnswerId],
    references: [answer.id],
  }),
  answers: many(answer),
}))

export const answerRelations = relations(answer, ({ one }) => ({
  question: one(question, {
    fields: [answer.questionId],
    references: [question.id],
  }),
  author: one(user, {
    fields: [answer.userId],
    references: [user.id],
  }),
}))
