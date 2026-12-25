"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { MessageSquarePlus } from "lucide-react"
import { Button } from "@gibiverse/ui/components/button"
import {
  buildAskQuestionHref,
  getAskSignInHref,
} from "@/app/questions/presentation"
import { useSession } from "@/lib/auth-client"

export type AskQuestionButtonProps = {
  initialCourseId?: string
  initialUniversityId?: string
}

export function AskQuestionButton({
  initialCourseId,
  initialUniversityId,
}: AskQuestionButtonProps) {
  const router = useRouter()
  const { data: session, isPending } = useSession()

  function handleClick() {
    if (isPending) return
    const target = buildAskQuestionHref({
      initialCourseId,
      initialUniversityId,
    })
    if (!session?.user) {
      router.push(getAskSignInHref(target))
      return
    }
    router.push(target)
  }

  return (
    <Button type="button" onClick={handleClick} disabled={isPending}>
      <MessageSquarePlus data-icon="inline-start" />
      Ask a Question
    </Button>
  )
}
