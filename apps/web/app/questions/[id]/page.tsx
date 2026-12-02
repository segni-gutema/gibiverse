import { notFound } from "next/navigation"
import { getServerClient } from "@/lib/server-api-client"
import { QuestionDiscussion } from "@/components/question-discussion"

export const dynamic = "force-dynamic"

type QuestionPageProps = {
  params: Promise<{ id: string }>
}

export default async function QuestionDetailPage({
  params,
}: QuestionPageProps) {
  const { id } = await params
  const client = await getServerClient()
  const res = await client.api.questions[":id"]
    .$get({
      param: { id },
    })
    .catch(() => null)

  if (!res || !res.ok) {
    notFound()
  }

  const question = await res.json()

  return <QuestionDiscussion initialQuestion={question} />
}
