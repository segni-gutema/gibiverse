"use client"

import * as React from "react"
import { Pencil, Trash2 } from "lucide-react"
import { Button } from "@gibiverse/ui/components/button"
import { useSession } from "@/lib/auth-client"
import { CourseMaterialDeleteDialog } from "@/components/course-material-delete-dialog"
import {
  CourseMaterialEditDialog,
  type EditableCourseMaterial,
} from "@/components/course-material-edit-dialog"

export type CourseMaterialActionsProps = {
  courseMaterial: EditableCourseMaterial & { studentId: string | null }
}

export function CourseMaterialActions({
  courseMaterial,
}: CourseMaterialActionsProps) {
  const { data: session } = useSession()
  const [editOpen, setEditOpen] = React.useState(false)
  const [deleteOpen, setDeleteOpen] = React.useState(false)

  const isAuthor =
    Boolean(session?.user?.id) && session?.user?.id === courseMaterial.studentId

  if (!isAuthor) {
    return null
  }

  return (
    <div
      className="flex items-center gap-2"
      data-testid="course-material-author-actions"
    >
      <Button
        type="button"
        variant="outline"
        size="lg"
        onClick={() => setEditOpen(true)}
        data-testid="edit-course-material-button"
      >
        <Pencil data-icon="inline-start" />
        Edit
      </Button>
      <Button
        type="button"
        variant="destructive"
        size="lg"
        onClick={() => setDeleteOpen(true)}
        data-testid="delete-course-material-button"
      >
        <Trash2 data-icon="inline-start" />
        Delete
      </Button>

      <CourseMaterialEditDialog
        open={editOpen}
        onOpenChange={setEditOpen}
        courseMaterial={courseMaterial}
      />
      <CourseMaterialDeleteDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        courseMaterial={courseMaterial}
      />
    </div>
  )
}
