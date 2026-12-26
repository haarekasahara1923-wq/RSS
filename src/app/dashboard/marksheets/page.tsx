'use client'
import { useEffect, useMemo, useState } from 'react'
import { useAuth } from '@/contexts/AuthContext'
import DateInput from '@/components/DateInput'
import { getGroupSubjects } from '@/lib/classGroups'
import { generateClassRollNumber } from '@/lib/rollNumber'
import {
  createEmptyMarksheetData,
  downloadMarksheetDOCX,
  MarksheetData,
  MarksheetTemplateType,
  mergeCoScholasticRows,
  openMarksheetPrintWindow,
  recalculateMarksheetData,
  resolveMarksheetTemplateType,
  splitCourseSubjects,
} from '@/lib/marksheet'

const GRADE_OPTIONS = ['A+', 'A', 'B+', 'B', 'C+', 'C', 'D', 'E']

const TEMPLATE_LABELS: Record<MarksheetTemplateType, { title: string; badge: string; color: string }> = {
  PRE_PRIMARY: {
    title: 'Pre-Primary Mark-Sheet (Nursery / LKG / UKG — Written 100 + Oral 100)',
    badge: 'Pre-Primary Template',
    color: '#ec4899',
  },
  PRIMARY: {
    title: 'Primary Mark-Sheet (Class 1st to 5th — Max / Obtained / Grade)',
    badge: 'Primary Template',
    color: '#3b82f6',
  },
  MIDDLE: {
    title: 'Middle / High School Mark-Sheet (Class 6th+ — Max / Obtained / Grade)',
    badge: 'Middle Template',
    color: '#10b981',
  },
}

export default function MarksheetsPage() {
  const { token, user, tenant } = useAuth()
  const [courses, setCourses] = useState<any[]>([])
  const [selectedCourseId, setSelectedCourseId] = useState('')
  const [session, setSession] = useState('2026-27')
  const [students, setStudents] = useState<any[]>([])
  const [marksheets, setMarksheets] = useState<any[]>([])
  const [loading, setLoading] = useState(false)
  const [toast, setToast] = useState('')

  // Editor state
  const [activeStudent, setActiveStudent] = useState<any>(null)
  const [formData, setFormData] = useState<MarksheetData | null>(null)
  const [publishDate, setPublishDate] = useState(() => new Date().toLocaleDateString('en-CA'))
  const [saving, setSaving] = useState(false)
  const [bulkPublishDate, setBulkPublishDate] = useState(() => new Date().toLocaleDateString('en-CA'))
  const [publishingAll, setPublishingAll] = useState(false)
  const [search, setSearch] = useState('')

  const headers = { Authorization: `Bearer ${token}` }

  const showToast = (msg: string) => {
    setToast(msg)
    setTimeout(() => setToast(''), 4000)
  }

  useEffect(() => {
    if (!token) return
    fetch('/api/courses', { headers, cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => {
        if (d.success) setCourses(d.data || [])
      })
      .catch(() => {})
  }, [token])

  const selectedCourse = useMemo(
    () => courses.find((c) => c.id === selectedCourseId) || null,
    [courses, selectedCourseId]
  )

  const templateType: MarksheetTemplateType = useMemo(
    () => resolveMarksheetTemplateType(selectedCourse || {}),
    [selectedCourse]
  )

  const courseSubjects = useMemo(() => {
    if (!selectedCourse) return []
    const list = getGroupSubjects(courses, [selectedCourse.id])
    return list.length > 0 ? list : ['English', 'Hindi', 'Maths', 'E.V.S.']
  }, [courses, selectedCourse])

  const { scoredSubjects, gradeOnlySubjects } = useMemo(
    () => splitCourseSubjects(courseSubjects),
    [courseSubjects]
  )

  const fetchClassData = async (courseId: string, sess: string) => {
    if (!token || !courseId) return
    setLoading(true)
    try {
      const [stuRes, msRes] = await Promise.all([
        fetch(`/api/students?courseId=${courseId}&status=ACTIVE`, { headers }).then((r) => r.json()),
        fetch(`/api/marksheets?courseId=${courseId}&session=${encodeURIComponent(sess)}`, { headers }).then((r) => r.json()),
      ])
      if (stuRes.success) {
        const list = (stuRes.data || []).slice().sort((a: any, b: any) => (a.fullName || '').localeCompare(b.fullName || ''))
        setStudents(list)
      } else {
        setStudents([])
      }
      if (msRes.success) setMarksheets(msRes.data || [])
      else setMarksheets([])
    } catch {
      setStudents([])
      setMarksheets([])
    }
    setLoading(false)
  }

  useEffect(() => {
    if (selectedCourseId) {
      setActiveStudent(null)
      setFormData(null)
      fetchClassData(selectedCourseId, session)
    } else {
      setStudents([])
      setMarksheets([])
    }
  }, [selectedCourseId, session, token])

  const marksheetByStudent = useMemo(() => {
    const map: Record<string, any> = {}
    for (const m of marksheets) {
      map[m.studentId] = m
    }
    return map
  }, [marksheets])

  const openStudentEditor = (student: any, idx: number) => {
    const existing = marksheetByStudent[student.id]
    const defaultRoll = existing?.rollNo || generateClassRollNumber(selectedCourse?.name, idx)
    const section = student.batchName || student.batch?.name || 'A'

    if (existing && existing.data) {
      const savedData: MarksheetData = existing.data
      const allowedSet = new Set(scoredSubjects.map((s) => s.trim().toLowerCase()))
      // Keep only subjects that are STILL in the course's scored subjects (removes deleted ones like Science & moves Drawing/Project to Grade-only)
      const keptRows = (savedData.subjects || []).filter((s: any) =>
        allowedSet.has(String(s.subject || '').trim().toLowerCase())
      )
      const keptNames = new Set(keptRows.map((s: any) => String(s.subject || '').trim().toLowerCase()))
      const missingRows = scoredSubjects
        .filter((subj) => !keptNames.has(subj.trim().toLowerCase()))
        .map((subject) => ({
          subject,
          quarterlyWritten: '' as const,
          quarterlyOral: '' as const,
          quarterlyTotal: 0,
          halfYearlyWritten: '' as const,
          halfYearlyOral: '' as const,
          halfYearlyTotal: 0,
          annualWritten: '' as const,
          annualOral: '' as const,
          annualTotal: 0,
          quarterlyMax: 100,
          quarterlyObtained: '' as const,
          quarterlyGrade: '',
          halfYearlyMax: 100,
          halfYearlyObtained: '' as const,
          halfYearlyGrade: '',
          annualMax: 100,
          annualTheory: '' as const,
          annualPractical: '' as const,
          annualObtained: '' as const,
          annualGrade: '',
        }))
      const merged = recalculateMarksheetData(
        {
          ...savedData,
          rollNo: savedData.rollNo || defaultRoll,
          section: savedData.section || section,
          subjects: [...keptRows, ...missingRows],
          coScholastic: mergeCoScholasticRows(templateType, gradeOnlySubjects, savedData.coScholastic || []),
        },
        templateType
      )
      setFormData(merged)
      if (existing.publishDate) {
        setPublishDate(new Date(existing.publishDate).toLocaleDateString('en-CA'))
      }
    } else {
      setFormData(createEmptyMarksheetData(courseSubjects, templateType, defaultRoll, section, session))
    }
    setActiveStudent(student)
  }

  const updateFormAndRecalc = (updater: (prev: MarksheetData) => MarksheetData) => {
    setFormData((prev) => {
      if (!prev) return prev
      return recalculateMarksheetData(updater(prev), templateType)
    })
  }

  const updateSubjectField = (rowIdx: number, field: string, rawVal: string) => {
    const val = rawVal === '' ? '' : Number(rawVal)
    updateFormAndRecalc((prev) => {
      const nextSubjects = prev.subjects.map((r, i) => (i === rowIdx ? { ...r, [field]: val } : r))
      return { ...prev, subjects: nextSubjects }
    })
  }

  const handleSave = async (publishNow = false) => {
    if (!activeStudent || !selectedCourse || !formData) return
    setSaving(true)
    try {
      const res = await fetch('/api/marksheets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({
          studentId: activeStudent.id,
          courseId: selectedCourse.id,
          session,
          templateType,
          rollNo: formData.rollNo,
          data: formData,
          isPublished: publishNow ? true : undefined,
          publishDate: publishNow ? publishDate : undefined,
        }),
      })
      const d = await res.json()
      if (d.success) {
        showToast(
          publishNow
            ? `🚀 Marksheet saved & scheduled for Parent Portal (${publishDate})!`
            : '✅ Marksheet saved successfully!'
        )
        fetchClassData(selectedCourse.id, session)
      } else {
        showToast('❌ ' + (d.error || 'Failed to save marksheet'))
      }
    } catch {
      showToast('❌ Network error while saving marksheet')
    }
    setSaving(false)
  }

  const handleBulkPublish = async () => {
    const ids = marksheets.map((m) => m.id)
    if (ids.length === 0) {
      showToast('⚠️ No saved marksheets found in this class yet.')
      return
    }
    setPublishingAll(true)
    try {
      const res = await fetch('/api/marksheets', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({
          action: 'publish',
          marksheetIds: ids,
          publishDate: bulkPublishDate,
        }),
      })
      const d = await res.json()
      if (d.success) {
        showToast(`🚀 ${d.message}`)
        fetchClassData(selectedCourseId, session)
      } else {
        showToast('❌ ' + (d.error || 'Failed to publish'))
      }
    } catch {
      showToast('❌ Network error')
    }
    setPublishingAll(false)
  }

  const filteredStudents = students.filter((s) => {
    if (!search.trim()) return true
    const q = search.toLowerCase()
    return (
      (s.fullName || '').toLowerCase().includes(q) ||
      (s.scholarNo || '').toLowerCase().includes(q) ||
      (s.fatherName || '').toLowerCase().includes(q)
    )
  })

  const tplMeta = TEMPLATE_LABELS[templateType]

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {toast && (
        <div
          style={{
            position: 'fixed',
            top: '24px',
            left: '50%',
            transform: 'translateX(-50%)',
            background: toast.startsWith('✅') || toast.startsWith('🚀') ? '#064e3b' : toast.startsWith('⚠️') ? '#78350f' : '#7f1d1d',
            color: 'white',
            padding: '12px 24px',
            borderRadius: '12px',
            zIndex: 99999,
            fontSize: '13px',
            fontWeight: '700',
            boxShadow: '0 8px 32px rgba(0,0,0,0.5)',
            border: '1px solid rgba(255,255,255,0.2)',
          }}
        >
          {toast}
        </div>
      )}

      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <h1 style={{ fontSize: '22px', fontWeight: '800', color: 'var(--text-primary)', margin: 0 }}>
            🎓 Marksheets &amp; Result Cards
          </h1>
          <p style={{ fontSize: '13px', color: 'var(--text-muted)', marginTop: '4px' }}>
            Class-group mapped templates (Pre-Primary, Primary, Middle) • Quarterly, Half Yearly &amp; Annual Exams • PDF, DOCX &amp; Parent Portal
          </p>
        </div>
      </div>

      {/* Class & Session Selector */}
      <div
        style={{
          background: 'var(--surface-2)',
          border: '1px solid var(--border)',
          borderRadius: '16px',
          padding: '18px 20px',
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
          gap: '14px',
          alignItems: 'end',
        }}
      >
        <div>
          <label className="label">Select Class *</label>
          <select
            className="input"
            value={selectedCourseId}
            onChange={(e) => setSelectedCourseId(e.target.value)}
          >
            <option value="">-- Select Class --</option>
            {courses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="label">Academic Session</label>
          <select className="input" value={session} onChange={(e) => setSession(e.target.value)}>
            <option value="2026-27">2026-27 (Current)</option>
            <option value="2027-28">2027-28</option>
            <option value="2028-29">2028-29</option>
            <option value="2025-26">2025-26</option>
          </select>
        </div>

        {selectedCourse && marksheets.length > 0 && (user?.role === 'SUPER_ADMIN' || user?.role === 'COACHING_ADMIN') && (
          <>
            <div>
              <label className="label">Parent Portal Publish Date</label>
              <DateInput
                className="input"
                value={bulkPublishDate}
                onChange={(e) => setBulkPublishDate(e.target.value)}
              />
            </div>
            <button
              type="button"
              onClick={handleBulkPublish}
              disabled={publishingAll}
              className="btn btn-primary"
              style={{ background: 'linear-gradient(135deg, #10b981, #059669)', fontWeight: '800', height: '42px' }}
            >
              {publishingAll ? 'Publishing...' : `🚀 Send All (${marksheets.length}) to Parent Portal`}
            </button>
          </>
        )}
      </div>

      {selectedCourse && (
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '10px',
            background: `${tplMeta.color}15`,
            border: `1px solid ${tplMeta.color}45`,
            padding: '10px 16px',
            borderRadius: '12px',
          }}
        >
          <div style={{ fontSize: '13px', fontWeight: '700', color: 'var(--text-primary)' }}>
            📋 Active Template: <span style={{ color: tplMeta.color }}>{tplMeta.title}</span>
          </div>
          <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
            Subjects: <strong>{courseSubjects.join(', ')}</strong>
          </div>
        </div>
      )}

      {/* Main Layout: Student List OR Marksheet Editor */}
      {!selectedCourseId ? (
        <div style={{ background: 'var(--surface-2)', border: '1px dashed var(--border)', borderRadius: '16px', padding: '48px 20px', textAlign: 'center' }}>
          <div style={{ fontSize: '44px', marginBottom: '10px' }}>🎓</div>
          <div style={{ fontSize: '16px', fontWeight: '700', color: 'var(--text-primary)' }}>Select a Class to View Students</div>
          <div style={{ fontSize: '13px', color: 'var(--text-muted)', marginTop: '6px' }}>
            Pre-Primary (Nursery–UKG), Primary (1st–5th), and Middle (6th–8th) templates load automatically based on class.
          </div>
        </div>
      ) : activeStudent && formData ? (
        /* ── Interactive Marksheet Editor ── */
        <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: '18px', padding: '20px', display: 'flex', flexDirection: 'column', gap: '18px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', borderBottom: '1px solid var(--border)', paddingBottom: '14px' }}>
            <div>
              <button
                type="button"
                onClick={() => {
                  setActiveStudent(null)
                  setFormData(null)
                }}
                style={{ background: 'none', border: 'none', color: '#818cf8', fontSize: '12px', fontWeight: '700', cursor: 'pointer', padding: 0, marginBottom: '4px' }}
              >
                ← Back to {selectedCourse?.name} Students List
              </button>
              <h2 style={{ fontSize: '18px', fontWeight: '800', margin: 0 }}>
                {activeStudent.fullName} — <span style={{ color: tplMeta.color }}>{tplMeta.badge}</span>
              </h2>
              <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '2px' }}>
                Father: {activeStudent.fatherName || '—'} • Adm/Scholar No: {activeStudent.scholarNo || activeStudent.studentId || '—'}
              </div>
            </div>

            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={() =>
                  openMarksheetPrintWindow({
                    data: formData,
                    templateType,
                    student: activeStudent,
                    course: selectedCourse,
                    tenant,
                  })
                }
                className="btn btn-secondary"
                style={{ fontSize: '12px', fontWeight: '700', background: 'rgba(245,158,11,0.14)', color: '#fbbf24', borderColor: 'rgba(245,158,11,0.4)' }}
              >
                📄 Download PDF
              </button>
              <button
                type="button"
                onClick={() =>
                  downloadMarksheetDOCX({
                    data: formData,
                    templateType,
                    student: activeStudent,
                    course: selectedCourse,
                    tenant,
                  })
                }
                className="btn btn-secondary"
                style={{ fontSize: '12px', fontWeight: '700', background: 'rgba(14,165,233,0.14)', color: '#38bdf8', borderColor: 'rgba(14,165,233,0.4)' }}
              >
                📝 Download DOCX
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => handleSave(false)}
                className="btn btn-primary"
                style={{ fontSize: '12px', fontWeight: '800' }}
              >
                {saving ? 'Saving...' : '💾 Save Marksheet'}
              </button>
              {(user?.role === 'SUPER_ADMIN' || user?.role === 'COACHING_ADMIN') && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleSave(true)}
                  className="btn btn-primary"
                  style={{ background: 'linear-gradient(135deg, #10b981, #059669)', fontSize: '12px', fontWeight: '800' }}
                >
                  🚀 Save &amp; Send to Parent Portal
                </button>
              )}
            </div>
          </div>

          {/* Roll No / Section / Publish Date */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '12px' }}>
            <div>
              <label className="label">Roll No.</label>
              <input
                className="input"
                value={formData.rollNo}
                onChange={(e) => setFormData({ ...formData, rollNo: e.target.value })}
              />
            </div>
            <div>
              <label className="label">Section</label>
              <input
                className="input"
                value={formData.section}
                onChange={(e) => setFormData({ ...formData, section: e.target.value })}
              />
            </div>
            <div>
              <label className="label">Date of Marksheet (Manual) *</label>
              <DateInput
                className="input"
                value={formData.marksheetDate || ''}
                onChange={(e) => setFormData({ ...formData, marksheetDate: e.target.value })}
              />
            </div>
            <div>
              <label className="label">Promoted to Class</label>
              <input
                className="input"
                placeholder="e.g. 1st / 3rd / 8th"
                value={formData.promotedTo}
                onChange={(e) => setFormData({ ...formData, promotedTo: e.target.value })}
              />
            </div>
            <div>
              <label className="label">School Will Reopen On</label>
              <DateInput
                className="input"
                value={formData.reopenDate}
                onChange={(e) => setFormData({ ...formData, reopenDate: e.target.value })}
              />
            </div>
            <div>
              <label className="label">Parent Portal Publish Date</label>
              <DateInput
                className="input"
                value={publishDate}
                onChange={(e) => setPublishDate(e.target.value)}
              />
            </div>
          </div>

          {/* Marks Entry Table */}
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
              <thead>
                {templateType === 'PRE_PRIMARY' ? (
                  <>
                    <tr style={{ background: 'var(--surface-2)' }}>
                      <th rowSpan={2} style={{ padding: '8px', border: '1px solid var(--border)', textAlign: 'left' }}>Subject</th>
                      <th colSpan={3} style={{ padding: '6px', border: '1px solid var(--border)', textAlign: 'center', color: '#f472b6' }}>Quarterly Exam</th>
                      <th colSpan={3} style={{ padding: '6px', border: '1px solid var(--border)', textAlign: 'center', color: '#38bdf8' }}>Half Yearly Exam</th>
                      <th colSpan={3} style={{ padding: '6px', border: '1px solid var(--border)', textAlign: 'center', color: '#10b981' }}>Annual Exam</th>
                    </tr>
                    <tr style={{ background: 'var(--surface-2)', fontSize: '11px' }}>
                      <th style={{ padding: '5px', border: '1px solid var(--border)' }}>Written (100)</th>
                      <th style={{ padding: '5px', border: '1px solid var(--border)' }}>Oral (100)</th>
                      <th style={{ padding: '5px', border: '1px solid var(--border)' }}>Total (200)</th>
                      <th style={{ padding: '5px', border: '1px solid var(--border)' }}>Written (100)</th>
                      <th style={{ padding: '5px', border: '1px solid var(--border)' }}>Oral (100)</th>
                      <th style={{ padding: '5px', border: '1px solid var(--border)' }}>Total (200)</th>
                      <th style={{ padding: '5px', border: '1px solid var(--border)' }}>Written (100)</th>
                      <th style={{ padding: '5px', border: '1px solid var(--border)' }}>Oral (100)</th>
                      <th style={{ padding: '5px', border: '1px solid var(--border)' }}>Total (200)</th>
                    </tr>
                  </>
                ) : (
                  <>
                    <tr style={{ background: 'var(--surface-2)' }}>
                      <th rowSpan={2} style={{ padding: '8px', border: '1px solid var(--border)', textAlign: 'left' }}>Subject</th>
                      <th colSpan={3} style={{ padding: '6px', border: '1px solid var(--border)', textAlign: 'center', color: '#f472b6' }}>Quarterly Exam</th>
                      <th colSpan={3} style={{ padding: '6px', border: '1px solid var(--border)', textAlign: 'center', color: '#38bdf8' }}>Half Yearly Exam</th>
                      <th colSpan={4} style={{ padding: '6px', border: '1px solid var(--border)', textAlign: 'center', color: '#10b981' }}>Annual Exam (Theory 80 + Practical/Project 20)</th>
                    </tr>
                    <tr style={{ background: 'var(--surface-2)', fontSize: '11px' }}>
                      <th style={{ padding: '5px', border: '1px solid var(--border)' }}>Max</th>
                      <th style={{ padding: '5px', border: '1px solid var(--border)' }}>Obtained</th>
                      <th style={{ padding: '5px', border: '1px solid var(--border)' }}>Grade</th>
                      <th style={{ padding: '5px', border: '1px solid var(--border)' }}>Max</th>
                      <th style={{ padding: '5px', border: '1px solid var(--border)' }}>Obtained</th>
                      <th style={{ padding: '5px', border: '1px solid var(--border)' }}>Grade</th>
                      <th style={{ padding: '5px', border: '1px solid var(--border)' }}>Theory (80)</th>
                      <th style={{ padding: '5px', border: '1px solid var(--border)' }}>Practical / Project (20)</th>
                      <th style={{ padding: '5px', border: '1px solid var(--border)' }}>Total (100)</th>
                      <th style={{ padding: '5px', border: '1px solid var(--border)' }}>Grade</th>
                    </tr>
                  </>
                )}
              </thead>
              <tbody>
                {formData.subjects.map((row, idx) =>
                  templateType === 'PRE_PRIMARY' ? (
                    <tr key={row.subject + idx}>
                      <td style={{ padding: '6px 8px', border: '1px solid var(--border)', fontWeight: '700' }}>{row.subject}</td>
                      <td style={{ padding: '4px', border: '1px solid var(--border)' }}>
                        <input type="number" min={0} max={100} className="input" style={{ padding: '6px', textAlign: 'center' }} value={row.quarterlyWritten ?? ''} onChange={(e) => updateSubjectField(idx, 'quarterlyWritten', e.target.value)} />
                      </td>
                      <td style={{ padding: '4px', border: '1px solid var(--border)' }}>
                        <input type="number" min={0} max={100} className="input" style={{ padding: '6px', textAlign: 'center' }} value={row.quarterlyOral ?? ''} onChange={(e) => updateSubjectField(idx, 'quarterlyOral', e.target.value)} />
                      </td>
                      <td style={{ padding: '6px', border: '1px solid var(--border)', textAlign: 'center', fontWeight: '800', color: '#10b981' }}>{row.quarterlyTotal ?? 0}</td>
                      <td style={{ padding: '4px', border: '1px solid var(--border)' }}>
                        <input type="number" min={0} max={100} className="input" style={{ padding: '6px', textAlign: 'center' }} value={row.halfYearlyWritten ?? ''} onChange={(e) => updateSubjectField(idx, 'halfYearlyWritten', e.target.value)} />
                      </td>
                      <td style={{ padding: '4px', border: '1px solid var(--border)' }}>
                        <input type="number" min={0} max={100} className="input" style={{ padding: '6px', textAlign: 'center' }} value={row.halfYearlyOral ?? ''} onChange={(e) => updateSubjectField(idx, 'halfYearlyOral', e.target.value)} />
                      </td>
                      <td style={{ padding: '6px', border: '1px solid var(--border)', textAlign: 'center', fontWeight: '800', color: '#10b981' }}>{row.halfYearlyTotal ?? 0}</td>
                      <td style={{ padding: '4px', border: '1px solid var(--border)' }}>
                        <input type="number" min={0} max={100} className="input" style={{ padding: '6px', textAlign: 'center' }} value={row.annualWritten ?? ''} onChange={(e) => updateSubjectField(idx, 'annualWritten', e.target.value)} />
                      </td>
                      <td style={{ padding: '4px', border: '1px solid var(--border)' }}>
                        <input type="number" min={0} max={100} className="input" style={{ padding: '6px', textAlign: 'center' }} value={row.annualOral ?? ''} onChange={(e) => updateSubjectField(idx, 'annualOral', e.target.value)} />
                      </td>
                      <td style={{ padding: '6px', border: '1px solid var(--border)', textAlign: 'center', fontWeight: '800', color: '#10b981' }}>{row.annualTotal ?? 0}</td>
                    </tr>
                  ) : (
                    <tr key={row.subject + idx}>
                      <td style={{ padding: '6px 8px', border: '1px solid var(--border)', fontWeight: '700' }}>{row.subject}</td>
                      <td style={{ padding: '4px', border: '1px solid var(--border)' }}>
                        <input type="number" min={1} className="input" style={{ padding: '6px', textAlign: 'center' }} value={row.quarterlyMax ?? 100} onChange={(e) => updateSubjectField(idx, 'quarterlyMax', e.target.value)} />
                      </td>
                      <td style={{ padding: '4px', border: '1px solid var(--border)' }}>
                        <input type="number" min={0} className="input" style={{ padding: '6px', textAlign: 'center' }} value={row.quarterlyObtained ?? ''} onChange={(e) => updateSubjectField(idx, 'quarterlyObtained', e.target.value)} />
                      </td>
                      <td style={{ padding: '6px', border: '1px solid var(--border)', textAlign: 'center', fontWeight: '800', color: '#a78bfa' }}>{row.quarterlyGrade || '—'}</td>
                      <td style={{ padding: '4px', border: '1px solid var(--border)' }}>
                        <input type="number" min={1} className="input" style={{ padding: '6px', textAlign: 'center' }} value={row.halfYearlyMax ?? 100} onChange={(e) => updateSubjectField(idx, 'halfYearlyMax', e.target.value)} />
                      </td>
                      <td style={{ padding: '4px', border: '1px solid var(--border)' }}>
                        <input type="number" min={0} className="input" style={{ padding: '6px', textAlign: 'center' }} value={row.halfYearlyObtained ?? ''} onChange={(e) => updateSubjectField(idx, 'halfYearlyObtained', e.target.value)} />
                      </td>
                      <td style={{ padding: '6px', border: '1px solid var(--border)', textAlign: 'center', fontWeight: '800', color: '#a78bfa' }}>{row.halfYearlyGrade || '—'}</td>
                      <td style={{ padding: '4px', border: '1px solid var(--border)' }}>
                        <input type="number" min={0} max={80} className="input" style={{ padding: '6px', textAlign: 'center' }} value={row.annualTheory ?? ''} onChange={(e) => updateSubjectField(idx, 'annualTheory', e.target.value)} />
                      </td>
                      <td style={{ padding: '4px', border: '1px solid var(--border)' }}>
                        <input type="number" min={0} max={20} className="input" style={{ padding: '6px', textAlign: 'center' }} value={row.annualPractical ?? ''} onChange={(e) => updateSubjectField(idx, 'annualPractical', e.target.value)} />
                      </td>
                      <td style={{ padding: '6px', border: '1px solid var(--border)', textAlign: 'center', fontWeight: '800', color: '#10b981' }}>{row.annualObtained === '' ? '—' : row.annualObtained}</td>
                      <td style={{ padding: '6px', border: '1px solid var(--border)', textAlign: 'center', fontWeight: '800', color: '#a78bfa' }}>{row.annualGrade || '—'}</td>
                    </tr>
                  )
                )}
              </tbody>
            </table>
          </div>

          {/* Co-Scholastic Grades */}
          <div>
            <div style={{ fontSize: '13px', fontWeight: '800', marginBottom: '8px', color: 'var(--text-primary)' }}>
              🎨 Co-Scholastic Activity Grades
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '10px' }}>
              {formData.coScholastic.map((c, idx) => (
                <div key={c.name} style={{ background: 'var(--surface-2)', border: '1px solid var(--border)', borderRadius: '10px', padding: '10px' }}>
                  <div style={{ fontSize: '12px', fontWeight: '800', marginBottom: '6px' }}>{c.name}</div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '6px' }}>
                    {(['quarterly', 'halfYearly', 'annual'] as const).map((ex) => (
                      <div key={ex}>
                        <label style={{ fontSize: '10px', color: 'var(--text-muted)', display: 'block' }}>
                          {ex === 'quarterly' ? 'Qtr' : ex === 'halfYearly' ? 'HY' : 'Ann'}
                        </label>
                        <select
                          className="input"
                          style={{ padding: '4px', fontSize: '12px' }}
                          value={c[ex]}
                          onChange={(e) => {
                            const val = e.target.value
                            updateFormAndRecalc((prev) => ({
                              ...prev,
                              coScholastic: prev.coScholastic.map((item, i) => (i === idx ? { ...item, [ex]: val } : item)),
                            }))
                          }}
                        >
                          {GRADE_OPTIONS.map((g) => (
                            <option key={g} value={g}>{g}</option>
                          ))}
                        </select>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Auto-Calculated Summary Preview + Rank & Remarks */}
          <div style={{ background: 'var(--surface-2)', border: '1px solid var(--border)', borderRadius: '12px', padding: '14px' }}>
            <div style={{ fontSize: '13px', fontWeight: '800', marginBottom: '10px' }}>
              📊 Auto-Calculated Result Summary
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px' }}>
              {(['quarterly', 'halfYearly', 'annual'] as const).map((ex) => {
                const s = formData.summary[ex]
                const label = ex === 'quarterly' ? 'Quarterly Exam' : ex === 'halfYearly' ? 'Half Yearly Exam' : 'Annual Exam'
                return (
                  <div key={ex} style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: '10px', padding: '12px', display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '12px' }}>
                    <div style={{ fontWeight: '800', color: '#818cf8' }}>{label}</div>
                    <div>Total: <strong>{s.totalObtained} / {s.totalMax}</strong></div>
                    <div>Percentage: <strong>{s.totalMax ? `${s.percentage}%` : '—'}</strong> • Grade: <strong>{s.grade}</strong></div>
                    <div>Division: <strong>{s.division}</strong> • Result: <strong style={{ color: s.result === 'Pass' ? '#10b981' : '#f59e0b' }}>{s.result}</strong></div>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: '6px', marginTop: '4px' }}>
                      <input
                        className="input"
                        placeholder="Rank (1st)"
                        style={{ padding: '5px 8px', fontSize: '11px' }}
                        value={s.rank}
                        onChange={(e) => {
                          const val = e.target.value
                          setFormData((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  summary: { ...prev.summary, [ex]: { ...prev.summary[ex], rank: val } },
                                }
                              : prev
                          )
                        }}
                      />
                      <input
                        className="input"
                        placeholder="Remarks"
                        style={{ padding: '5px 8px', fontSize: '11px' }}
                        value={s.remarks}
                        onChange={(e) => {
                          const val = e.target.value
                          setFormData((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  summary: { ...prev.summary, [ex]: { ...prev.summary[ex], remarks: val } },
                                }
                              : prev
                          )
                        }}
                      />
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        </div>
      ) : (
        /* ── Class Students List ── */
        <div style={{ background: 'var(--surface-2)', border: '1px solid var(--border)', borderRadius: '16px', padding: '16px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
            <input
              type="text"
              className="input"
              placeholder="🔍 Search student by name, scholar no..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              style={{ maxWidth: '340px' }}
            />
            <div style={{ fontSize: '12px', color: 'var(--text-muted)', fontWeight: '600' }}>
              {filteredStudents.length} Student(s) in {selectedCourse?.name}
            </div>
          </div>

          {loading ? (
            <div style={{ textAlign: 'center', padding: '40px', color: 'var(--text-muted)' }}>Loading class students...</div>
          ) : filteredStudents.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '40px', color: 'var(--text-muted)' }}>No active students found in this class.</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {filteredStudents.map((stu, idx) => {
                const ms = marksheetByStudent[stu.id]
                const roll = ms?.rollNo || generateClassRollNumber(selectedCourse?.name, idx)
                return (
                  <div
                    key={stu.id}
                    onClick={() => openStudentEditor(stu, idx)}
                    style={{
                      background: 'var(--surface)',
                      border: '1px solid var(--border)',
                      borderRadius: '12px',
                      padding: '12px 16px',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      flexWrap: 'wrap',
                      gap: '10px',
                      cursor: 'pointer',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                      <div className="avatar" style={{ width: '40px', height: '40px', overflow: 'hidden', flexShrink: 0 }}>
                        {stu.photo ? (
                          <img src={stu.photo} alt={stu.fullName} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                        ) : (
                          stu.fullName.charAt(0)
                        )}
                      </div>
                      <div>
                        <div style={{ fontSize: '14px', fontWeight: '800', color: 'var(--text-primary)' }}>{stu.fullName}</div>
                        <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                          Roll No: <strong style={{ color: '#38bdf8' }}>{roll}</strong> • Scholar No: {stu.scholarNo || '—'} • Father: {stu.fatherName || '—'}
                        </div>
                      </div>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      {ms?.isPublished ? (
                        <span style={{ fontSize: '11px', fontWeight: '800', color: '#10b981', background: 'rgba(16,185,129,0.15)', padding: '4px 10px', borderRadius: '16px' }}>
                          Published ✓
                        </span>
                      ) : ms ? (
                        <span style={{ fontSize: '11px', fontWeight: '800', color: '#fbbf24', background: 'rgba(245,158,11,0.15)', padding: '4px 10px', borderRadius: '16px' }}>
                          Saved (Draft)
                        </span>
                      ) : (
                        <span style={{ fontSize: '11px', fontWeight: '700', color: '#94a3b8', background: 'rgba(148,163,184,0.15)', padding: '4px 10px', borderRadius: '16px' }}>
                          Not Filled
                        </span>
                      )}
                      <button type="button" className="btn btn-primary" style={{ fontSize: '12px', padding: '6px 12px' }}>
                        {ms ? '✏️ Edit Marksheet' : '➕ Fill Marksheet'}
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
