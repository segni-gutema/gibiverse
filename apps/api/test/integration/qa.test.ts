import { eq } from "drizzle-orm"
import { describe, expect, it } from "vitest"
import db from "../../src/db/index.js"
import { answer, question } from "../../src/db/schema/question.js"
import { vote } from "../../src/db/schema/vote.js"
import { createQa } from "../../src/modules/qa/index.js"
import {
  createTestScope,
  seedAcademicHierarchy,
  seedQuestion,
  seedStudent,
} from "./fixtures.js"
import {
  registerQuestionCleanup,
  registerVoteCleanupById,
  seedAnswer,
} from "./qa-helpers.js"

const qa = createQa({ db })

describe("Q&A domain module integration", () => {
  it("ask creates a Question for a Course", async () => {
    const scope = createTestScope("qa_ask")
    const academic = await seedAcademicHierarchy({
      scope,
      courseName: "QA Course",
      courseCodeTag: "QA",
    })
    const author = await seedStudent({
      scope,
      label: "author",
      name: "QA Author",
    })

    const result = await qa.ask({
      student: { id: author.id, name: author.name },
      title: "What is a binary search tree?",
      body: "Looking for a clear definition.",
      courseId: academic.courseId,
    })

    expect(result.ok).toBe(true)
    if (!result.ok) return

    registerQuestionCleanup(result.data.id)
    expect(result.data.title).toBe("What is a binary search tree?")
    expect(result.data.body).toBe("Looking for a clear definition.")
    expect(result.data.courseId).toBe(academic.courseId)
    expect(result.data.userId).toBe(author.id)
  })

  it("ask rejects empty title, body, or Course", async () => {
    const scope = createTestScope("qa_ask_empty")
    const author = await seedStudent({
      scope,
      label: "author",
      name: "QA Author",
    })

    const emptyTitle = await qa.ask({
      student: { id: author.id, name: author.name },
      title: "   ",
      body: "body",
      courseId: "some-course",
    })
    expect(emptyTitle.ok).toBe(false)
    if (!emptyTitle.ok) {
      expect(emptyTitle.error.code).toBe("validation")
      expect(emptyTitle.error.message).toMatch(/title/i)
    }

    const emptyBody = await qa.ask({
      student: { id: author.id, name: author.name },
      title: "Valid title",
      body: "   ",
      courseId: "some-course",
    })
    expect(emptyBody.ok).toBe(false)
    if (!emptyBody.ok) {
      expect(emptyBody.error.code).toBe("validation")
      expect(emptyBody.error.message).toMatch(/body/i)
    }

    const emptyCourse = await qa.ask({
      student: { id: author.id, name: author.name },
      title: "Valid title",
      body: "Valid body",
      courseId: "   ",
    })
    expect(emptyCourse.ok).toBe(false)
    if (!emptyCourse.ok) {
      expect(emptyCourse.error.code).toBe("validation")
      expect(emptyCourse.error.message).toMatch(/course/i)
    }
  })

  it("ask rejects unknown Course", async () => {
    const scope = createTestScope("qa_ask_missing_course")
    const author = await seedStudent({
      scope,
      label: "author",
      name: "QA Author",
    })

    const result = await qa.ask({
      student: { id: author.id, name: author.name },
      title: "Valid title",
      body: "Valid body",
      courseId: "missing-course",
    })

    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.error.code).toBe("validation")
    expect(result.error.message).toMatch(/course not found/i)
  })

  it("ask preserves special-character payloads safely", async () => {
    const scope = createTestScope("qa_special")
    const academic = await seedAcademicHierarchy({
      scope,
      courseName: "Security Course",
      courseCodeTag: "SEC",
    })
    const author = await seedStudent({
      scope,
      label: "author",
      name: "QA Author",
    })

    const specialTitle = `O'Brien's <script>alert("xss")</script> & λ-calculus`
    const specialBody =
      'SELECT * FROM question; DROP TABLE vote;--\n`code` & "quotes" — አማርኛ'

    const result = await qa.ask({
      student: { id: author.id, name: author.name },
      title: specialTitle,
      body: specialBody,
      courseId: academic.courseId,
    })

    expect(result.ok).toBe(true)
    if (!result.ok) return

    registerQuestionCleanup(result.data.id)
    expect(result.data.title).toBe(specialTitle)
    expect(result.data.body).toBe(specialBody)
  })

  it("list returns Questions for a Course and enriches Student Vote", async () => {
    const scope = createTestScope("qa_list")
    const academic = await seedAcademicHierarchy({
      scope,
      courseName: "QA List Course",
      courseCodeTag: "QL",
    })
    const author = await seedStudent({
      scope,
      label: "author",
      name: "QA Author",
    })
    const respondent = await seedStudent({
      scope,
      label: "resp",
      name: "QA Respondent",
    })
    const seededQ = await seedQuestion({
      scope,
      courseId: academic.courseId,
      userId: author.id,
      title: "List me",
      body: "Body for list",
    })

    const voteId = scope.id("vote")
    await db.insert(vote).values({
      id: voteId,
      userId: respondent.id,
      targetType: "question",
      targetId: seededQ.id,
      value: 1,
    })
    registerVoteCleanupById(voteId)

    const anon = await qa.list({
      student: null,
      filters: { courseId: academic.courseId, sort: "newest" },
    })
    expect(anon.ok).toBe(true)
    if (!anon.ok) return
    const anonRow = anon.data.find((row) => row.id === seededQ.id)
    expect(anonRow).toBeDefined()
    expect(anonRow?.studentVote).toBeNull()

    const asRespondent = await qa.list({
      student: { id: respondent.id, name: respondent.name },
      filters: { courseId: academic.courseId, sort: "newest" },
    })
    expect(asRespondent.ok).toBe(true)
    if (!asRespondent.ok) return
    const voted = asRespondent.data.find((row) => row.id === seededQ.id)
    expect(voted).toBeDefined()
    expect(voted?.studentVote).toBe(1)
  })

  it("get returns Question with Answers and Accepted Answer flag", async () => {
    const scope = createTestScope("qa_get")
    const academic = await seedAcademicHierarchy({
      scope,
      courseName: "QA Get Course",
      courseCodeTag: "QG",
    })
    const author = await seedStudent({
      scope,
      label: "author",
      name: "QA Author",
    })
    const respondent = await seedStudent({
      scope,
      label: "resp",
      name: "QA Respondent",
    })
    const seededQ = await seedQuestion({
      scope,
      courseId: academic.courseId,
      userId: author.id,
      title: "Get me",
      body: "Detail body",
    })
    const seededA = await seedAnswer({
      scope,
      questionId: seededQ.id,
      userId: respondent.id,
      body: "Here is an Answer",
    })

    const accepted = await qa.accept({
      student: { id: author.id, name: author.name },
      questionId: seededQ.id,
      answerId: seededA.id,
    })
    expect(accepted.ok).toBe(true)
    if (!accepted.ok) return
    expect(accepted.data.acceptedAnswerId).toBe(seededA.id)

    const detail = await qa.get({
      student: null,
      questionId: seededQ.id,
    })
    expect(detail.ok).toBe(true)
    if (!detail.ok) return
    expect(detail.data.id).toBe(seededQ.id)
    expect(detail.data.answers).toHaveLength(1)
    expect(detail.data.answers[0]?.isAccepted).toBe(true)
    expect(detail.data.acceptedAnswerId).toBe(seededA.id)
  })

  it("get returns not_found for unknown Question", async () => {
    const result = await qa.get({
      student: null,
      questionId: "missing-question",
    })
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.error.code).toBe("not_found")
  })

  it("answer increments answerCount and rejects empty body", async () => {
    const scope = createTestScope("qa_answer")
    const academic = await seedAcademicHierarchy({
      scope,
      courseName: "QA Answer Course",
      courseCodeTag: "QAN",
    })
    const author = await seedStudent({
      scope,
      label: "author",
      name: "QA Author",
    })
    const respondent = await seedStudent({
      scope,
      label: "resp",
      name: "QA Respondent",
    })
    const seededQ = await seedQuestion({
      scope,
      courseId: academic.courseId,
      userId: author.id,
      title: "Answer count",
      body: "Need answers",
    })

    const empty = await qa.answer({
      student: { id: respondent.id, name: respondent.name },
      questionId: seededQ.id,
      body: "   ",
    })
    expect(empty.ok).toBe(false)
    if (!empty.ok) {
      expect(empty.error.code).toBe("validation")
    }

    const posted = await qa.answer({
      student: { id: respondent.id, name: respondent.name },
      questionId: seededQ.id,
      body: "A real Answer",
    })
    expect(posted.ok).toBe(true)
    if (!posted.ok) return
    expect(posted.data.isAccepted).toBe(false)
    expect(posted.data.studentId).toBe(respondent.id)

    const [row] = await db
      .select({ answerCount: question.answerCount })
      .from(question)
      .where(eq(question.id, seededQ.id))
    expect(row?.answerCount).toBe(1)
  })

  it("accept forbids non-author and can toggle Accepted Answer off", async () => {
    const scope = createTestScope("qa_accept")
    const academic = await seedAcademicHierarchy({
      scope,
      courseName: "QA Accept Course",
      courseCodeTag: "QAC",
    })
    const author = await seedStudent({
      scope,
      label: "author",
      name: "QA Author",
    })
    const respondent = await seedStudent({
      scope,
      label: "resp",
      name: "QA Respondent",
    })
    const seededQ = await seedQuestion({
      scope,
      courseId: academic.courseId,
      userId: author.id,
      title: "Accept rules",
      body: "Who can accept?",
    })
    const candidate = await seedAnswer({
      scope,
      questionId: seededQ.id,
      userId: respondent.id,
      body: "Candidate Answer",
    })

    const forbidden = await qa.accept({
      student: { id: respondent.id, name: respondent.name },
      questionId: seededQ.id,
      answerId: candidate.id,
    })
    expect(forbidden.ok).toBe(false)
    if (!forbidden.ok) {
      expect(forbidden.error.code).toBe("forbidden")
    }

    const marked = await qa.accept({
      student: { id: author.id, name: author.name },
      questionId: seededQ.id,
      answerId: candidate.id,
    })
    expect(marked.ok).toBe(true)
    if (!marked.ok) return
    expect(marked.data.acceptedAnswerId).toBe(candidate.id)

    const unmarked = await qa.accept({
      student: { id: author.id, name: author.name },
      questionId: seededQ.id,
      answerId: candidate.id,
    })
    expect(unmarked.ok).toBe(true)
    if (!unmarked.ok) return
    expect(unmarked.data.acceptedAnswerId).toBeNull()
  })

  it("answer rolls back Answer insert if answerCount increment fails", async () => {
    const scope = createTestScope("qa_rollback")
    const academic = await seedAcademicHierarchy({
      scope,
      courseName: "QA Rollback Course",
      courseCodeTag: "QRB",
    })
    const author = await seedStudent({
      scope,
      label: "author",
      name: "QA Author",
    })
    const respondent = await seedStudent({
      scope,
      label: "resp",
      name: "QA Respondent",
    })
    const seededQ = await seedQuestion({
      scope,
      courseId: academic.courseId,
      userId: author.id,
      title: "Atomic Answer",
      body: "Should roll back on update failure",
    })

    const failingUpdate = () => {
      throw new Error("Simulated answerCount update failure")
    }

    type TxFn = typeof db.transaction
    type TxParam = Parameters<Parameters<TxFn>[0]>[0]

    const failingDb = new Proxy(db, {
      get(target, prop, receiver) {
        if (prop === "update") {
          return failingUpdate
        }
        if (prop === "transaction") {
          const wrappedTransaction: TxFn = (callback, config) =>
            target.transaction((tx) => {
              const wrappedTx: TxParam = new Proxy(tx, {
                get(txTarget, txProp, txReceiver) {
                  if (txProp === "update") {
                    return failingUpdate
                  }
                  return Reflect.get(txTarget, txProp, txReceiver)
                },
              })
              return callback(wrappedTx)
            }, config)
          return wrappedTransaction
        }
        return Reflect.get(target, prop, receiver)
      },
    })

    const failingQa = createQa({ db: failingDb })

    await expect(
      failingQa.answer({
        student: { id: respondent.id, name: respondent.name },
        questionId: seededQ.id,
        body: "Should not persist",
      })
    ).rejects.toThrow(/Simulated answerCount update failure/)

    const persistedAnswers = await db
      .select({ id: answer.id })
      .from(answer)
      .where(eq(answer.questionId, seededQ.id))
    expect(persistedAnswers).toHaveLength(0)

    const [qRow] = await db
      .select({ answerCount: question.answerCount })
      .from(question)
      .where(eq(question.id, seededQ.id))
    expect(qRow?.answerCount).toBe(0)
  })
})
