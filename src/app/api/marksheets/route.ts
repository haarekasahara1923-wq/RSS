import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/app/api/middleware'
import { prisma } from '@/lib/prisma'
import { ensureMarksheetTable } from '@/lib/marksheetService'

export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  const { error, user } = requireAuth(req)
  if (error) return error

  try {
    await ensureMarksheetTable()
    const sp = new URL(req.url).searchParams
    const courseId = sp.get('courseId')
    const studentId = sp.get('studentId')
    const session = sp.get('session') || '2025-26'

    const where: any = { tenantId: user!.tenantId, session }
    if (courseId) where.courseId = courseId
    if (studentId) where.studentId = studentId

    const marksheets = await prisma.marksheet.findMany({
      where,
      orderBy: { updatedAt: 'desc' },
    })

    return NextResponse.json({ success: true, data: marksheets })
  } catch (err: any) {
    console.error('Fetch marksheets error:', err)
    return NextResponse.json({ error: err?.message || 'Failed to fetch marksheets' }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  const { error, user } = requireAuth(req)
  if (error) return error

  try {
    await ensureMarksheetTable()
    const body = await req.json()
    const { studentId, courseId, session = '2025-26', templateType, rollNo, data, isPublished, publishDate } = body

    if (!studentId || !courseId || !templateType || !data) {
      return NextResponse.json({ error: 'studentId, courseId, templateType, and data are required' }, { status: 400 })
    }

    const parsedPublishDate = publishDate ? new Date(`${String(publishDate).slice(0, 10)}T00:00:00.000+05:30`) : null
    const publishFlag = typeof isPublished === 'boolean' ? isPublished : undefined

    const saved = await prisma.marksheet.upsert({
      where: {
        tenantId_studentId_session: {
          tenantId: user!.tenantId,
          studentId,
          session,
        },
      },
      create: {
        tenantId: user!.tenantId,
        studentId,
        courseId,
        session,
        templateType,
        rollNo: rollNo || null,
        data,
        isPublished: publishFlag ?? false,
        publishDate: parsedPublishDate,
        publishedAt: publishFlag ? new Date() : null,
        createdBy: user!.userId,
      },
      update: {
        courseId,
        templateType,
        rollNo: rollNo || null,
        data,
        ...(publishFlag !== undefined
          ? {
              isPublished: publishFlag,
              publishedAt: publishFlag ? new Date() : null,
            }
          : {}),
        ...(publishDate !== undefined ? { publishDate: parsedPublishDate } : {}),
      },
    })

    return NextResponse.json({ success: true, data: saved })
  } catch (err: any) {
    console.error('Save marksheet error:', err)
    return NextResponse.json({ error: err?.message || 'Failed to save marksheet' }, { status: 500 })
  }
}

export async function PATCH(req: NextRequest) {
  const { error, user } = requireAuth(req)
  if (error) return error

  if (user!.role !== 'SUPER_ADMIN' && user!.role !== 'COACHING_ADMIN') {
    return NextResponse.json({ error: 'Only Super Admin can publish marksheets' }, { status: 403 })
  }

  try {
    await ensureMarksheetTable()
    const body = await req.json()
    const { action, marksheetIds, publishDate } = body

    if (!action || !Array.isArray(marksheetIds) || marksheetIds.length === 0) {
      return NextResponse.json({ error: 'action and marksheetIds are required' }, { status: 400 })
    }

    const parsedDate = publishDate ? new Date(`${String(publishDate).slice(0, 10)}T00:00:00.000+05:30`) : new Date()

    if (action === 'publish') {
      await prisma.marksheet.updateMany({
        where: { tenantId: user!.tenantId, id: { in: marksheetIds } },
        data: {
          isPublished: true,
          publishDate: parsedDate,
          publishedAt: new Date(),
        },
      })
      return NextResponse.json({ success: true, message: `Published ${marksheetIds.length} marksheet(s) to Parent Portal` })
    }

    if (action === 'unpublish') {
      await prisma.marksheet.updateMany({
        where: { tenantId: user!.tenantId, id: { in: marksheetIds } },
        data: { isPublished: false },
      })
      return NextResponse.json({ success: true, message: 'Unpublished marksheet(s)' })
    }

    return NextResponse.json({ error: 'Invalid action' }, { status: 400 })
  } catch (err: any) {
    console.error('Publish marksheets error:', err)
    return NextResponse.json({ error: err?.message || 'Failed to update marksheets' }, { status: 500 })
  }
}
