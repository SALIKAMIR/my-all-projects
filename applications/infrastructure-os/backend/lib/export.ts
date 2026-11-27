import ExcelJS from 'exceljs';
import PDFDocument from 'pdfkit';
import type { Response } from 'express';

const GRAPHITE = 'FF1C1E22';
const AMBER = 'FFC08A3E';

export interface SheetColumn {
  header: string;
  key: string;
  width: number;
  numFmt?: string;
}

export function addSheet(
  workbook: ExcelJS.Workbook,
  name: string,
  columns: SheetColumn[],
  rows: Record<string, unknown>[],
  title?: string,
): void {
  const sheet = workbook.addWorksheet(name.slice(0, 31), {
    views: [{ state: 'frozen', ySplit: title ? 3 : 1 }],
  });
  sheet.columns = columns;

  if (title) {
    sheet.mergeCells(1, 1, 1, columns.length);
    const cell = sheet.getCell(1, 1);
    cell.value = title;
    cell.font = { bold: true, size: 13, color: { argb: GRAPHITE } };
    sheet.getRow(1).height = 22;
    sheet.getRow(2).height = 6;
  }

  const headerRow = sheet.getRow(title ? 3 : 1);
  headerRow.values = columns.map((column) => column.header);
  headerRow.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 10 };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: GRAPHITE } };
    cell.alignment = { vertical: 'middle', horizontal: 'left' };
    cell.border = { bottom: { style: 'thin', color: { argb: AMBER } } };
  });
  headerRow.height = 20;

  rows.forEach((row, index) => {
    const added = sheet.addRow(row);
    added.eachCell((cell) => {
      cell.alignment = { vertical: 'middle' };
      cell.font = { size: 10 };
      if (index % 2 === 1) cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF4F4F5' } };
    });
  });

  sheet.autoFilter = {
    from: { row: title ? 3 : 1, column: 1 },
    to: { row: title ? 3 : 1, column: columns.length },
  };
  sheet.pageSetup = { fitToPage: true, fitToWidth: 1, fitToHeight: 0, orientation: 'landscape' };
}

export async function sendWorkbook(
  res: Response,
  filename: string,
  build: (workbook: ExcelJS.Workbook) => void,
): Promise<void> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'ESSENZIAT Construction & Infrastructure OS';
  workbook.created = new Date();
  build(workbook);
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.setHeader('Cache-Control', 'no-store');
  await workbook.xlsx.write(res);
  res.end();
}

export interface PdfColumn {
  label: string;
  width: number;
  align?: 'left' | 'right' | 'center';
}

export function streamPdf(
  res: Response,
  filename: string,
  build: (doc: PDFKit.PDFDocument) => void,
): void {
  const doc = new PDFDocument({ size: 'A4', margin: 42, info: { Title: filename, Producer: 'ESSENZIAT' } });
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `inline; filename="${filename}"`);
  res.setHeader('Cache-Control', 'no-store');
  doc.pipe(res);
  build(doc);
  doc.end();
}

export function pdfDocumentHeader(
  doc: PDFKit.PDFDocument,
  company: string,
  title: string,
  subtitle: string,
  meta: [string, string][],
): void {
  doc.rect(0, 0, doc.page.width, 8).fill('#1C1E22');
  doc.fillColor('#1C1E22').font('Helvetica-Bold').fontSize(16).text(company, 42, 32);
  doc.fillColor('#8A6A38').font('Helvetica').fontSize(8).text('ESSENZIAT CONSTRUCTION & INFRASTRUCTURE OS', 42, 52);
  doc.moveTo(42, 66).lineTo(doc.page.width - 42, 66).strokeColor('#D4D4D8').stroke();
  doc.fillColor('#1C1E22').font('Helvetica-Bold').fontSize(14).text(title, 42, 78);
  doc.font('Helvetica').fontSize(9).fillColor('#52525B').text(subtitle, 42, 96, { width: doc.page.width - 84 });
  let y = 116;
  for (const [label, value] of meta) {
    doc.font('Helvetica-Bold').fontSize(8).fillColor('#52525B').text(label.toUpperCase(), 42, y, { continued: true, width: 100 });
    doc.font('Helvetica').fillColor('#1C1E22').text(`  ${value}`, { width: doc.page.width - 84 });
    y += 13;
  }
  doc.y = y + 6;
}

export function pdfTable(
  doc: PDFKit.PDFDocument,
  columns: PdfColumn[],
  rows: string[][],
  emptyMessage = 'No records.',
): void {
  const startX = 42;
  const usable = doc.page.width - 84;
  const totalWidth = columns.reduce((sum, column) => sum + column.width, 0);
  const widths = columns.map((column) => (column.width / totalWidth) * usable);
  const rowHeight = 16;

  const drawHeader = () => {
    const top = doc.y;
    doc.rect(startX, top, usable, rowHeight).fill('#1C1E22');
    let x = startX;
    columns.forEach((column, index) => {
      doc
        .fillColor('#FFFFFF')
        .font('Helvetica-Bold')
        .fontSize(7.5)
        .text(column.label, x + 4, top + 5, { width: widths[index] - 8, align: column.align ?? 'left' });
      x += widths[index];
    });
    doc.y = top + rowHeight;
  };

  drawHeader();
  if (!rows.length) {
    doc.fillColor('#71717A').font('Helvetica').fontSize(8).text(emptyMessage, startX + 4, doc.y + 6);
    return;
  }

  rows.forEach((row, rowIndex) => {
    if (doc.y + rowHeight > doc.page.height - 60) {
      doc.addPage();
      drawHeader();
    }
    const top = doc.y;
    if (rowIndex % 2 === 1) doc.rect(startX, top, usable, rowHeight).fill('#F4F4F5');
    let x = startX;
    columns.forEach((column, index) => {
      doc
        .fillColor('#27272A')
        .font('Helvetica')
        .fontSize(7.5)
        .text(String(row[index] ?? ''), x + 4, top + 5, {
          width: widths[index] - 8,
          align: column.align ?? 'left',
          lineBreak: false,
          ellipsis: true,
        });
      x += widths[index];
    });
    doc.y = top + rowHeight;
  });
  doc.moveTo(startX, doc.y).lineTo(startX + usable, doc.y).strokeColor('#D4D4D8').stroke();
}

export function pdfFooter(doc: PDFKit.PDFDocument, note: string): void {
  const range = doc.bufferedPageRange();
  for (let index = range.start; index < range.start + range.count; index += 1) {
    doc.switchToPage(index);
    doc
      .font('Helvetica')
      .fontSize(7)
      .fillColor('#71717A')
      .text(note, 42, doc.page.height - 34, { width: doc.page.width - 120 });
    doc.text(`Page ${index + 1} of ${range.count}`, doc.page.width - 100, doc.page.height - 34, {
      width: 58,
      align: 'right',
    });
  }
}

export function money(value: unknown, currency = 'INR'): string {
  const amount = Number(value ?? 0);
  return `${currency} ${amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}
