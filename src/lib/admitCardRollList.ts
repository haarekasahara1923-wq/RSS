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

function fmtDateIN(d?: string | Date | null): string {
  if (!d) return '—'
  return new Date(d).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  })
}

/**
 * Open printable A4 Class-wise Admit Card Roll List (PDF / Print)
 * containing Roll No., Scholar No., Student Name, Father's Name & Sign column for teachers.
 */
export function downloadRollListPDF(eventDetails: any, tenant: any) {
  const schoolName = tenant?.name || 'RSS Public School'
  const schoolLogo = tenant?.logo || ''
  const schoolAddress = tenant?.address || ''
  const schoolPhone = tenant?.phone || ''
  const schoolCode = tenant?.schoolCode || ''
  const directorSign = tenant?.directorSign || '/signature.png'
  const cards: any[] = eventDetails?.admitCards || []
  const className = `${eventDetails?.course?.name || ''}${eventDetails?.batch?.name ? ' - ' + eventDetails.batch.name : ''}`
  const origin = typeof window !== 'undefined' ? window.location.origin : ''

  const rowsHtml = cards.length === 0
    ? `<tr><td colspan="6" style="text-align:center;padding:18px;color:#64748b;">No students found.</td></tr>`
    : cards.map((c: any, idx: number) => `
      <tr style="background:${idx % 2 === 0 ? '#ffffff' : '#f8fafc'};">
        <td style="text-align:center;color:#475569;">${idx + 1}</td>
        <td style="font-weight:800;color:#1a237e;font-family:monospace;font-size:13px;">${c.rollNo || 'N/A'}</td>
        <td style="color:#475569;">${c.student?.scholarNo || '—'}</td>
        <td style="font-weight:700;color:#0f172a;">${c.student?.fullName || '—'}</td>
        <td style="color:#334155;">${c.student?.fatherName || '—'}</td>
        <td style="width:110px;"></td>
      </tr>
    `).join('')

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8"/>
${origin ? `<base href="${origin}/"/>` : ''}
<title>Roll List – ${className} – ${eventDetails?.examName || 'Exam'}</title>
<style>
@import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700;800;900&display=swap');
*{box-sizing:border-box;margin:0;padding:0}
body{font-family:'Inter',sans-serif;background:#f1f5f9;color:#0f172a;padding:16px;-webkit-print-color-adjust:exact;print-color-adjust:exact;}
.no-print{background:#1e293b;color:#fff;padding:8px 16px;border-radius:8px;margin:0 auto 14px;max-width:210mm;display:flex;justify-content:space-between;align-items:center;font-size:13px;}
.no-print button{background:#10b981;color:#fff;border:none;padding:6px 16px;border-radius:6px;font-weight:700;cursor:pointer;}
.page{width:210mm;margin:0 auto;background:#fff;padding:18px 22px;border-radius:8px;box-shadow:0 4px 20px rgba(0,0,0,0.1);}
.header{display:flex;align-items:center;gap:14px;border-bottom:2px solid #1a237e;padding-bottom:10px;margin-bottom:10px;}
.logo{width:54px;height:54px;border-radius:8px;border:1px solid #cbd5e1;display:flex;align-items:center;justify-content:center;overflow:hidden;flex-shrink:0;}
.logo img{width:100%;height:100%;object-fit:contain;}
.school-name{font-size:18px;font-weight:900;color:#1a237e;text-transform:uppercase;}
.school-sub{font-size:11px;color:#475569;margin-top:2px;}
.banner{background:#1a237e;color:#fff;padding:7px 12px;border-radius:6px;display:flex;justify-content:space-between;align-items:center;font-size:12px;font-weight:800;margin-bottom:10px;}
.meta{display:flex;justify-content:space-between;font-size:12px;background:#f8fafc;border:1px solid #cbd5e1;border-radius:6px;padding:8px 12px;margin-bottom:12px;}
table{width:100%;border-collapse:collapse;font-size:12px;}
th{background:#1a237e;color:#fff;padding:8px 8px;text-align:left;font-size:11px;text-transform:uppercase;letter-spacing:0.4px;border:1px solid #1a237e;}
td{padding:7px 8px;border:1px solid #cbd5e1;}
.footer{margin-top:24px;display:flex;justify-content:space-between;align-items:flex-end;font-size:11px;color:#475569;}
.sig{text-align:center;width:160px;}
.sig-line{height:40px;border-bottom:1px solid #0f172a;margin-bottom:4px;display:flex;align-items:flex-end;justify-content:center;}
@page{size:A4 portrait;margin:8mm;}
@media print{
  body{background:#fff;padding:0;}
  .no-print{display:none !important;}
  .page{width:100%;box-shadow:none;padding:0;border-radius:0;}
}
</style>
</head>
<body>
  <div class="no-print">
    <span><strong>Class-wise Admit Card Roll List</strong> (${cards.length} Students)</span>
    <button onclick="window.print()">🖨️ Print / Save PDF</button>
  </div>
  <div class="page">
    <div class="header">
      <div class="logo">${schoolLogo ? `<img src="${schoolLogo}" alt="Logo"/>` : '🏫'}</div>
      <div>
        <div class="school-name">${schoolName}</div>
        <div class="school-sub">${schoolAddress}${schoolPhone ? ` • 📞 ${schoolPhone}` : ''}${schoolCode ? ` • Code: ${schoolCode}` : ''}</div>
      </div>
    </div>
    <div class="banner">
      <span>EXAMINATION ROLL NUMBER LIST (TEACHER DISTRIBUTION COPY)</span>
      <span>Total: ${cards.length} Students</span>
    </div>
    <div class="meta">
      <div><strong>Exam:</strong> ${eventDetails?.examName || '—'}</div>
      <div><strong>Class &amp; Section:</strong> ${className || '—'}</div>
      <div><strong>Dates:</strong> ${fmtDateIN(eventDetails?.startDate)} → ${fmtDateIN(eventDetails?.endDate)}</div>
    </div>
    <table>
      <thead>
        <tr>
          <th style="width:40px;text-align:center;">#</th>
          <th style="width:95px;">Roll No.</th>
          <th style="width:95px;">Scholar No.</th>
          <th>Student Name</th>
          <th>Father's Name</th>
          <th style="width:120px;">Student Sign / Remarks</th>
        </tr>
      </thead>
      <tbody>${rowsHtml}</tbody>
    </table>
    <div class="footer">
      <div class="sig">
        <div class="sig-line"></div>
        <div>Class Teacher / Invigilator</div>
      </div>
      <div class="sig">
        <div class="sig-line">
          ${directorSign ? `<img src="${directorSign}" alt="Sign" style="max-height:36px;max-width:130px;object-fit:contain;"/>` : ''}
        </div>
        <div>Principal / Controller of Exams</div>
      </div>
    </div>
  </div>
  <script>window.onload=function(){setTimeout(function(){window.print();},400);}</script>
</body>
</html>`

  const win = window.open('', '_blank', 'width=950,height=750')
  if (!win) {
    alert('Please allow popups to download/print the Roll List PDF.')
    return
  }
  win.document.open()
  win.document.write(html)
  win.document.close()
}

/**
 * Download Class-wise Admit Card Roll List as editable Word (.docx) file
 * for distribution to teachers.
 */
export async function downloadRollListDOCX(eventDetails: any, tenant: any) {
  const schoolName = tenant?.name || 'RSS Public School'
  const cards: any[] = eventDetails?.admitCards || []
  const className = `${eventDetails?.course?.name || 'Class'}${eventDetails?.batch?.name ? ' - ' + eventDetails.batch.name : ''}`
  const examName = eventDetails?.examName || 'Examination'

  const borderStyle = {
    style: BorderStyle.SINGLE,
    size: 6,
    color: 'CBD5E1',
  }
  const cellBorders = {
    top: borderStyle,
    bottom: borderStyle,
    left: borderStyle,
    right: borderStyle,
  }

  const headerRow = new TableRow({
    tableHeader: true,
    children: ['#', 'Roll No.', 'Scholar No.', 'Student Name', "Father's Name", 'Sign / Remarks'].map(
      (label) =>
        new TableCell({
          borders: cellBorders,
          shading: { fill: '1A237E' },
          children: [
            new Paragraph({
              children: [new TextRun({ text: label, bold: true, color: 'FFFFFF', size: 20 })],
            }),
          ],
        })
    ),
  })

  const dataRows = cards.map(
    (c: any, idx: number) =>
      new TableRow({
        children: [
          String(idx + 1),
          String(c.rollNo || 'N/A'),
          String(c.student?.scholarNo || '—'),
          String(c.student?.fullName || '—'),
          String(c.student?.fatherName || '—'),
          '',
        ].map(
          (val, colIdx) =>
            new TableCell({
              borders: cellBorders,
              shading: idx % 2 === 1 ? { fill: 'F8FAFC' } : undefined,
              children: [
                new Paragraph({
                  children: [
                    new TextRun({
                      text: val,
                      bold: colIdx === 1 || colIdx === 3,
                      color: colIdx === 1 ? '1A237E' : '0F172A',
                      size: 20,
                    }),
                  ],
                }),
              ],
            })
        ),
      })
  )

  const doc = new Document({
    sections: [
      {
        children: [
          new Paragraph({
            alignment: AlignmentType.CENTER,
            heading: HeadingLevel.HEADING_1,
            children: [new TextRun({ text: schoolName.toUpperCase(), bold: true, size: 32, color: '1A237E' })],
          }),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { after: 120 },
            children: [
              new TextRun({
                text: `EXAMINATION ROLL NUMBER LIST — ${examName}`,
                bold: true,
                size: 24,
              }),
            ],
          }),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { after: 240 },
            children: [
              new TextRun({
                text: `Class: ${className}   |   Dates: ${fmtDateIN(eventDetails?.startDate)} to ${fmtDateIN(eventDetails?.endDate)}   |   Total Students: ${cards.length}`,
                size: 20,
                color: '475569',
              }),
            ],
          }),
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            rows: [headerRow, ...dataRows],
          }),
        ],
      },
    ],
  })

  const blob = await Packer.toBlob(doc)
  const safeName = `${className}_${examName}_Roll_List`.replace(/[^a-zA-Z0-9_-]+/g, '_')
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `${safeName}.docx`
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}
