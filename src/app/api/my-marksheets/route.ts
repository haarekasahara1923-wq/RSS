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
    let studentIds: string[] = []

    if (user!.role === 'STUDENT') {
      const stu = await prisma.student.findUnique({ where: { userId: user!.userId }, select: { id: true } })
      if (stu) studentIds.push(stu.id)
    } else if (user!.role === 'PARENT') {
      const parent = await prisma.parentProfile.findUnique({
        where: { userId: user!.userId },
        include: { children: { select: { id: true } } },
      })
      if (parent) studentIds = parent.children.map((c) => c.id)
    }

    if (studentIds.length === 0) {
      return NextResponse.json({ success: true, data: [] })
    }

    const now = new Date()
    const marksheets = await prisma.marksheet.findMany({
      where: {
        tenantId: user!.tenantId,
        studentId: { in: studentIds },
        isPublished: true,
        OR: [{ publishDate: null }, { publishDate: { lte: now } }],
      },
      include: {
        student: {
          select: {
            id: true,
            fullName: true,
            fatherName: true,
            motherName: true,
            scholarNo: true,
            studentId: true,
            samagraId: true,
            medium: true,
            gender: true,
            dob: true,
            batch: { select: { name: true } },
          },
        },
        course: { select: { id: true, name: true, classGroup: true } },
        tenant: {
          select: {
            name: true,
            logo: true,
            address: true,
            phone: true,
            email: true,
            schoolCode: true,
            directorSign: true,
          },
        },
      },
      orderBy: { updatedAt: 'desc' },
    })

    return NextResponse.json({ success: true, data: marksheets })
  } catch (err: any) {
    console.error('Fetch my marksheets error:', err)
    return NextResponse.json({ error: 'Failed to fetch marksheets' }, { status: 500 })
  }
}
