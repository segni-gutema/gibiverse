"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { Button } from "@gibiverse/ui/components/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@gibiverse/ui/components/dialog"
import { client } from "@gibiverse/api-client"

export function CourseMaterialDeleteDialog({
  open,
  onOpenChange,
  courseMaterial,
  onDeleted,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  courseMaterial: { id: string; title: string }
  onDeleted?: (id: string) => void
}) {
  const router = useRouter()
  const [error, setError] = React.useState<string | null>(null)
  const [isDeleting, setIsDeleting] = React.useState(false)

  const [prevOpen, setPrevOpen] = React.useState(open)
  if (open !== prevOpen) {
    setPrevOpen(open)
    if (open) {
      setError(null)
      setIsDeleting(false)
    }
  }

  function handleOpenChange(next: boolean) {
    if (!next) {
      setError(null)
    }
    onOpenChange(next)
  }

  async function handleDelete() {
    setIsDeleting(true)
    setError(null)
    try {
      const res = await client.api["course-materials"][":id"].$delete({
        param: { id: courseMaterial.id },
      })
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as {
          error?: string
        } | null
        throw new Error(body?.error || "Could not delete course material")
      }
      const deletedId = courseMaterial.id
      handleOpenChange(false)
      if (onDeleted) {
        onDeleted(deletedId)
      } else {
        router.push("/course-materials")
        router.refresh()
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not delete course material"
      )
      setIsDeleting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Delete Course Material</DialogTitle>
          <DialogDescription>
            Are you sure you want to delete “{courseMaterial.title}”? This
            permanently removes the Course Material and its file. This action
            cannot be undone.
          </DialogDescription>
        </DialogHeader>

        {error ? (
          <p className="text-sm text-destructive" role="alert">
            {error}
          </p>
        ) : null}

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            disabled={isDeleting}
            onClick={() => handleOpenChange(false)}
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="destructive"
            disabled={isDeleting}
            onClick={() => void handleDelete()}
          >
            {isDeleting ? "Deleting…" : "Delete Permanently"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
