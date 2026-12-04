import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { verifyAccessToken } from '@/lib/auth'

export const dynamic = 'force-dynamic'

const TENANT_SELECT = {
    id: true,
    name: true,
    logo: true,
    themeColor: true,
    phone: true,
    email: true,
    address: true,
    schoolCode: true,
    registrationCode: true,
    diseCode: true,
    directorSign: true,
}

export async function GET(req: NextRequest) {
    try {
        const token = req.headers.get('authorization')?.split(' ')[1]
        if (!token) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

        const user = verifyAccessToken(token)
        if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

        const tenant = await prisma.tenant.findUnique({
            where: { id: user.tenantId },
            select: TENANT_SELECT,
        })

        if (!tenant) return NextResponse.json({ error: 'School not found' }, { status: 404 })
        return NextResponse.json({ success: true, tenant })
    } catch (error) {
        console.error('Profile fetch error:', error)
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
    }
}

export async function PUT(req: NextRequest) {
    try {
        const token = req.headers.get('authorization')?.split(' ')[1]
        if (!token) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
        
        const user = verifyAccessToken(token)
        if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

        const body = await req.json()
        const { name, phone, email, address, themeColor, logo, registrationCode, diseCode } = body

        if (user.role !== 'SUPER_ADMIN' && user.role !== 'COACHING_ADMIN') {
            return NextResponse.json({ error: 'Only Super Admin can update school profile' }, { status: 403 })
        }

        if (!name || !String(name).trim()) {
            return NextResponse.json({ error: 'School name is required' }, { status: 400 })
        }

        const updatedTenant = await prisma.tenant.update({
            where: { id: user.tenantId },
            data: {
                name: String(name).trim(),
                phone: phone ?? null,
                email: email ?? null,
                address: address ?? null,
                themeColor: themeColor || '#6366f1',
                registrationCode: registrationCode ?? null,
                diseCode: diseCode ?? null,
                ...(logo !== undefined ? { logo: logo || null } : {})
            },
            select: TENANT_SELECT,
        })

        return NextResponse.json({ success: true, tenant: updatedTenant })
    } catch (error: any) {
        console.error('Profile update error:', error)
        return NextResponse.json({ error: error?.message || 'Internal server error' }, { status: 500 })
    }
}
