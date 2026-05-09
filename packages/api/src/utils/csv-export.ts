const BOM = '\uFEFF'

interface CsvColumn {
  key: string
  header: string
}

export function toCsv(data: Record<string, unknown>[], columns: CsvColumn[]): string {
  const header = columns.map(c => escapeCsvField(c.header)).join(',')
  const rows = data.map(row =>
    columns.map(c => escapeCsvField(String(row[c.key] ?? ''))).join(',')
  )
  return BOM + header + '\n' + rows.join('\n')
}

function escapeCsvField(field: string): string {
  if (field.includes(',') || field.includes('"') || field.includes('\n')) {
    return `"${field.replace(/"/g, '""')}"`
  }
  return field
}

export function reportFilename(reportName: string, period: string, ext: string = 'csv'): string {
  const date = new Date().toISOString().split('T')[0]
  return `${date}_${reportName.replace(/\s+/g, '_')}_${period}.${ext}`
}
