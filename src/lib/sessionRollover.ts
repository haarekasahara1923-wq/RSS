import { prisma } from '@/lib/prisma'

let sessionBackupTableEnsured: Promise<void> | null = null

export async function ensureSessionBackupTable(): Promise<void> {
  if (!sessionBackupTableEnsured) {
    sessionBackupTableEnsured = (async () => {
      await prisma.$executeRawUnsafe(`
        CREATE TABLE IF NOT EXISTS "SessionBackup" (
          "id" TEXT NOT NULL,
          "tenantId" TEXT NOT NULL,
          "session" TEXT NOT NULL,
          "cutoffDate" TIMESTAMP(3) NOT NULL,
          "nextSession" TEXT,
          "totalStudents" INTEGER NOT NULL DEFAULT 0,
          "promotedCount" INTEGER NOT NULL DEFAULT 0,
          "passedCount" INTEGER NOT NULL DEFAULT 0,
          "totalFee" DOUBLE PRECISION NOT NULL DEFAULT 0,
          "paidFee" DOUBLE PRECISION NOT NULL DEFAULT 0,
          "pendingFee" DOUBLE PRECISION NOT NULL DEFAULT 0,
          "data" JSONB NOT NULL,
          "createdBy" TEXT,
          "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
          "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
          CONSTRAINT "SessionBackup_pkey" PRIMARY KEY ("id")
        )
      `)
      await prisma.$executeRawUnsafe(
        `CREATE UNIQUE INDEX IF NOT EXISTS "SessionBackup_tenantId_session_key" ON "SessionBackup"("tenantId", "session")`
      )
    })().catch(() => {
      sessionBackupTableEnsured = null
    })
  }
  await sessionBackupTableEnsured
}

/**
 * Indian academic session helper (1st April – 31st March).
 * Dec 2026 -> "2026-27"
 * Apr 1, 2027 -> "2027-28"
 */
export function getCurrentAcademicSession(now = new Date()): string {
  const ist = new Date(now.toLocaleString('en-US', { timeZone: 'Asia/Kolkata' }))
  const year = ist.getFullYear()
  const month = ist.getMonth() + 1 // 1..12
  const startYear = month >= 4 ? year : year - 1
  const endShort = String((startYear + 1) % 100).padStart(2, '0')
  return `${startYear}-${endShort}`
}

export function getNextSessionLabel(session: string): string {
  const m = session.match(/^(\d{4})-(\d{2})$/)
  if (!m) return '2027-28'
  const start = parseInt(m[1], 10) + 1
  return `${start}-${String((start + 1) % 100).padStart(2, '0')}`
}

export function getPreviousSessionLabel(session: string): string {
  const m = session.match(/^(\d{4})-(\d{2})$/)
  if (!m) return '2026-27'
  const start = parseInt(m[1], 10) - 1
  return `${start}-${String((start + 1) % 100).padStart(2, '0')}`
}

export function getSessionCutoffDate(session: string): Date {
  const m = session.match(/^(\d{4})-(\d{2})$/)
  const endYear = m ? parseInt(m[1], 10) + 1 : 2027
  return new Date(`${endYear}-03-31T23:59:59.999+05:30`)
}

const ROMAN_MAP: Record<string, number> = {
  xii: 12,
  xi: 11,
  x: 10,
  ix: 9,
  viii: 8,
  vii: 7,
  vi: 6,
  v: 5,
  iv: 4,
  iii: 3,
  ii: 2,
  i: 1,
}

export function getClassRank(name?: string | null): number | null {
  const s = (name || '').toLowerCase().trim()
  if (!s) return null
  if (/nursery|play/.test(s)) return 0
  if (/\bl\.?\s*k\.?\s*g\b|lower\s*kg/.test(s)) return 1
  if (/\bu\.?\s*k\.?\s*g\b|upper\s*kg/.test(s)) return 2

  const numMatch = s.match(/\b(12|11|10|9|8|7|6|5|4|3|2|1)(?:st|nd|rd|th)?\b/)
  if (numMatch) return parseInt(numMatch[1], 10) + 2

  const romanMatch = s.match(/\b(xii|xi|x|ix|viii|vii|vi|v|iv|iii|ii|i)\b/)
  if (romanMatch && ROMAN_MAP[romanMatch[1]]) {
    return ROMAN_MAP[romanMatch[1]] + 2
  }
  return null
}

export function resolveNextCourse(
  currentCourse: { id: string; name: string },
  courses: Array<{ id: string; name: string; fees: number; subjects: string[] }>,
  promotedToText?: string | null
) {
  if (promotedToText && promotedToText.trim()) {
    const clean = promotedToText.trim().toLowerCase()
    const direct = courses.find((c) => c.name.toLowerCase().trim() === clean)
    if (direct && direct.id !== currentCourse.id) return direct

    const targetRank = getClassRank(promotedToText)
    if (targetRank !== null) {
      const byRank = courses.find((c) => getClassRank(c.name) === targetRank && c.id !== currentCourse.id)
      if (byRank) return byRank
    }
  }

  const currentRank = getClassRank(currentCourse.name)
  if (currentRank !== null) {
    const nextByRank = courses.find((c) => getClassRank(c.name) === currentRank + 1)
    if (nextByRank) return nextByRank
  }

  return null
}

export async function previewSessionRollover(tenantId: string, session: string) {
  const [courses, students, marksheets] = await Promise.all([
    prisma.course.findMany({
      where: { tenantId, isActive: true },
      select: { id: true, name: true, fees: true, subjects: true },
    }),
    prisma.student.findMany({
      where: { tenantId, status: 'ACTIVE' },
      include: {
        course: { select: { id: true, name: true, fees: true, subjects: true } },
        batch: { select: { id: true, name: true } },
      },
      orderBy: [{ fullName: 'asc' }],
    }),
    prisma.marksheet.findMany({
      where: { tenantId, session },
      select: { studentId: true, data: true, rollNo: true },
    }),
  ])

  const msMap: Record<string, any> = {}
  for (const m of marksheets) msMap[m.studentId] = m

  return students.map((s) => {
    const ms = msMap[s.id]
    const promotedToText = ms?.data?.promotedTo || ''
    const nextCourse = resolveNextCourse(s.course, courses, promotedToText)
    const oldDue = Math.max(0, (s.totalFee || 0) - (s.paidFee || 0))
    const isRTE = (s.scholarshipScheme || '').toUpperCase() === 'RTE'
    const nextSessionFee = nextCourse ? (isRTE ? 0 : nextCourse.fees || 0) : 0

    return {
      studentId: s.id,
      scholarNo: s.scholarNo || s.studentId || '—',
      fullName: s.fullName,
      currentClass: s.course?.name || '—',
      marksheetPromotedTo: promotedToText || '—',
      nextClass: nextCourse ? nextCourse.name : 'PASSED OUT (Alumni)',
      nextSubjects: nextCourse ? nextCourse.subjects : [],
      oldDue,
      nextClassFee: nextSessionFee,
      newTotalFee: nextCourse ? nextSessionFee + oldDue : oldDue,
      action: nextCourse ? 'PROMOTE' : 'PASS_OUT',
    }
  })
}

export async function executeSessionBackupAndRollover(opts: {
  tenantId: string
  session: string
  promote: boolean
  userId?: string
}) {
  const { tenantId, session, promote, userId } = opts
  await ensureSessionBackupTable()

  const cutoffDate = getSessionCutoffDate(session)
  const nextSession = getNextSessionLabel(session)

  const [courses, batches, students, marksheets] = await Promise.all([
    prisma.course.findMany({
      where: { tenantId, isActive: true },
      select: { id: true, name: true, fees: true, subjects: true },
    }),
    prisma.batch.findMany({
      where: { tenantId, isActive: true },
      select: { id: true, courseId: true, name: true },
    }),
    prisma.student.findMany({
      where: { tenantId },
      include: {
        course: { select: { id: true, name: true, fees: true, subjects: true } },
        batch: { select: { id: true, name: true } },
        payments: {
          where: { createdAt: { lte: cutoffDate } },
          select: { id: true, receiptNo: true, amount: true, mode: true, createdAt: true },
        },
      },
      orderBy: [{ fullName: 'asc' }],
    }),
    prisma.marksheet.findMany({
      where: { tenantId, session },
      select: { studentId: true, rollNo: true, data: true, isPublished: true },
    }),
  ])

  const msMap: Record<string, any> = {}
  for (const m of marksheets) msMap[m.studentId] = m

  const snapshotRows = students.map((s) => {
    const ms = msMap[s.id]
    const totalFee = Number(s.totalFee || 0)
    const paidFee = Number(s.paidFee || 0)
    const dueFee = Math.max(0, totalFee - paidFee)
    return {
      id: s.id,
      studentId: s.studentId || '',
      scholarNo: s.scholarNo || '',
      fullName: s.fullName,
      fatherName: s.fatherName || '',
      motherName: s.motherName || '',
      phone: s.phone || '',
      parentPhone: s.parentPhone || '',
      dob: s.dob ? new Date(s.dob).toISOString().slice(0, 10) : '',
      gender: s.gender,
      className: s.course?.name || '',
      section: s.batch?.name || '',
      subjects: s.course?.subjects || [],
      status: s.status,
      totalFee,
      paidFee,
      previousDueFee: Number(s.previousDueFee || 0),
      dueFee,
      rollNo: ms?.rollNo || '',
      promotedTo: ms?.data?.promotedTo || '',
      annualResult: ms?.data?.summary?.annual?.result || '',
      annualPercentage: ms?.data?.summary?.annual?.percentage ?? '',
      paymentsCount: s.payments.length,
    }
  })

  const totalFeeSum = snapshotRows.reduce((a, r) => a + r.totalFee, 0)
  const paidFeeSum = snapshotRows.reduce((a, r) => a + r.paidFee, 0)
  const pendingFeeSum = snapshotRows.reduce((a, r) => a + r.dueFee, 0)

  let promotedCount = 0
  let passedCount = 0

  if (promote) {
    await prisma.$transaction(async (tx) => {
      for (const s of students) {
        if (s.status !== 'ACTIVE') continue
        const ms = msMap[s.id]
        const nextCourse = resolveNextCourse(s.course, courses, ms?.data?.promotedTo)
        const oldDue = Math.max(0, (s.totalFee || 0) - (s.paidFee || 0))
        const isRTE = (s.scholarshipScheme || '').toUpperCase() === 'RTE'

        if (nextCourse) {
          const matchingBatch =
            batches.find((b) => b.courseId === nextCourse.id && b.name === s.batch?.name) ||
            batches.find((b) => b.courseId === nextCourse.id)

          const nextSessionFee = isRTE ? 0 : nextCourse.fees || 0
          await tx.student.update({
            where: { id: s.id },
            data: {
              courseId: nextCourse.id,
              batchId: matchingBatch ? matchingBatch.id : null,
              previousDueFee: oldDue,
              totalFee: nextSessionFee + oldDue,
              paidFee: 0,
            },
          })
          promotedCount++
        } else {
          await tx.student.update({
            where: { id: s.id },
            data: { status: 'PASSED' },
          })
          passedCount++
        }
      }
    })
  }

  const backup = await prisma.sessionBackup.upsert({
    where: { tenantId_session: { tenantId, session } },
    create: {
      tenantId,
      session,
      cutoffDate,
      nextSession: promote ? nextSession : null,
      totalStudents: snapshotRows.length,
      promotedCount,
      passedCount,
      totalFee: totalFeeSum,
      paidFee: paidFeeSum,
      pendingFee: pendingFeeSum,
      data: {
        session,
        cutoffDate: cutoffDate.toISOString(),
        students: snapshotRows,
      },
      createdBy: userId || null,
    },
    update: {
      cutoffDate,
      ...(promote ? { nextSession, promotedCount, passedCount } : {}),
      totalStudents: snapshotRows.length,
      totalFee: totalFeeSum,
      paidFee: paidFeeSum,
      pendingFee: pendingFeeSum,
      data: {
        session,
        cutoffDate: cutoffDate.toISOString(),
        students: snapshotRows,
      },
    },
  })

  return backup
}
