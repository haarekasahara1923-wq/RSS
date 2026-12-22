import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/app/api/middleware'
import { prisma } from '@/lib/prisma'
import {
  ensureSessionBackupTable,
  executeSessionBackupAndRollover,
  getCurrentAcademicSession,
  getNextSessionLabel,
  getPreviousSessionLabel,
  previewSessionRollover,
} from '@/lib/sessionRollover'

export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  const { error, user } = requireAuth(req)
  if (error) return error

  if (user!.role !== 'SUPER_ADMIN' && user!.role !== 'COACHING_ADMIN') {
    return NextResponse.json({ error: 'Only Super Admin can access Session Backup' }, { status: 403 })
  }

  try {
    await ensureSessionBackupTable()
    const sp = new URL(req.url).searchParams
    const currentSession = getCurrentAcademicSession()
    const prevSession = getPreviousSessionLabel(currentSession)
    const includePreview = sp.get('preview') === '1'
    const autoCheck = sp.get('autoCheck') === '1'

    let autoRolledOver = false

    // Automatic annual April 1st rollover check:
    // On or after April 1 of a new session (e.g. 2027-28), if previous session (2026-27)
    // has not been rolled over yet, automatically create its March 31 backup & promote students!
    if (currentSession >= '2027-28') {
      const existingPrev = await prisma.sessionBackup.findUnique({
        where: { tenantId_session: { tenantId: user!.tenantId, session: prevSession } },
        select: { id: true, nextSession: true },
      })
      if (!existingPrev || !existingPrev.nextSession) {
        const activeCount = await prisma.student.count({
          where: { tenantId: user!.tenantId, status: 'ACTIVE' },
        })
        if (activeCount > 0) {
          await executeSessionBackupAndRollover({
            tenantId: user!.tenantId,
            session: prevSession,
            promote: true,
            userId: user!.userId,
          })
          autoRolledOver = true
        }
      }
    }

    if (autoCheck) {
      return NextResponse.json({ success: true, currentSession, autoRolledOver })
    }

    const backups = await prisma.sessionBackup.findMany({
      where: { tenantId: user!.tenantId },
      orderBy: { session: 'desc' },
    })

    const preview = includePreview
      ? await previewSessionRollover(user!.tenantId, currentSession)
      : undefined

    return NextResponse.json({
      success: true,
      currentSession,
      nextSession: getNextSessionLabel(currentSession),
      autoRolledOver,
      backups,
      preview,
    })
  } catch (err: any) {
    console.error('Session backup GET error:', err)
    return NextResponse.json({ error: err?.message || 'Failed to fetch session backups' }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  const { error, user } = requireAuth(req)
  if (error) return error

  if (user!.role !== 'SUPER_ADMIN') {
    return NextResponse.json({ error: 'Only Super Admin can run session backup / rollover' }, { status: 403 })
  }

  try {
    const body = await req.json()
    const currentSession = getCurrentAcademicSession()
    const session = body.session || currentSession
    const promote = Boolean(body.promote)

    if (promote) {
      const existing = await prisma.sessionBackup.findUnique({
        where: { tenantId_session: { tenantId: user!.tenantId, session } },
        select: { nextSession: true },
      })
      if (existing?.nextSession && !body.force) {
        return NextResponse.json(
          { error: `Session ${session} has already been promoted to ${existing.nextSession}.` },
          { status: 400 }
        )
      }
    }

    const backup = await executeSessionBackupAndRollover({
      tenantId: user!.tenantId,
      session,
      promote,
      userId: user!.userId,
    })

    return NextResponse.json({
      success: true,
      data: backup,
      message: promote
        ? `Session ${session} backed up (up to 31st March) and ${backup.promotedCount} student(s) promoted to ${backup.nextSession}!`
        : `Session ${session} backup snapshot saved (${backup.totalStudents} students).`,
    })
  } catch (err: any) {
    console.error('Session backup POST error:', err)
    return NextResponse.json({ error: err?.message || 'Failed to execute session backup' }, { status: 500 })
  }
}
