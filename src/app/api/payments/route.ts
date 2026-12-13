import { NextRequest, NextResponse } from 'next/server'
export const dynamic = 'force-dynamic'
import { requireAuth, requireWriteAccess } from '@/app/api/middleware'
import { prisma } from '@/lib/prisma'
import { dayStart, dayEnd, todayIST } from '@/lib/accounts'
import { getNextReceiptNumber } from '@/lib/receiptNumber'
import { processSiblingCollectivePayment } from '@/lib/siblingPayment'

/** Convert YYYY-MM-DD into a timestamp; today's date keeps the current time */
function paymentDate(date?: string): Date | undefined {
    if (!date) return undefined
    const d = String(date).slice(0, 10)
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return undefined
    if (d === todayIST()) return new Date()
    return new Date(`${d}T12:00:00.000+05:30`)
}

export async function GET(req: NextRequest) {
    const { error, user } = requireAuth(req)
    if (error) return error

    try {
        const sp = new URL(req.url).searchParams
        const from = sp.get('from')
        const to = sp.get('to')
        const order = sp.get('order') === 'asc' ? 'asc' : 'desc'
        const where: any = { tenantId: user!.tenantId }
        if (from || to) {
            where.createdAt = {}
            if (from) where.createdAt.gte = dayStart(from)
            if (to) where.createdAt.lte = dayEnd(to)
        }
        const payments = await prisma.payment.findMany({
            where,
            include: {
                student: {
                    select: {
                        id: true,
                        fullName: true,
                        scholarNo: true,
                        studentId: true,
                        fatherName: true,
                        phone: true,
                        parentPhone: true,
                        totalFee: true,
                        paidFee: true,
                        course: { select: { name: true } },
                    }
                },
                fee: {
                    select: {
                        notes: true,
                    }
                }
            },
            orderBy: { createdAt: order }
        })

        const data = payments.map(p => ({
            ...p,
            studentName: p.student.fullName,
        }))

        return NextResponse.json({ success: true, data })
    } catch (err) {
        console.error('Fetch payments error:', err)
        return NextResponse.json({ error: 'Failed to fetch payments' }, { status: 500 })
    }
}

export async function POST(req: NextRequest) {
    const { error, user } = requireAuth(req)
    if (error) return error

    try {
        const body = await req.json()
        const { studentId, feeId, amount, mode, reference, receivedBy, notes, date, distributeSiblings, siblingGroupId } = body

        if (!studentId || !amount) {
            return NextResponse.json({ error: 'Student ID and amount are required' }, { status: 400 })
        }

        // If collective sibling deposit requested, execute proportionate sibling distribution
        if (distributeSiblings || siblingGroupId) {
            const result = await processSiblingCollectivePayment({
                tenantId: user!.tenantId,
                studentId,
                siblingGroupId,
                totalAmount: parseFloat(amount),
                mode,
                date,
                notes: notes || 'Collective Sibling Fee Installment',
                receivedBy: receivedBy || user!.email,
                userEmail: user!.email,
            })
            return NextResponse.json({ data: result, ...result }, { status: 201 })
        }

        // Use a transaction to ensure both payment is created and student's paidFee is updated
        const result = await prisma.$transaction(async (tx) => {
            // Sequential receipt number:
            // Tenant 1 (RSS Public Higher Secondary School) starts from 1001
            // Tenant 2 (RSS Public School) starts from 001 (continues undisturbed)
            const receiptNo = await getNextReceiptNumber(tx, user!.tenantId)

            const payment = await tx.payment.create({
                data: {
                    tenantId: user!.tenantId,
                    studentId,
                    feeId: feeId || null,
                    amount: parseFloat(amount),
                    mode: mode as any || 'CASH',
                    reference: reference || '',
                    receivedBy: receivedBy || '',
                    notes: notes || '',
                    receiptNo,
                    ...(paymentDate(date) ? { createdAt: paymentDate(date) } : {}),
                }
            })

            await tx.student.update({
                where: { id: studentId },
                data: {
                    paidFee: { increment: parseFloat(amount) }
                }
            })

            // Update Installment Fee status if provided
            if (feeId) {
                const feeRecord = await tx.fee.findUnique({ where: { id: feeId } });
                if (feeRecord) {
                    const newStatus = parseFloat(amount) >= feeRecord.amount ? 'PAID' : 'PARTIAL';
                    await tx.fee.update({
                        where: { id: feeId },
                        data: {
                            status: newStatus,
                            paidDate: new Date(),
                        }
                    });
                }
            }

            return payment
        })

        return NextResponse.json({ success: true, data: result }, { status: 201 })
    } catch (err) {
        console.error('Create payment error:', err)
        return NextResponse.json({ error: 'Failed to create payment' }, { status: 500 })
    }
}

export async function PATCH(req: NextRequest) {
    const { error, user } = requireAuth(req)
    if (error) return error

    try {
        const body = await req.json()
        const { id, amount, mode, reference, notes, date } = body

        if (!id) return NextResponse.json({ error: 'Payment ID is required' }, { status: 400 })

        const result = await prisma.$transaction(async (tx) => {
            const oldPayment = await tx.payment.findUnique({
                where: { id, tenantId: user!.tenantId }
            })
            if (!oldPayment) throw new Error('Payment not found')

            const amountDiff = (parseFloat(amount) || oldPayment.amount) - oldPayment.amount

            const updatedPayment = await tx.payment.update({
                where: { id },
                data: {
                    amount: amount !== undefined ? parseFloat(amount) : undefined,
                    mode: mode as any,
                    reference,
                    notes,
                    ...(paymentDate(date) ? { createdAt: paymentDate(date) } : {}),
                }
            })

            if (amountDiff !== 0) {
                await tx.student.update({
                    where: { id: oldPayment.studentId },
                    data: { paidFee: { increment: amountDiff } }
                })
            }

            return updatedPayment
        })

        return NextResponse.json({ success: true, data: result })
    } catch (err: any) {
        console.error('Update payment error:', err)
        return NextResponse.json({ error: err.message || 'Failed to update payment' }, { status: 500 })
    }
}

export async function DELETE(req: NextRequest) {
    const { error, user } = requireAuth(req)
    if (error) return error

    if (user!.role !== 'SUPER_ADMIN') {
        return NextResponse.json({ error: 'Only Super Admin can delete fee receipts' }, { status: 403 })
    }

    try {
        const sp = new URL(req.url).searchParams
        const id = sp.get('id')
        const deleteCollective = sp.get('deleteCollective') === 'true'
        if (!id) return NextResponse.json({ error: 'Payment ID is required' }, { status: 400 })

        const deletedCount = await prisma.$transaction(async (tx) => {
            const payment = await tx.payment.findUnique({
                where: { id, tenantId: user!.tenantId }
            })
            if (!payment) throw new Error('Receipt / Payment not found')

            let targets = [payment]
            if (deleteCollective && payment.notes) {
                const match = payment.notes.match(/Collective Receipt:\s*([A-Za-z0-9-]+)/i)
                if (match && match[1]) {
                    const parentRecNo = match[1]
                    const linked = await tx.payment.findMany({
                        where: {
                            tenantId: user!.tenantId,
                            OR: [
                                { receiptNo: { startsWith: `${parentRecNo}-` } },
                                { notes: { contains: `Collective Receipt: ${parentRecNo}` } },
                            ],
                        },
                    })
                    if (linked.length > 0) targets = linked
                }
            }

            const targetIds = targets.map(t => t.id)
            const affectedStudentIds = Array.from(new Set(targets.map(t => t.studentId)))
            const affectedFeeIds = Array.from(new Set(targets.map(t => t.feeId).filter(Boolean) as string[]))

            await tx.payment.deleteMany({
                where: { id: { in: targetIds }, tenantId: user!.tenantId },
            })

            // Recalculate each affected student's paidFee from remaining payments
            for (const studentId of affectedStudentIds) {
                const agg = await tx.payment.aggregate({
                    where: { tenantId: user!.tenantId, studentId },
                    _sum: { amount: true },
                })
                await tx.student.update({
                    where: { id: studentId },
                    data: { paidFee: agg._sum.amount || 0 },
                })
            }

            // Revert Fee installment status if linked
            for (const feeId of affectedFeeIds) {
                const fee = await tx.fee.findUnique({ where: { id: feeId } })
                if (!fee) continue
                const feeAgg = await tx.payment.aggregate({
                    where: { tenantId: user!.tenantId, feeId },
                    _sum: { amount: true },
                })
                const paidForFee = feeAgg._sum.amount || 0
                if (paidForFee <= 0) {
                    await tx.fee.update({
                        where: { id: feeId },
                        data: { status: 'PENDING', paidDate: null },
                    })
                } else if (paidForFee < fee.amount) {
                    await tx.fee.update({
                        where: { id: feeId },
                        data: { status: 'PARTIAL' },
                    })
                }
            }

            return targets.length
        })

        return NextResponse.json({
            success: true,
            deletedCount,
            message: `Deleted ${deletedCount} receipt record(s) and updated Fee Management, Fee Ledger, School Ledger & Parent Portal.`,
        })
    } catch (err: any) {
        console.error('Delete payment error:', err)
        return NextResponse.json({ error: err.message || 'Failed to delete payment' }, { status: 500 })
    }
}
