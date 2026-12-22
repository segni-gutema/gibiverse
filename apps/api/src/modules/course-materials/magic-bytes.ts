import type { CourseMaterialExtension } from "@gibiverse/shared/types"

const PDF_MAGIC = Buffer.from([0x25, 0x50, 0x44, 0x46, 0x2d]) // %PDF-
const ZIP_MAGIC = Buffer.from([0x50, 0x4b, 0x03, 0x04]) // PK\x03\x04

export function hasValidMagicBytes(
  extension: CourseMaterialExtension,
  bytes: Buffer
): boolean {
  if (extension === ".pdf") {
    return (
      bytes.byteLength >= PDF_MAGIC.byteLength &&
      bytes.subarray(0, PDF_MAGIC.byteLength).equals(PDF_MAGIC)
    )
  }

  if (extension === ".docx" || extension === ".pptx") {
    return (
      bytes.byteLength >= ZIP_MAGIC.byteLength &&
      bytes.subarray(0, ZIP_MAGIC.byteLength).equals(ZIP_MAGIC)
    )
  }

  return false
}
