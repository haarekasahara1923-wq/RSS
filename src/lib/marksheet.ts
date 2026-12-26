import {
  AlignmentType,
  BorderStyle,
  Document,
  HeadingLevel,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx'
import { getCourseClassGroup } from '@/lib/classGroups'

export type MarksheetTemplateType = 'PRE_PRIMARY' | 'PRIMARY' | 'MIDDLE'
export type ExamKey = 'quarterly' | 'halfYearly' | 'annual'

export interface PrePrimaryExamScore {
  written: number | ''
  oral: number | ''
  total: number
}

export interface StandardExamScore {
  max: number
  obtained: number | ''
  grade: string
}

export interface MarksheetSubjectRow {
  subject: string
  // Pre-primary (Written 75 + Oral 25 = 100)
  quarterlyWritten?: number | ''
  quarterlyOral?: number | ''
  quarterlyTotal?: number
  halfYearlyWritten?: number | ''
  halfYearlyOral?: number | ''
  halfYearlyTotal?: number
  annualWritten?: number | ''
  annualOral?: number | ''
  annualTotal?: number
  // Primary & Middle (Max + Obtained + Grade)
  quarterlyMax?: number
  quarterlyObtained?: number | ''
  quarterlyGrade?: string
  halfYearlyMax?: number
  halfYearlyObtained?: number | ''
  halfYearlyGrade?: string
  annualMax?: number
  annualTheory?: number | ''
  annualPractical?: number | ''
  annualObtained?: number | ''
  annualGrade?: string
}

export interface CoScholasticRow {
  name: string
  quarterly: string
  halfYearly: string
  annual: string
}

export interface ExamSummaryCol {
  totalMax: number
  totalObtained: number
  percentage: number
  result: string
  division: string
  grade: string
  rank: string
  remarks: string
}

export interface MarksheetData {
  session: string
  rollNo: string
  section: string
  subjects: MarksheetSubjectRow[]
  coScholastic: CoScholasticRow[]
  summary: {
    quarterly: ExamSummaryCol
    halfYearly: ExamSummaryCol
    annual: ExamSummaryCol
  }
  promotedTo: string
  reopenDate: string
  marksheetDate?: string
}

export function resolveMarksheetTemplateType(course: {
  name?: string
  classGroup?: string | null
}): MarksheetTemplateType {
  const group = getCourseClassGroup(course)
  if (group === 'Pre Primary') return 'PRE_PRIMARY'
  if (group === 'Primary') return 'PRIMARY'
  return 'MIDDLE'
}

export function computeGrade(pct: number): string {
  if (pct >= 91) return 'A+'
  if (pct >= 81) return 'A'
  if (pct >= 71) return 'B+'
  if (pct >= 61) return 'B'
  if (pct >= 51) return 'C+'
  if (pct >= 41) return 'C'
  if (pct >= 33) return 'D'
  return 'E'
}

export function computeDivision(pct: number, isPass: boolean): string {
  if (!isPass) return 'Fail'
  if (pct >= 60) return 'First'
  if (pct >= 45) return 'Second'
  if (pct >= 33) return 'Third'
  return 'Fail'
}

export function computeRemarks(pct: number, isPass: boolean): string {
  if (!isPass) return 'Need Improvement'
  if (pct >= 85) return 'Excellent Performance, Keep it up'
  if (pct >= 70) return 'Very Good Performance'
  if (pct >= 55) return 'Good, Can do better'
  if (pct >= 45) return 'Satisfactory, Can do much better'
  return 'Average Performance, Do work hard'
}

export function isGradeOnlySubject(subjectName: string): boolean {
  return /\b(drawing|project)\b/i.test((subjectName || '').trim())
}

export function splitCourseSubjects(subjectsList: string[]): {
  scoredSubjects: string[]
  gradeOnlySubjects: string[]
} {
  const scoredSubjects: string[] = []
  const gradeOnlySubjects: string[] = []
  for (const raw of subjectsList) {
    const s = String(raw).trim()
    if (!s) continue
    if (isGradeOnlySubject(s)) {
      gradeOnlySubjects.push(s.toUpperCase())
    } else {
      scoredSubjects.push(s)
    }
  }
  return { scoredSubjects, gradeOnlySubjects }
}

export function mergeCoScholasticRows(
  templateType: MarksheetTemplateType,
  gradeOnlySubjects: string[],
  existing: CoScholasticRow[] = []
): CoScholasticRow[] {
  const baseNames =
    templateType === 'PRE_PRIMARY'
      ? ['DRAWING', 'DANCE', 'MUSIC']
      : ['COMPUTER', 'DRAWING', 'G.K.', 'MUSIC']

  const orderedNames: string[] = []
  const seen = new Set<string>()
  for (const n of [...baseNames, ...gradeOnlySubjects]) {
    const key = n.trim().toUpperCase()
    if (!key || seen.has(key)) continue
    seen.add(key)
    orderedNames.push(key)
  }

  const existingMap: Record<string, CoScholasticRow> = {}
  for (const row of existing) {
    existingMap[row.name.trim().toUpperCase()] = row
  }

  return orderedNames.map(
    (name) =>
      existingMap[name] || {
        name,
        quarterly: 'A',
        halfYearly: 'A',
        annual: 'A',
      }
  )
}

export function defaultCoScholasticRows(templateType: MarksheetTemplateType): CoScholasticRow[] {
  return mergeCoScholasticRows(templateType, [])
}

export function createEmptyMarksheetData(
  subjectsList: string[],
  templateType: MarksheetTemplateType,
  rollNo = '',
  section = 'A',
  session = '2026-27',
  marksheetDate = ''
): MarksheetData {
  const { scoredSubjects, gradeOnlySubjects } = splitCourseSubjects(subjectsList)
  const subjects: MarksheetSubjectRow[] = scoredSubjects.map((subject) => ({
    subject,
    quarterlyWritten: '',
    quarterlyOral: '',
    quarterlyTotal: 0,
    halfYearlyWritten: '',
    halfYearlyOral: '',
    halfYearlyTotal: 0,
    annualWritten: '',
    annualOral: '',
    annualTotal: 0,
    quarterlyMax: 100,
    quarterlyObtained: '',
    quarterlyGrade: '',
    halfYearlyMax: 100,
    halfYearlyObtained: '',
    halfYearlyGrade: '',
    annualMax: 100,
    annualTheory: '',
    annualPractical: '',
    annualObtained: '',
    annualGrade: '',
  }))

  const emptySummary = (): ExamSummaryCol => ({
    totalMax: 0,
    totalObtained: 0,
    percentage: 0,
    result: '—',
    division: '—',
    grade: '—',
    rank: '',
    remarks: '',
  })

  return recalculateMarksheetData(
    {
      session,
      rollNo,
      section,
      subjects,
      coScholastic: mergeCoScholasticRows(templateType, gradeOnlySubjects),
      summary: {
        quarterly: emptySummary(),
        halfYearly: emptySummary(),
        annual: emptySummary(),
      },
      promotedTo: '',
      reopenDate: '',
      marksheetDate,
    },
    templateType
  )
}

function toNum(v: number | '' | undefined | null): number | null {
  if (v === '' || v === undefined || v === null) return null
  const n = Number(v)
  return Number.isFinite(n) ? n : null
}

export function recalculateMarksheetData(
  input: MarksheetData,
  templateType: MarksheetTemplateType
): MarksheetData {
  const subjects = input.subjects.map((row) => {
    const next = { ...row }
    if (templateType === 'PRE_PRIMARY') {
      const qw = toNum(next.quarterlyWritten)
      const qo = toNum(next.quarterlyOral)
      next.quarterlyTotal = (qw ?? 0) + (qo ?? 0)

      const hw = toNum(next.halfYearlyWritten)
      const ho = toNum(next.halfYearlyOral)
      next.halfYearlyTotal = (hw ?? 0) + (ho ?? 0)

      const aw = toNum(next.annualWritten)
      const ao = toNum(next.annualOral)
      next.annualTotal = (aw ?? 0) + (ao ?? 0)
    } else {
      const qMax = Number(next.quarterlyMax) || 100
      const qObt = toNum(next.quarterlyObtained)
      next.quarterlyMax = qMax
      next.quarterlyGrade = qObt !== null ? computeGrade((qObt / qMax) * 100) : ''

      const hMax = Number(next.halfYearlyMax) || 100
      const hObt = toNum(next.halfYearlyObtained)
      next.halfYearlyMax = hMax
      next.halfYearlyGrade = hObt !== null ? computeGrade((hObt / hMax) * 100) : ''

      const aTh = toNum(next.annualTheory)
      const aPr = toNum(next.annualPractical)
      const aMax = aTh !== null || aPr !== null ? 100 : (Number(next.annualMax) || 100)
      const aObt = aTh !== null || aPr !== null ? (aTh ?? 0) + (aPr ?? 0) : toNum(next.annualObtained)
      next.annualMax = aMax
      next.annualObtained = aObt !== null ? aObt : ''
      next.annualGrade = aObt !== null ? computeGrade((aObt / aMax) * 100) : ''
    }
    return next
  })

  const computeExamSummary = (exam: ExamKey): ExamSummaryCol => {
    const existing = input.summary?.[exam] || ({} as ExamSummaryCol)
    let totalMax = 0
    let totalObtained = 0
    let filledCount = 0
    let anyFailed = false

    for (const s of subjects) {
      if (templateType === 'PRE_PRIMARY') {
        const w = exam === 'quarterly' ? toNum(s.quarterlyWritten) : exam === 'halfYearly' ? toNum(s.halfYearlyWritten) : toNum(s.annualWritten)
        const o = exam === 'quarterly' ? toNum(s.quarterlyOral) : exam === 'halfYearly' ? toNum(s.halfYearlyOral) : toNum(s.annualOral)
        if (w !== null || o !== null) {
          filledCount++
          const tot = (w ?? 0) + (o ?? 0)
          totalMax += 200
          totalObtained += tot
          if ((tot / 200) * 100 < 33) anyFailed = true
        }
      } else {
        const maxVal = exam === 'quarterly' ? (s.quarterlyMax || 100) : exam === 'halfYearly' ? (s.halfYearlyMax || 100) : (s.annualMax || 100)
        const obtVal = exam === 'quarterly' ? toNum(s.quarterlyObtained) : exam === 'halfYearly' ? toNum(s.halfYearlyObtained) : toNum(s.annualObtained)
        if (obtVal !== null) {
          filledCount++
          totalMax += maxVal
          totalObtained += obtVal
          if ((obtVal / maxVal) * 100 < 33) anyFailed = true
        }
      }
    }

    if (filledCount === 0 || totalMax === 0) {
      return {
        totalMax: 0,
        totalObtained: 0,
        percentage: 0,
        result: '—',
        division: '—',
        grade: '—',
        rank: existing.rank || '',
        remarks: existing.remarks || '',
      }
    }

    const pct = Number(((totalObtained / totalMax) * 100).toFixed(1))
    const isPass = !anyFailed && pct >= 33
    const grade = computeGrade(pct)
    const division = computeDivision(pct, isPass)
    const result = isPass ? 'Pass' : 'Fail'
    const autoRemarks = computeRemarks(pct, isPass)

    return {
      totalMax,
      totalObtained,
      percentage: pct,
      result,
      division,
      grade,
      rank: existing.rank || '',
      remarks: existing.remarks && existing.remarks.trim() ? existing.remarks : autoRemarks,
    }
  }

  return {
    ...input,
    subjects,
    summary: {
      quarterly: computeExamSummary('quarterly'),
      halfYearly: computeExamSummary('halfYearly'),
      annual: computeExamSummary('annual'),
    },
  }
}

function fmtDobIN(d?: string | Date | null): string {
  if (!d) return '—'
  return new Date(d).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  })
}

export function generateMarksheetPrintHTML(opts: {
  data: MarksheetData
  templateType: MarksheetTemplateType
  student: any
  course: any
  tenant: any
}): string {
  const { data, templateType, student, course, tenant } = opts
  const schoolName = tenant?.name || 'RSS Public School'
  const schoolAddress = tenant?.address || ''
  const schoolPhone = tenant?.phone || ''
  const schoolCode = tenant?.schoolCode || ''
  const schoolLogo = tenant?.logo || ''
  const directorSign = tenant?.directorSign || '/signature.png'
  const origin = typeof window !== 'undefined' ? window.location.origin : ''
  const isPrePrimary = templateType === 'PRE_PRIMARY'

  const className = course?.name || student?.course?.name || ''
  const section = data.section || student?.batch?.name || 'A'
  const rollNo = data.rollNo || student?.scholarNo || student?.studentId || '—'
  const admNo = student?.scholarNo || student?.studentId || '—'
  const dobStr = fmtDobIN(student?.dob)

  const tableHeaderHtml = isPrePrimary
    ? `
      <tr>
        <th rowspan="3" style="width:18%;font-size:15px;color:#b91c1c;">Subject</th>
        <th colspan="3" style="color:#b91c1c;font-style:italic;">Quarterly Exam</th>
        <th colspan="3" style="color:#b91c1c;font-style:italic;">Half Yearly Exam</th>
        <th colspan="3" style="color:#b91c1c;font-style:italic;">Annual Exam</th>
      </tr>
      <tr>
        <th>Written</th><th>Oral</th><th>Total</th>
        <th>Written</th><th>Oral</th><th>Total</th>
        <th>Written</th><th>Oral</th><th>Total</th>
      </tr>
      <tr>
        <th>100</th><th>100</th><th>200</th>
        <th>100</th><th>100</th><th>200</th>
        <th>100</th><th>100</th><th>200</th>
      </tr>
      <tr class="sub-band">
        <th></th>
        <th colspan="3">Marks Obtained</th>
        <th colspan="3">Marks Obtained</th>
        <th colspan="3">Marks Obtained</th>
      </tr>
    `
    : `
      <tr>
        <th rowspan="2" style="width:18%;font-size:14px;color:#b91c1c;">SUBJECTS</th>
        <th colspan="3" style="color:#b91c1c;">QUARTERLY EXAM</th>
        <th colspan="3" style="color:#b91c1c;">HALF YEARLY EXAM</th>
        <th colspan="4" style="color:#b91c1c;">ANNUAL EXAM</th>
      </tr>
      <tr>
        <th>MAX.<br/>Marks</th><th>Obtained<br/>Marks</th><th>GRADE</th>
        <th>MAX.<br/>Marks</th><th>Obtained<br/>Marks</th><th>GRADE</th>
        <th>Theory<br/>(80)</th><th>Practical/<br/>Project (20)</th><th>Total<br/>(100)</th><th>GRADE</th>
      </tr>
    `

  const subjectRowsHtml = data.subjects
    .map((s) => {
      if (isPrePrimary) {
        const qHas = s.quarterlyWritten !== '' || s.quarterlyOral !== ''
        const hHas = s.halfYearlyWritten !== '' || s.halfYearlyOral !== ''
        const aHas = s.annualWritten !== '' || s.annualOral !== ''
        return `
          <tr>
            <td class="subj-name">${s.subject}</td>
            <td>${s.quarterlyWritten ?? ''}</td>
            <td>${s.quarterlyOral ?? ''}</td>
            <td class="bold">${qHas ? s.quarterlyTotal : ''}</td>
            <td>${s.halfYearlyWritten ?? ''}</td>
            <td>${s.halfYearlyOral ?? ''}</td>
            <td class="bold">${hHas ? s.halfYearlyTotal : ''}</td>
            <td>${s.annualWritten ?? ''}</td>
            <td>${s.annualOral ?? ''}</td>
            <td class="bold">${aHas ? s.annualTotal : ''}</td>
          </tr>
        `
      }
      return `
        <tr>
          <td class="subj-name">${s.subject.toUpperCase()}</td>
          <td>${s.quarterlyMax ?? 100}</td>
          <td class="bold">${s.quarterlyObtained ?? ''}</td>
          <td>${s.quarterlyGrade || ''}</td>
          <td>${s.halfYearlyMax ?? 100}</td>
          <td class="bold">${s.halfYearlyObtained ?? ''}</td>
          <td>${s.halfYearlyGrade || ''}</td>
          <td>${s.annualTheory ?? ''}</td>
          <td>${s.annualPractical ?? ''}</td>
          <td class="bold">${s.annualObtained ?? ''}</td>
          <td>${s.annualGrade || ''}</td>
        </tr>
      `
    })
    .join('')

  const totalRowHtml = isPrePrimary
    ? `
      <tr class="total-row">
        <td class="subj-name">TOTAL</td>
        <td></td><td></td><td class="bold">${data.summary.quarterly.totalMax ? data.summary.quarterly.totalObtained : ''}</td>
        <td></td><td></td><td class="bold">${data.summary.halfYearly.totalMax ? data.summary.halfYearly.totalObtained : ''}</td>
        <td></td><td></td><td class="bold">${data.summary.annual.totalMax ? data.summary.annual.totalObtained : ''}</td>
      </tr>
    `
    : `
      <tr class="total-row">
        <td class="subj-name" style="color:#b91c1c;">GRAND TOTAL</td>
        <td class="bold" style="color:#b91c1c;">${data.summary.quarterly.totalMax || ''}</td>
        <td class="bold">${data.summary.quarterly.totalMax ? data.summary.quarterly.totalObtained : ''}</td>
        <td></td>
        <td class="bold" style="color:#b91c1c;">${data.summary.halfYearly.totalMax || ''}</td>
        <td class="bold">${data.summary.halfYearly.totalMax ? data.summary.halfYearly.totalObtained : ''}</td>
        <td></td>
        <td colspan="2" class="bold" style="color:#b91c1c;">Max: ${data.summary.annual.totalMax || ''}</td>
        <td class="bold">${data.summary.annual.totalMax ? data.summary.annual.totalObtained : ''}</td>
        <td></td>
      </tr>
    `

  const gradeSectionHtml = `
    <tr class="grade-band">
      <td></td>
      <td colspan="3">GRADE</td>
      <td colspan="3">GRADE</td>
      <td colspan="${isPrePrimary ? 3 : 4}">GRADE</td>
    </tr>
    ${(data.coScholastic || [])
      .map(
        (c) => `
      <tr>
        <td class="subj-name">${c.name}</td>
        <td></td><td></td><td class="bold">${c.quarterly || ''}</td>
        <td></td><td></td><td class="bold">${c.halfYearly || ''}</td>
        ${isPrePrimary ? '<td></td><td></td>' : '<td></td><td></td><td></td>'}<td class="bold">${c.annual || ''}</td>
      </tr>
    `
      )
      .join('')}
  `

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8"/>
${origin ? `<base href="${origin}/"/>` : ''}
<title>Mark-Sheet – ${student?.fullName || 'Student'} (${className})</title>
<style>
@import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700;800;900&display=swap');
*{box-sizing:border-box;margin:0;padding:0}
body{font-family:'Inter',sans-serif;background:#e2e8f0;color:#0f172a;padding:12px;-webkit-print-color-adjust:exact;print-color-adjust:exact;}
.no-print{background:#1e293b;color:#fff;padding:8px 16px;border-radius:8px;max-width:210mm;margin:0 auto 12px;display:flex;justify-content:space-between;align-items:center;font-size:13px;}
.no-print button{background:#10b981;color:#fff;border:none;padding:7px 18px;border-radius:6px;font-weight:700;cursor:pointer;}
.sheet{width:210mm;min-height:290mm;margin:0 auto;background:#f8fafc;border:2.5px solid #1e3a8a;padding:16px 20px;position:relative;overflow:hidden;box-shadow:0 8px 30px rgba(0,0,0,0.12);}
.watermark{position:absolute;top:52%;left:50%;transform:translate(-50%,-50%);width:240px;height:240px;opacity:0.08;pointer-events:none;z-index:0;display:flex;align-items:center;justify-content:center;}
.watermark img{width:100%;height:100%;object-fit:contain;}
.content{position:relative;z-index:1;display:flex;flex-direction:column;min-height:278mm;}
.header{display:flex;align-items:center;gap:14px;margin-bottom:4px;}
.logo-box{width:68px;height:68px;display:flex;align-items:center;justify-content:center;overflow:hidden;flex-shrink:0;}
.logo-box img{width:100%;height:100%;object-fit:contain;}
.school-info{flex:1;text-align:center;}
.school-name{font-size:24px;font-weight:900;color:#b91c1c;text-transform:uppercase;letter-spacing:0.5px;line-height:1.1;}
.school-sub{font-size:12px;color:#334155;font-weight:600;margin-top:3px;}
.session{text-align:center;font-size:15px;font-weight:800;color:#1e3a8a;text-decoration:underline;margin-top:4px;}
.title-pill{margin:6px auto 8px;background:#334155;color:#fff;padding:3px 16px;border-radius:14px;font-size:12px;font-weight:800;letter-spacing:1px;display:inline-block;}

.top-boxes{display:flex;justify-content:space-between;align-items:flex-end;margin-bottom:6px;font-size:11px;}
.mini-box{border:1px solid #334155;padding:3px 12px;font-weight:700;text-align:center;background:#fff;min-width:64px;}

.info-table{width:100%;border-collapse:collapse;margin-bottom:10px;font-size:11.5px;background:rgba(255,255,255,0.88);}
.info-table td{border:1px solid #475569;padding:4px 8px;}
.info-lbl{font-weight:700;color:#334155;}
.info-val{font-weight:800;color:#0f172a;}

.marks-table{width:100%;border-collapse:collapse;font-size:11.5px;margin-bottom:12px;background:rgba(255,255,255,0.78);}
.marks-table th,.marks-table td{border:1px solid #334155;padding:4px 5px;text-align:center;}
.marks-table thead th{background:#dbeafe;font-weight:800;color:#1e3a8a;font-size:11px;}
.marks-table tr.sub-band th{background:#e2e8f0;color:#0f172a;font-style:italic;font-size:11px;}
.marks-table td.subj-name{text-align:left;font-weight:800;color:#0f172a;padding-left:8px;}
.marks-table td.bold{font-weight:800;}
.marks-table tr.total-row{background:#f1f5f9;font-weight:800;}
.marks-table tr.grade-band td{background:#dbeafe;font-weight:800;color:#1e3a8a;font-size:12px;letter-spacing:0.5px;}

.summary-table{width:100%;border-collapse:collapse;font-size:11.5px;margin-bottom:12px;background:rgba(255,255,255,0.85);}
.summary-table th,.summary-table td{border:1px solid #334155;padding:4px 8px;text-align:center;}
.summary-table th{background:#e2e8f0;color:#b91c1c;font-weight:800;}
.summary-table td.sum-lbl{text-align:left;font-weight:800;color:#1e3a8a;width:19%;}

.congrats{text-align:center;font-size:13px;font-weight:800;color:#0f172a;margin-top:4px;}
.promo-row{display:flex;justify-content:space-between;font-size:12px;font-weight:700;margin:6px 0 18px;}
.sig-row{margin-top:auto;display:flex;justify-content:space-between;align-items:flex-end;padding-top:10px;}
.sig-col{text-align:center;min-width:170px;}
.sig-line{height:44px;display:flex;align-items:flex-end;justify-content:center;margin-bottom:2px;}
.sig-lbl{font-size:11px;font-weight:800;color:#b91c1c;text-transform:uppercase;}
.sig-sub{font-size:10px;font-weight:700;color:#1e3a8a;}

@page{size:A4 portrait;margin:5mm;}
@media print{
  body{background:#fff;padding:0;}
  .no-print{display:none !important;}
  .sheet{width:100%;min-height:286mm;box-shadow:none;margin:0;}
}
</style>
</head>
<body>
  <div class="no-print">
    <span><strong>${templateType.replace('_', '-')} Mark-Sheet</strong> • ${student?.fullName || ''} (${className})</span>
    <button onclick="window.print()">🖨️ Print / Save PDF</button>
  </div>

  <div class="sheet">
    ${schoolLogo ? `<div class="watermark"><img src="${schoolLogo}" alt="Watermark"/></div>` : ''}
    <div class="content">
      <div class="header">
        <div class="logo-box">${schoolLogo ? `<img src="${schoolLogo}" alt="Logo"/>` : '<span style="font-size:36px;">🏫</span>'}</div>
        <div class="school-info">
          <div class="school-name">${schoolName}</div>
          <div class="school-sub">${schoolAddress}${schoolPhone ? ` • 📞 ${schoolPhone}` : ''}${schoolCode ? ` • Code: ${schoolCode}` : ''}</div>
          <div class="session">Session-${data.session || '2026-27'}</div>
          <div><span class="title-pill">MARK-SHEET</span></div>
        </div>
        <div style="width:68px;"></div>
      </div>

      <div class="top-boxes">
        <div>
          <div style="font-weight:700;margin-bottom:2px;">Roll No.</div>
          <div class="mini-box">${rollNo}</div>
        </div>
        <div style="display:flex;gap:14px;">
          <div>
            <div style="font-weight:700;margin-bottom:2px;text-align:center;">Class</div>
            <div class="mini-box">${className}</div>
          </div>
          <div>
            <div style="font-weight:700;margin-bottom:2px;text-align:center;">Section</div>
            <div class="mini-box">${section}</div>
          </div>
        </div>
      </div>

      <table class="info-table">
        <tbody>
          <tr>
            <td colspan="4"><span class="info-lbl">Student's Name :</span> <span class="info-val">${student?.fullName || '—'}</span></td>
          </tr>
          <tr>
            <td colspan="2"><span class="info-lbl">Father's Name :</span> <span class="info-val">${student?.fatherName || '—'}</span></td>
            <td colspan="2"><span class="info-lbl">Mother's Name :</span> <span class="info-val">${student?.motherName || '—'}</span></td>
          </tr>
          <tr>
            <td colspan="2"><span class="info-lbl">Medium :</span> <span class="info-val">${student?.medium || 'English'}</span></td>
            <td colspan="2"><span class="info-lbl">Samagra ID :</span> <span class="info-val">${student?.samagraId || '—'}</span></td>
          </tr>
          <tr>
            <td colspan="2"><span class="info-lbl">Date of Birth :</span> <span class="info-val">${dobStr}</span></td>
            <td><span class="info-lbl">Gender :</span> <span class="info-val">${student?.gender === 'FEMALE' ? 'F' : student?.gender === 'MALE' ? 'M' : (student?.gender || '—')}</span></td>
            <td><span class="info-lbl">Adm No :</span> <span class="info-val">${admNo}</span></td>
          </tr>
        </tbody>
      </table>

      <table class="marks-table">
        <thead>${tableHeaderHtml}</thead>
        <tbody>
          ${subjectRowsHtml}
          ${totalRowHtml}
          ${gradeSectionHtml}
        </tbody>
      </table>

      <table class="summary-table">
        <thead>
          <tr>
            <th></th>
            <th>${isPrePrimary ? 'Quarterly' : 'QUARTERLY RESULT'}</th>
            <th>${isPrePrimary ? 'Half Yearly' : 'HALF YEARLY RESULT'}</th>
            <th>${isPrePrimary ? 'Annual' : 'ANNUAL RESULT'}</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td class="sum-lbl">RESULT</td>
            <td class="bold">${data.summary.quarterly.result}</td>
            <td class="bold">${data.summary.halfYearly.result}</td>
            <td class="bold">${data.summary.annual.result}</td>
          </tr>
          <tr>
            <td class="sum-lbl">PERCENTAGE</td>
            <td class="bold">${data.summary.quarterly.totalMax ? `${data.summary.quarterly.percentage}%` : '—'}</td>
            <td class="bold">${data.summary.halfYearly.totalMax ? `${data.summary.halfYearly.percentage}%` : '—'}</td>
            <td class="bold">${data.summary.annual.totalMax ? `${data.summary.annual.percentage}%` : '—'}</td>
          </tr>
          <tr>
            <td class="sum-lbl">DIVISION</td>
            <td class="bold">${data.summary.quarterly.division}</td>
            <td class="bold">${data.summary.halfYearly.division}</td>
            <td class="bold">${data.summary.annual.division}</td>
          </tr>
          <tr>
            <td class="sum-lbl">GRADE</td>
            <td class="bold">${data.summary.quarterly.grade}</td>
            <td class="bold">${data.summary.halfYearly.grade}</td>
            <td class="bold">${data.summary.annual.grade}</td>
          </tr>
          <tr>
            <td class="sum-lbl">RANK</td>
            <td class="bold">${data.summary.quarterly.rank || '—'}</td>
            <td class="bold">${data.summary.halfYearly.rank || '—'}</td>
            <td class="bold">${data.summary.annual.rank || '—'}</td>
          </tr>
          <tr>
            <td class="sum-lbl">REMARKS</td>
            <td style="font-size:10px;font-weight:700;">${data.summary.quarterly.remarks || '—'}</td>
            <td style="font-size:10px;font-weight:700;">${data.summary.halfYearly.remarks || '—'}</td>
            <td style="font-size:10px;font-weight:700;">${data.summary.annual.remarks || '—'}</td>
          </tr>
        </tbody>
      </table>

      <div class="congrats">Congratulation!</div>
      <div class="promo-row">
        <div>Promoted to class: <span style="text-decoration:underline;font-weight:800;color:#1e3a8a;">${data.promotedTo || '________'}</span></div>
        <div>Date: <span style="text-decoration:underline;font-weight:800;color:#1e3a8a;">${data.marksheetDate ? fmtDobIN(data.marksheetDate) : '________'}</span></div>
        <div>School Will Reopen on: <span style="text-decoration:underline;font-weight:800;color:#1e3a8a;">${data.reopenDate ? fmtDobIN(data.reopenDate) : '________'}</span></div>
      </div>

      <div class="sig-row">
        <div class="sig-col">
          <div class="sig-line"></div>
          <div class="sig-lbl">CLASS TEACHER</div>
        </div>
        <div class="sig-col">
          <div class="sig-line">
            ${directorSign ? `<img src="${directorSign}" alt="Signature" style="max-height:42px;max-width:150px;object-fit:contain;"/>` : ''}
          </div>
          <div class="sig-lbl">Head Master / Principal</div>
          <div class="sig-sub">${schoolName}</div>
        </div>
      </div>
    </div>
  </div>
  <script>window.onload=function(){setTimeout(function(){window.print();},400);}</script>
</body>
</html>`
}

export function openMarksheetPrintWindow(opts: {
  data: MarksheetData
  templateType: MarksheetTemplateType
  student: any
  course: any
  tenant: any
}) {
  const html = generateMarksheetPrintHTML(opts)
  const win = window.open('', '_blank', 'width=950,height=780')
  if (!win) {
    alert('Please allow popups to print or download the Marksheet PDF.')
    return
  }
  win.document.open()
  win.document.write(html)
  win.document.close()
}

export async function downloadMarksheetDOCX(opts: {
  data: MarksheetData
  templateType: MarksheetTemplateType
  student: any
  course: any
  tenant: any
}) {
  const { data, templateType, student, course, tenant } = opts
  const schoolName = tenant?.name || 'RSS Public School'
  const className = course?.name || student?.course?.name || ''
  const section = data.section || student?.batch?.name || 'A'
  const rollNo = data.rollNo || student?.scholarNo || student?.studentId || '—'
  const isPrePrimary = templateType === 'PRE_PRIMARY'

  const border = { style: BorderStyle.SINGLE, size: 6, color: '334155' }
  const borders = { top: border, bottom: border, left: border, right: border }

  const makeCell = (text: string, bold = false, fill?: string) =>
    new TableCell({
      borders,
      shading: fill ? { fill } : undefined,
      children: [new Paragraph({ children: [new TextRun({ text, bold, size: 19 })] })],
    })

  const marksHeader = isPrePrimary
    ? new TableRow({
        tableHeader: true,
        children: [
          'Subject',
          'Q-W (100)',
          'Q-O (100)',
          'Q-Tot (200)',
          'HY-W (100)',
          'HY-O (100)',
          'HY-Tot (200)',
          'Ann-W (100)',
          'Ann-O (100)',
          'Ann-Tot (200)',
        ].map((h) => makeCell(h, true, 'DBEAFE')),
      })
    : new TableRow({
        tableHeader: true,
        children: [
          'Subject',
          'Q Max',
          'Q Obt',
          'Q Grd',
          'HY Max',
          'HY Obt',
          'HY Grd',
          'Ann Th (80)',
          'Ann Pr (20)',
          'Ann Tot (100)',
          'Ann Grd',
        ].map((h) => makeCell(h, true, 'DBEAFE')),
      })

  const marksRows = data.subjects.map((s) =>
    isPrePrimary
      ? new TableRow({
          children: [
            makeCell(s.subject, true),
            makeCell(String(s.quarterlyWritten ?? '')),
            makeCell(String(s.quarterlyOral ?? '')),
            makeCell(String(s.quarterlyTotal ?? ''), true),
            makeCell(String(s.halfYearlyWritten ?? '')),
            makeCell(String(s.halfYearlyOral ?? '')),
            makeCell(String(s.halfYearlyTotal ?? ''), true),
            makeCell(String(s.annualWritten ?? '')),
            makeCell(String(s.annualOral ?? '')),
            makeCell(String(s.annualTotal ?? ''), true),
          ],
        })
      : new TableRow({
          children: [
            makeCell(s.subject, true),
            makeCell(String(s.quarterlyMax ?? 100)),
            makeCell(String(s.quarterlyObtained ?? ''), true),
            makeCell(String(s.quarterlyGrade || '')),
            makeCell(String(s.halfYearlyMax ?? 100)),
            makeCell(String(s.halfYearlyObtained ?? ''), true),
            makeCell(String(s.halfYearlyGrade || '')),
            makeCell(String(s.annualTheory ?? '')),
            makeCell(String(s.annualPractical ?? '')),
            makeCell(String(s.annualObtained ?? ''), true),
            makeCell(String(s.annualGrade || '')),
          ],
        })
  )

  const summaryRows = [
    ['RESULT', data.summary.quarterly.result, data.summary.halfYearly.result, data.summary.annual.result],
    [
      'PERCENTAGE',
      data.summary.quarterly.totalMax ? `${data.summary.quarterly.percentage}%` : '—',
      data.summary.halfYearly.totalMax ? `${data.summary.halfYearly.percentage}%` : '—',
      data.summary.annual.totalMax ? `${data.summary.annual.percentage}%` : '—',
    ],
    ['DIVISION', data.summary.quarterly.division, data.summary.halfYearly.division, data.summary.annual.division],
    ['GRADE', data.summary.quarterly.grade, data.summary.halfYearly.grade, data.summary.annual.grade],
    ['RANK', data.summary.quarterly.rank || '—', data.summary.halfYearly.rank || '—', data.summary.annual.rank || '—'],
    ['REMARKS', data.summary.quarterly.remarks || '—', data.summary.halfYearly.remarks || '—', data.summary.annual.remarks || '—'],
  ].map((r) => new TableRow({ children: r.map((v, idx) => makeCell(v, idx === 0)) }))

  const doc = new Document({
    sections: [
      {
        children: [
          new Paragraph({
            alignment: AlignmentType.CENTER,
            heading: HeadingLevel.HEADING_1,
            children: [new TextRun({ text: schoolName.toUpperCase(), bold: true, size: 32, color: 'B91C1C' })],
          }),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { after: 120 },
            children: [
              new TextRun({
                text: `MARK-SHEET (Session ${data.session || '2026-27'})`,
                bold: true,
                size: 24,
                color: '1E3A8A',
              }),
            ],
          }),
          new Paragraph({
            spacing: { after: 180 },
            children: [
              new TextRun({
                text: `Student: ${student?.fullName || '—'}  |  Roll No: ${rollNo}  |  Class: ${className} (${section})  |  Father: ${student?.fatherName || '—'}  |  DOB: ${fmtDobIN(student?.dob)}`,
                size: 20,
              }),
            ],
          }),
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            rows: [marksHeader, ...marksRows],
          }),
          new Paragraph({ text: '', spacing: { before: 160 } }),
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            rows: [
              new TableRow({
                tableHeader: true,
                children: ['Summary', 'Quarterly', 'Half Yearly', 'Annual'].map((h) => makeCell(h, true, 'E2E8F0')),
              }),
              ...summaryRows,
            ],
          }),
          new Paragraph({
            spacing: { before: 200 },
            children: [
              new TextRun({
                text: `Promoted to class: ${data.promotedTo || '________'}    |    Date: ${data.marksheetDate ? fmtDobIN(data.marksheetDate) : '________'}    |    School Will Reopen on: ${data.reopenDate ? fmtDobIN(data.reopenDate) : '________'}`,
                bold: true,
                size: 20,
              }),
            ],
          }),
        ],
      },
    ],
  })

  const blob = await Packer.toBlob(doc)
  const safe = `${student?.fullName || 'Student'}_${className}_Marksheet`.replace(/[^a-zA-Z0-9_-]+/g, '_')
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `${safe}.docx`
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}
