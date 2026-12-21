import { prisma } from '@/lib/prisma'

let marksheetTableEnsured: Promise<void> | null = null

export async function ensureMarksheetTable(): Promise<void> {
  if (!marksheetTableEnsured) {
    marksheetTableEnsured = (async () => {
      await prisma.$executeRawUnsafe(`
        CREATE TABLE IF NOT EXISTS "Marksheet" (
          "id" TEXT NOT NULL,
          "tenantId" TEXT NOT NULL,
          "studentId" TEXT NOT NULL,
          "courseId" TEXT NOT NULL,
          "session" TEXT NOT NULL DEFAULT '2025-26',
          "templateType" TEXT NOT NULL,
          "rollNo" TEXT,
          "data" JSONB NOT NULL,
          "isPublished" BOOLEAN NOT NULL DEFAULT false,
          "publishDate" TIMESTAMP(3),
          "publishedAt" TIMESTAMP(3),
          "createdBy" TEXT,
          "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
          "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
          CONSTRAINT "Marksheet_pkey" PRIMARY KEY ("id")
        )
      `)
      await prisma.$executeRawUnsafe(
        `CREATE UNIQUE INDEX IF NOT EXISTS "Marksheet_tenantId_studentId_session_key" ON "Marksheet"("tenantId", "studentId", "session")`
      )
      await prisma.$executeRawUnsafe(
        `CREATE INDEX IF NOT EXISTS "Marksheet_tenantId_courseId_idx" ON "Marksheet"("tenantId", "courseId")`
      )
    })().catch(() => {
      marksheetTableEnsured = null
    })
  }
  await marksheetTableEnsured
}
