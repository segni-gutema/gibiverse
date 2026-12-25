import Link from "next/link"
import {
  BookOpen,
  MessageSquareQuote,
  MessagesSquare,
  Plus,
  Settings,
} from "lucide-react"
import { Button } from "@gibiverse/ui/components/button"

export const dynamic = "force-dynamic"

type SearchParams = Promise<{ tab?: string | string[] }>

const TAB_CONFIG = {
  materials: {
    heading: "My Course Materials",
    description:
      "Browse, filter, edit, and delete Course Materials you have shared. Personal contribution lists are coming next.",
    icon: BookOpen,
  },
  questions: {
    heading: "My Questions",
    description:
      "Manage Questions you have asked across your courses. Personal contribution lists are coming next.",
    icon: MessageSquareQuote,
  },
  answers: {
    heading: "My Answers",
    description:
      "Review and manage Answers you have posted. Personal contribution lists are coming next.",
    icon: MessagesSquare,
  },
} as const

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: SearchParams
}) {
  const params = await searchParams
  const rawTab = typeof params.tab === "string" ? params.tab : "materials"
  const activeTab: keyof typeof TAB_CONFIG =
    rawTab === "questions"
      ? "questions"
      : rawTab === "answers"
        ? "answers"
        : "materials"

  const config = TAB_CONFIG[activeTab]
  const Icon = config.icon

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold tracking-tight text-foreground">
          {config.heading}
        </h1>
        <p className="text-sm text-muted-foreground">{config.description}</p>
      </div>

      <div className="flex flex-col items-start gap-4 rounded-xl border border-dashed border-border bg-card p-6 sm:p-8">
        <div className="flex size-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <Icon className="size-5" aria-hidden="true" />
        </div>
        <div className="flex flex-col gap-1">
          <h2 className="text-base font-semibold text-foreground">
            Manage your Gibiverse contributions
          </h2>
          <p className="max-w-xl text-sm text-muted-foreground">
            Start contributing by uploading a Course Material or asking a
            Question, or manage your credentials and sign-in options in Account
            Settings.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            nativeButton={false}
            render={<Link href="/course-materials/upload" />}
          >
            <Plus data-icon="inline-start" />
            Upload Course Material
          </Button>
          <Button
            variant="outline"
            size="sm"
            nativeButton={false}
            render={<Link href="/questions/ask" />}
          >
            <Plus data-icon="inline-start" />
            Ask Question
          </Button>
          <Button
            variant="ghost"
            size="sm"
            nativeButton={false}
            render={<Link href="/dashboard/account" />}
          >
            <Settings data-icon="inline-start" />
            Account Settings
          </Button>
        </div>
      </div>
    </div>
  )
}
