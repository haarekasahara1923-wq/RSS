'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useAuth } from '@/contexts/AuthContext'
import { openMarksheetPrintWindow, resolveMarksheetTemplateType } from '@/lib/marksheet'

export default function ParentMarksheetsPage() {
  const { token } = useAuth()
  const [marksheets, setMarksheets] = useState<any[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!token) return
    fetch('/api/my-marksheets', { headers: { Authorization: `Bearer ${token}` } })
      .then((r) => r.json())
      .then((d) => {
        if (d.success) setMarksheets(d.data || [])
        setLoading(false)
      })
      .catch(() => setLoading(false))
  }, [token])

  if (loading) {
    return <div style={{ color: 'white', textAlign: 'center', padding: '40px' }}>Loading marksheets...</div>
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '12px', background: 'linear-gradient(135deg, #1e293b, #0f172a)', padding: '16px', borderRadius: '14px', border: '1px solid #334155' }}>
        <Link href="/portal/parent" style={{ color: '#94a3b8', textDecoration: 'none', fontSize: '20px' }}>←</Link>
        <div>
          <h2 style={{ fontSize: '18px', fontWeight: '800', color: 'white', margin: 0 }}>🎓 Official Mark-Sheets</h2>
          <p style={{ fontSize: '12px', color: '#94a3b8', margin: '2px 0 0' }}>{marksheets.length} marksheet(s) published</p>
        </div>
      </div>

      {marksheets.length === 0 ? (
        <div style={{ background: '#1e293b', padding: '40px 20px', borderRadius: '16px', textAlign: 'center', border: '1px dashed #334155', color: '#94a3b8' }}>
          <div style={{ fontSize: '42px', marginBottom: '10px' }}>🎓</div>
          <div>No official marksheets published yet.</div>
          <div style={{ fontSize: '12px', color: '#64748b', marginTop: '6px' }}>Marksheets will appear here once released by the school.</div>
        </div>
      ) : (
        marksheets.map((m) => {
          const tpl = (m.templateType || resolveMarksheetTemplateType(m.course || {})) as any
          const annual = m.data?.summary?.annual
          return (
            <div key={m.id} style={{ background: '#1e293b', border: '1px solid #334155', borderRadius: '16px', padding: '18px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
              <div>
                <div style={{ fontSize: '16px', fontWeight: '800', color: 'white' }}>{m.student?.fullName}</div>
                <div style={{ fontSize: '12px', color: '#94a3b8', marginTop: '2px' }}>
                  Class: <strong style={{ color: '#a78bfa' }}>{m.course?.name}</strong> • Session: {m.session} • Roll No: <strong style={{ color: '#38bdf8' }}>{m.rollNo || m.student?.scholarNo || '—'}</strong>
                </div>
                {annual && annual.totalMax > 0 && (
                  <div style={{ fontSize: '12px', color: '#10b981', fontWeight: '700', marginTop: '4px' }}>
                    Annual Result: {annual.result} • {annual.percentage}% ({annual.division} Div • Grade {annual.grade})
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() =>
                  openMarksheetPrintWindow({
                    data: m.data,
                    templateType: tpl,
                    student: m.student,
                    course: m.course,
                    tenant: m.tenant,
                  })
                }
                style={{
                  background: 'linear-gradient(135deg, #10b981, #059669)',
                  color: 'white',
                  border: 'none',
                  padding: '10px 16px',
                  borderRadius: '10px',
                  fontSize: '13px',
                  fontWeight: '800',
                  cursor: 'pointer',
                }}
              >
                📄 Download Marksheet (PDF)
              </button>
            </div>
          )
        })
      )}
    </div>
  )
}
