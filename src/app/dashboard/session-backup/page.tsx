'use client'
import { useEffect, useState } from 'react'
import { useAuth } from '@/contexts/AuthContext'
import { formatCurrency } from '@/lib/utils'
import { downloadCSV, generateAndPrintPDF } from '@/lib/reportExport'
import { formatDateDDMMYYYY } from '@/lib/dateFormat'

export default function SessionBackupPage() {
  const { token, user, tenant } = useAuth()
  const [loading, setLoading] = useState(true)
  const [currentSession, setCurrentSession] = useState('2026-27')
  const [nextSession, setNextSession] = useState('2027-28')
  const [backups, setBackups] = useState<any[]>([])
  const [preview, setPreview] = useState<any[]>([])
  const [showPreview, setShowPreview] = useState(false)
  const [running, setRunning] = useState(false)
  const [toast, setToast] = useState('')

  const headers = { Authorization: `Bearer ${token}` }

  const showToast = (msg: string) => {
    setToast(msg)
    setTimeout(() => setToast(''), 5000)
  }

  const fetchBackups = async (withPreview = false) => {
    if (!token) return
    setLoading(true)
    try {
      const res = await fetch(`/api/session-backup${withPreview ? '?preview=1' : ''}`, { headers })
      const d = await res.json()
      if (d.success) {
        setCurrentSession(d.currentSession || '2026-27')
        setNextSession(d.nextSession || '2027-28')
        setBackups(d.backups || [])
        if (d.preview) setPreview(d.preview)
        if (d.autoRolledOver) {
          showToast(`✅ Annual April 1st rollover completed automatically for ${d.currentSession}!`)
        }
      }
    } catch {
      showToast('❌ Failed to load session backups')
    }
    setLoading(false)
  }

  useEffect(() => {
    if (token) fetchBackups(true)
  }, [token])

  const handleAction = async (promote: boolean) => {
    if (promote) {
      const ok = confirm(
        `Promote all active students from ${currentSession} to ${nextSession}?\n\n` +
          `1. A complete backup up to 31st March will be saved in Session Backup.\n` +
          `2. Each student will move to their promoted class (from Marksheet or next sequential class).\n` +
          `3. New class subjects & new class fee + any carried-forward dues will be mapped automatically.`
      )
      if (!ok) return
    }
    setRunning(true)
    try {
      const res = await fetch('/api/session-backup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({ session: currentSession, promote }),
      })
      const d = await res.json()
      if (d.success) {
        showToast(`✅ ${d.message}`)
        fetchBackups(true)
      } else {
        showToast('❌ ' + (d.error || 'Action failed'))
      }
    } catch {
      showToast('❌ Network error')
    }
    setRunning(false)
  }

  const downloadBackupCSV = (backup: any) => {
    const rows: any[] = backup?.data?.students || []
    const csvHeaders = [
      'Scholar No',
      'Student Name',
      'Father Name',
      'Mother Name',
      'Phone',
      'Class',
      'Section',
      'Subjects',
      'Status',
      'Total Fee',
      'Paid Fee',
      'Due Fee',
      'Roll No',
      'Promoted To',
      'Annual Result',
      'Annual %',
    ]
    const csvRows = rows.map((r) => [
      r.scholarNo || r.studentId || '',
      r.fullName || '',
      r.fatherName || '',
      r.motherName || '',
      r.phone || '',
      r.className || '',
      r.section || '',
      Array.isArray(r.subjects) ? r.subjects.join('; ') : '',
      r.status || '',
      r.totalFee ?? 0,
      r.paidFee ?? 0,
      r.dueFee ?? 0,
      r.rollNo || '',
      r.promotedTo || '',
      r.annualResult || '',
      r.annualPercentage ?? '',
    ])
    downloadCSV(`Session_Backup_${backup.session}_31Mar`, [csvHeaders, ...csvRows])
  }

  const downloadBackupPDF = (backup: any) => {
    const rows: any[] = backup?.data?.students || []
    generateAndPrintPDF({
      title: `Session Backup Report (${backup.session}) — Up to 31st March`,
      subtitle: `Cutoff Date: ${formatDateDDMMYYYY(backup.cutoffDate)} • Total Students: ${backup.totalStudents} • Promoted: ${backup.promotedCount}`,
      schoolName: tenant?.name || 'RSS Public School',
      schoolAddress: `${tenant?.address || ''}${tenant?.phone ? ` • 📞 ${tenant.phone}` : ''}`,
      stats: [
        { label: 'Session', value: backup.session },
        { label: 'Total Students', value: String(backup.totalStudents) },
        { label: 'Total Fee', value: formatCurrency(backup.totalFee), color: '#1e3a8a' },
        { label: 'Collected', value: formatCurrency(backup.paidFee), color: '#059669' },
        { label: 'Pending Due', value: formatCurrency(backup.pendingFee), color: '#dc2626' },
      ],
      tables: [
        {
          headers: ['#', 'Scholar No', 'Student Name', 'Class', 'Roll No', 'Promoted To', 'Total Fee', 'Paid', 'Due'],
          rows: rows.map((r, i) => [
            String(i + 1),
            r.scholarNo || r.studentId || '—',
            r.fullName || '—',
            `${r.className || ''}${r.section ? ` (${r.section})` : ''}`,
            r.rollNo || '—',
            r.promotedTo || '—',
            formatCurrency(r.totalFee || 0),
            formatCurrency(r.paidFee || 0),
            formatCurrency(r.dueFee || 0),
          ]),
        },
      ],
      notes: `Official 31st March student & fee archive backup for session ${backup.session}.`,
    })
  }

  const downloadBackupJSON = (backup: any) => {
    const blob = new Blob([JSON.stringify(backup.data, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `Session_Backup_${backup.session}_31Mar.json`
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {toast && (
        <div
          style={{
            position: 'fixed',
            top: '24px',
            left: '50%',
            transform: 'translateX(-50%)',
            background: toast.startsWith('✅') ? '#064e3b' : '#7f1d1d',
            color: 'white',
            padding: '12px 24px',
            borderRadius: '12px',
            zIndex: 99999,
            fontSize: '13px',
            fontWeight: '700',
            boxShadow: '0 8px 32px rgba(0,0,0,0.5)',
          }}
        >
          {toast}
        </div>
      )}

      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <h1 style={{ fontSize: '22px', fontWeight: '800', color: 'var(--text-primary)', margin: 0 }}>
            💾 Session Backup &amp; Annual Promotion
          </h1>
          <p style={{ fontSize: '13px', color: 'var(--text-muted)', marginTop: '4px' }}>
            Active Session: <strong style={{ color: '#10b981' }}>{currentSession}</strong> • Yearly 31st March Student Data Backup &amp; 1st April Class Promotion
          </p>
        </div>

        {user?.role === 'SUPER_ADMIN' && (
          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            <button
              type="button"
              disabled={running}
              onClick={() => handleAction(false)}
              className="btn btn-secondary"
              style={{ fontWeight: '700', fontSize: '13px' }}
            >
              💾 Save {currentSession} Backup Snapshot
            </button>
            <button
              type="button"
              disabled={running}
              onClick={() => handleAction(true)}
              className="btn btn-primary"
              style={{ background: 'linear-gradient(135deg, #6366f1, #4f46e5)', fontWeight: '800', fontSize: '13px' }}
            >
              {running ? 'Processing...' : `🚀 Backup 31st Mar & Promote to ${nextSession}`}
            </button>
          </div>
        )}
      </div>

      {/* Info Banner */}
      <div style={{ background: 'rgba(16,185,129,0.08)', border: '1px solid rgba(16,185,129,0.3)', borderRadius: '14px', padding: '14px 18px', fontSize: '12.5px', color: 'var(--text-primary)', lineHeight: 1.6 }}>
        <strong>🔄 Annual Cycle (Every Year 1st April):</strong><br />
        • 31st March tak ka poora student data, fee summary aur marksheet result automatically <strong>Session Backup</strong> mein archive hota hai.<br />
        • 1st April ko har active student apne Marksheet ke <em>&quot;Promoted to class&quot;</em> (ya next class) mein promote hokar naye session ke subjects aur new class fee (+ previous dues) ke saath ready ho jata hai.
      </div>

      {/* Saved Session Backups List */}
      <div style={{ background: 'var(--surface-2)', border: '1px solid var(--border)', borderRadius: '16px', padding: '18px' }}>
        <div style={{ fontSize: '15px', fontWeight: '800', marginBottom: '12px' }}>
          📦 Saved Session Backups ({backups.length})
        </div>

        {loading ? (
          <div style={{ textAlign: 'center', padding: '30px', color: 'var(--text-muted)' }}>Loading session backups...</div>
        ) : backups.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '32px', color: 'var(--text-muted)', border: '1px dashed var(--border)', borderRadius: '12px', fontSize: '13px' }}>
            No session backups saved yet. Click <strong>&quot;Save {currentSession} Backup Snapshot&quot;</strong> above to create one now, or it will auto-generate on 1st April.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {backups.map((b) => (
              <div
                key={b.id}
                style={{
                  background: 'var(--surface)',
                  border: '1px solid var(--border)',
                  borderRadius: '14px',
                  padding: '16px',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: '12px',
                }}
              >
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                    <span style={{ fontSize: '16px', fontWeight: '800', color: '#818cf8' }}>Session {b.session}</span>
                    <span style={{ fontSize: '11px', fontWeight: '700', padding: '3px 10px', borderRadius: '14px', background: 'rgba(16,185,129,0.14)', color: '#10b981' }}>
                      Cutoff: {formatDateDDMMYYYY(b.cutoffDate)}
                    </span>
                    {b.nextSession && (
                      <span style={{ fontSize: '11px', fontWeight: '700', padding: '3px 10px', borderRadius: '14px', background: 'rgba(99,102,241,0.14)', color: '#818cf8' }}>
                        Promoted → {b.nextSession} ({b.promotedCount} students)
                      </span>
                    )}
                  </div>
                  <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '6px', display: 'flex', gap: '14px', flexWrap: 'wrap' }}>
                    <span>Students: <strong>{b.totalStudents}</strong></span>
                    <span>Total Fee: <strong>{formatCurrency(b.totalFee)}</strong></span>
                    <span>Paid: <strong style={{ color: '#10b981' }}>{formatCurrency(b.paidFee)}</strong></span>
                    <span>Due: <strong style={{ color: '#f59e0b' }}>{formatCurrency(b.pendingFee)}</strong></span>
                  </div>
                </div>

                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  <button type="button" onClick={() => downloadBackupCSV(b)} className="btn btn-secondary" style={{ fontSize: '12px', fontWeight: '700' }}>
                    📊 Download CSV
                  </button>
                  <button type="button" onClick={() => downloadBackupPDF(b)} className="btn btn-secondary" style={{ fontSize: '12px', fontWeight: '700', background: 'rgba(245,158,11,0.14)', color: '#fbbf24', borderColor: 'rgba(245,158,11,0.4)' }}>
                    📄 Download PDF
                  </button>
                  <button type="button" onClick={() => downloadBackupJSON(b)} className="btn btn-secondary" style={{ fontSize: '12px', fontWeight: '700' }}>
                    📦 JSON
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Promotion Preview */}
      <div style={{ background: 'var(--surface-2)', border: '1px solid var(--border)', borderRadius: '16px', padding: '18px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: showPreview ? '12px' : 0 }}>
          <div>
            <div style={{ fontSize: '15px', fontWeight: '800' }}>
              🔍 Next Session Promotion Preview ({currentSession} → {nextSession})
            </div>
            <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
              {preview.length} active student(s) mapped with next class subjects &amp; fees
            </div>
          </div>
          <button type="button" onClick={() => setShowPreview((v) => !v)} className="btn btn-secondary" style={{ fontSize: '12px' }}>
            {showPreview ? 'Hide Preview ▲' : 'Show Preview ▼'}
          </button>
        </div>

        {showPreview && (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid var(--border)', color: 'var(--text-muted)', textAlign: 'left' }}>
                  <th style={{ padding: '8px 6px' }}>Scholar No</th>
                  <th style={{ padding: '8px 6px' }}>Student Name</th>
                  <th style={{ padding: '8px 6px' }}>Current Class</th>
                  <th style={{ padding: '8px 6px' }}>Marksheet Promoted To</th>
                  <th style={{ padding: '8px 6px' }}>Next Session Class</th>
                  <th style={{ padding: '8px 6px', textAlign: 'right' }}>Old Due</th>
                  <th style={{ padding: '8px 6px', textAlign: 'right' }}>New Class Fee</th>
                  <th style={{ padding: '8px 6px', textAlign: 'right' }}>New Total Fee</th>
                </tr>
              </thead>
              <tbody>
                {preview.map((p) => (
                  <tr key={p.studentId} style={{ borderBottom: '1px solid var(--border)' }}>
                    <td style={{ padding: '7px 6px' }}>{p.scholarNo}</td>
                    <td style={{ padding: '7px 6px', fontWeight: '700' }}>{p.fullName}</td>
                    <td style={{ padding: '7px 6px' }}>{p.currentClass}</td>
                    <td style={{ padding: '7px 6px', color: '#fbbf24' }}>{p.marksheetPromotedTo}</td>
                    <td style={{ padding: '7px 6px', fontWeight: '700', color: p.action === 'PROMOTE' ? '#10b981' : '#94a3b8' }}>
                      {p.nextClass}
                    </td>
                    <td style={{ padding: '7px 6px', textAlign: 'right' }}>{formatCurrency(p.oldDue)}</td>
                    <td style={{ padding: '7px 6px', textAlign: 'right' }}>{formatCurrency(p.nextClassFee)}</td>
                    <td style={{ padding: '7px 6px', textAlign: 'right', fontWeight: '700', color: '#818cf8' }}>{formatCurrency(p.newTotalFee)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}
