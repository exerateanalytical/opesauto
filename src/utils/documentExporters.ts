import QRCode from 'qrcode';
import { AgencyLetterheadConfig } from '../components/ui/SharedPrimitives';
import { buildVerifyUrl } from '../components/ui/QrCodeDisplay';
import {
  ComputedSyscohadaStatements,
  JOURNAL_CODE_LABELS,
  SyscohadaGlAccount,
  SyscohadaJournalEntry,
} from '../data/syscohadaData';
import { AuditChainEntry } from '../data/domainSeedData';

export interface StructuredDocumentTable {
  title?: string;
  headers: string[];
  alignments?: ('left' | 'right' | 'center')[];
  rows: {
    cells: (string | number)[];
    isSubtotal?: boolean;
    isGrandTotal?: boolean;
  }[];
}

export interface ExportableDocumentInput {
  kind: string;
  kindLabel: string;
  docRef: string;
  recipientTitle: string;
  recipientSubtitle?: string;
  subjectLine: string;
  issueDate: string;
  validUntilOrPeriod?: string;
  metaFields?: { label: string; value: string }[];
  lineItems?: { description: string; qty: number; unitPriceXaf: number; totalXaf: number }[];
  structuredTables?: StructuredDocumentTable[];
  notes?: string;
}

function escapeXml(raw: unknown): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function escapeHtml(raw: unknown): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function sanitizeCsvCell(raw: unknown): string {
  const s = String(raw ?? '');
  const guarded = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return `"${guarded.replace(/"/g, '""')}"`;
}

export function exportStatementCsv(
  filename: string,
  headers: string[],
  rows: (string | number)[][]
): void {
  const lines = [
    headers.map(sanitizeCsvCell).join(','),
    ...rows.map((r) => r.map(sanitizeCsvCell).join(',')),
  ];
  const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  triggerDownload(blob, filename.endsWith('.csv') ? filename : `${filename}.csv`);
}

export interface ExcelWorksheetSpec {
  name: string;
  title: string;
  subtitle?: string;
  headers: string[];
  rows: (string | number)[][];
  numericCols?: number[];
}

/**
 * Exports a genuine Multi-Worksheet Microsoft Excel SpreadsheetML Workbook (.xls)
 * Opens cleanly in MS Excel, LibreOffice Calc, and Google Sheets with styled headers,
 * company letterhead rows, XAF numeric formatting, and multiple named tabs.
 */
export function exportExcelWorkbook(
  filename: string,
  letterhead: AgencyLetterheadConfig,
  sheets: ExcelWorksheetSpec[]
): void {
  const safeSheetName = (n: string, idx: number) => {
    const cleaned = n.replace(/[\\/?*[\]:]/g, '').slice(0, 28).trim();
    return cleaned || `Sheet${idx + 1}`;
  };

  const worksheetsXml = sheets
    .map((sheet, idx) => {
      const numericSet = new Set(sheet.numericCols || []);
      const colCount = Math.max(sheet.headers.length, 1);

      const colsXml = sheet.headers
        .map((_, cIdx) => {
          const width = cIdx === 0 ? 110 : cIdx === 1 ? 260 : numericSet.has(cIdx) ? 115 : 130;
          return `<Column ss:AutoFitWidth="0" ss:Width="${width}"/>`;
        })
        .join('');

      const headerRowsXml = [
        `<Row ss:Height="24"><Cell ss:MergeAcross="${colCount - 1}" ss:StyleID="sCompany"><Data ss:Type="String">${escapeXml(letterhead.agencyName)} — NIU: ${escapeXml(letterhead.niuTaxId)} · RCCM: ${escapeXml(letterhead.rccmNumber)}</Data></Cell></Row>`,
        `<Row ss:Height="20"><Cell ss:MergeAcross="${colCount - 1}" ss:StyleID="sTitle"><Data ss:Type="String">${escapeXml(sheet.title)}</Data></Cell></Row>`,
        sheet.subtitle
          ? `<Row ss:Height="17"><Cell ss:MergeAcross="${colCount - 1}" ss:StyleID="sSubtitle"><Data ss:Type="String">${escapeXml(sheet.subtitle)} · ${escapeXml(letterhead.poBox)} · ${escapeXml(letterhead.city)}</Data></Cell></Row>`
          : '',
        `<Row ss:Height="8"/>`,
        `<Row ss:Height="22">${sheet.headers
          .map((h) => `<Cell ss:StyleID="sHeader"><Data ss:Type="String">${escapeXml(h)}</Data></Cell>`)
          .join('')}</Row>`,
      ].join('');

      const dataRowsXml = sheet.rows
        .map((row) => {
          const isTotalRow = row.some(
            (c) => typeof c === 'string' && /^(TOTAL|RÉSULTAT NET|TRÉSORERIE NETTE|CHIFFRE D'AFFAIRES|VALEUR AJOUTÉE|EXCÉDENT BRUT)/i.test(c.trim())
          );
          const cellsXml = row
            .map((cell, cIdx) => {
              const isNum = typeof cell === 'number' && Number.isFinite(cell);
              const style = isTotalRow
                ? isNum
                  ? 'sTotalNum'
                  : 'sTotalText'
                : isNum
                  ? 'sNumber'
                  : 'sCell';
              return `<Cell ss:StyleID="${style}"><Data ss:Type="${isNum ? 'Number' : 'String'}">${escapeXml(cell)}</Data></Cell>`;
            })
            .join('');
          return `<Row ss:Height="19">${cellsXml}</Row>`;
        })
        .join('');

      return `<Worksheet ss:Name="${escapeXml(safeSheetName(sheet.name, idx))}"><Table>${colsXml}${headerRowsXml}${dataRowsXml}</Table></Worksheet>`;
    })
    .join('');

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:o="urn:schemas-microsoft-com:office:office"
 xmlns:x="urn:schemas-microsoft-com:office:excel"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
 <Styles>
  <Style ss:ID="Default" ss:Name="Normal"><Alignment ss:Vertical="Center"/><Font ss:FontName="Calibri" ss:Size="10" ss:Color="#0F172A"/></Style>
  <Style ss:ID="sCompany"><Font ss:FontName="Calibri" ss:Size="13" ss:Bold="1" ss:Color="#172B3E"/><Interior ss:Color="#F4F6F8" ss:Pattern="Solid"/></Style>
  <Style ss:ID="sTitle"><Font ss:FontName="Calibri" ss:Size="11" ss:Bold="1" ss:Color="#0F172A"/></Style>
  <Style ss:ID="sSubtitle"><Font ss:FontName="Calibri" ss:Size="9" ss:Italic="1" ss:Color="#475569"/></Style>
  <Style ss:ID="sHeader"><Alignment ss:Horizontal="Center" ss:Vertical="Center"/><Font ss:FontName="Calibri" ss:Size="10" ss:Bold="1" ss:Color="#FFFFFF"/><Interior ss:Color="#172B3E" ss:Pattern="Solid"/><Borders><Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#0F1E2C"/></Borders></Style>
  <Style ss:ID="sCell"><Borders><Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#D9E0E7"/></Borders></Style>
  <Style ss:ID="sNumber"><Alignment ss:Horizontal="Right" ss:Vertical="Center"/><NumberFormat ss:Format="#,##0"/><Borders><Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#D9E0E7"/></Borders></Style>
  <Style ss:ID="sTotalText"><Font ss:FontName="Calibri" ss:Size="10" ss:Bold="1" ss:Color="#172B3E"/><Interior ss:Color="#F4F6F8" ss:Pattern="Solid"/><Borders><Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#172B3E"/><Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="2" ss:Color="#172B3E"/></Borders></Style>
  <Style ss:ID="sTotalNum"><Alignment ss:Horizontal="Right" ss:Vertical="Center"/><Font ss:FontName="Calibri" ss:Size="10" ss:Bold="1" ss:Color="#172B3E"/><NumberFormat ss:Format="#,##0"/><Interior ss:Color="#F4F6F8" ss:Pattern="Solid"/><Borders><Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#172B3E"/><Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="2" ss:Color="#172B3E"/></Borders></Style>
 </Styles>
 ${worksheetsXml}
</Workbook>`;

  const blob = new Blob([xml], { type: 'application/vnd.ms-excel;charset=utf-8' });
  triggerDownload(blob, filename.endsWith('.xls') ? filename : `${filename}.xls`);
}

/**
 * Exports a clean, letterhead-branded Microsoft Word document (.doc) with A4 margins,
 * Logo, NIU/RCCM, QR Verification Code, Financial Statement tables, Official Stamp & Signature.
 */
export async function exportWordDocument(
  doc: ExportableDocumentInput,
  letterhead: AgencyLetterheadConfig
): Promise<void> {
  const verifyUrl = buildVerifyUrl(doc.docRef, doc.kind);
  let qrDataUrl = '';
  try {
    qrDataUrl = await QRCode.toDataURL(verifyUrl, {
      width: 140,
      margin: 1,
      color: { dark: '#0F172A', light: '#FFFFFF' },
    });
  } catch {
    qrDataUrl = '';
  }

  const logoCell = letterhead.logoUrl
    ? `<img src="${letterhead.logoUrl}" width="58" height="58" alt="Logo" style="border:1px solid #D9E0E7;padding:3px;" />`
    : `<div style="width:58px;height:58px;background:#172B3E;color:#FFFFFF;font-weight:bold;font-size:18pt;text-align:center;line-height:58px;">OA</div>`;

  const metaTable =
    doc.metaFields && doc.metaFields.length > 0
      ? `<table style="width:100%;border-collapse:collapse;margin:10pt 0;">
          ${doc.metaFields
            .map(
              (mf) =>
                `<tr><td style="border:1px solid #CBD5E1;padding:5pt 8pt;background:#F8FAFC;color:#475569;width:40%;font-size:9.5pt;">${escapeHtml(mf.label)}</td><td style="border:1px solid #CBD5E1;padding:5pt 8pt;font-weight:bold;color:#0F172A;text-align:right;font-size:9.5pt;">${escapeHtml(mf.value)}</td></tr>`
            )
            .join('')}
        </table>`
      : '';

  const structuredTablesHtml = (doc.structuredTables || [])
    .map((tbl) => {
      const alignAt = (idx: number) => tbl.alignments?.[idx] || 'left';
      return `${tbl.title ? `<h3 style="color:#172B3E;font-size:11pt;margin:14pt 0 6pt 0;border-bottom:1px solid #D9E0E7;padding-bottom:3pt;">${escapeHtml(tbl.title)}</h3>` : ''}
      <table style="width:100%;border-collapse:collapse;margin:6pt 0 12pt 0;font-size:9pt;">
        <thead>
          <tr>
            ${tbl.headers
              .map(
                (h, i) =>
                  `<th style="border:1px solid #172B3E;background:#172B3E;color:#FFFFFF;padding:5pt 6pt;text-align:${alignAt(i)};font-weight:bold;">${escapeHtml(h)}</th>`
              )
              .join('')}
          </tr>
        </thead>
        <tbody>
          ${tbl.rows
            .map((r, rIdx) => {
              const bg = r.isGrandTotal
                ? '#F4F6F8'
                : r.isSubtotal
                  ? '#F4F6F8'
                  : rIdx % 2 === 1
                    ? '#F8FAFC'
                    : '#FFFFFF';
              const weight = r.isGrandTotal || r.isSubtotal ? 'bold' : 'normal';
              const color = r.isGrandTotal ? '#172B3E' : '#0F172A';
              const topBorder = r.isGrandTotal ? '2px solid #172B3E' : '1px solid #D9E0E7';
              return `<tr style="background:${bg};font-weight:${weight};color:${color};">
                ${r.cells
                  .map((c, cIdx) => {
                    const txt = typeof c === 'number' ? c.toLocaleString('fr-FR') : c;
                    return `<td style="border:1px solid #CBD5E1;border-top:${topBorder};padding:4.5pt 6pt;text-align:${alignAt(cIdx)};">${escapeHtml(txt)}</td>`;
                  })
                  .join('')}
              </tr>`;
            })
            .join('')}
        </tbody>
      </table>`;
    })
    .join('');

  const subtotal = (doc.lineItems || []).reduce((s, li) => s + li.totalXaf, 0);
  const lineItemsHtml =
    doc.lineItems && doc.lineItems.length > 0
      ? `<table style="width:100%;border-collapse:collapse;margin:10pt 0;font-size:9.5pt;">
          <thead>
            <tr>
              <th style="border:1px solid #172B3E;background:#172B3E;color:#FFFFFF;padding:6pt;text-align:left;">Description</th>
              <th style="border:1px solid #172B3E;background:#172B3E;color:#FFFFFF;padding:6pt;text-align:right;">Qté</th>
              <th style="border:1px solid #172B3E;background:#172B3E;color:#FFFFFF;padding:6pt;text-align:right;">Prix Unitaire (XAF)</th>
              <th style="border:1px solid #172B3E;background:#172B3E;color:#FFFFFF;padding:6pt;text-align:right;">Montant Total (XAF)</th>
            </tr>
          </thead>
          <tbody>
            ${doc.lineItems
              .map(
                (li) =>
                  `<tr><td style="border:1px solid #D9E0E7;padding:5pt 6pt;">${escapeHtml(li.description)}</td><td style="border:1px solid #D9E0E7;padding:5pt 6pt;text-align:right;">${li.qty}</td><td style="border:1px solid #D9E0E7;padding:5pt 6pt;text-align:right;">${li.unitPriceXaf.toLocaleString('fr-FR')}</td><td style="border:1px solid #D9E0E7;padding:5pt 6pt;text-align:right;font-weight:bold;">${li.totalXaf.toLocaleString('fr-FR')}</td></tr>`
              )
              .join('')}
          </tbody>
          <tfoot>
            <tr style="background:#F4F6F8;font-weight:bold;">
              <td colspan="3" style="border:1px solid #172B3E;padding:6pt;text-align:right;">TOTAL GÉNÉRAL (XAF)</td>
              <td style="border:1px solid #172B3E;padding:6pt;text-align:right;color:#172B3E;">${subtotal.toLocaleString('fr-FR')} XAF</td>
            </tr>
          </tfoot>
        </table>`
      : '';

  const wordHtml = `<html xmlns:o="urn:schemas-microsoft-com:office:office"
xmlns:w="urn:schemas-microsoft-com:office:word"
xmlns="http://www.w3.org/TR/REC-html40">
<head>
<meta charset="utf-8" />
<title>${escapeHtml(doc.docRef)} - ${escapeHtml(doc.kindLabel)}</title>
<style>
  @page WordSection1 { size: 595.3pt 841.9pt; margin: 36pt 36pt 36pt 36pt; }
  div.WordSection1 { page: WordSection1; }
  body { font-family: Calibri, Arial, sans-serif; color: #0F172A; font-size: 10pt; line-height: 1.4; }
</style>
</head>
<body>
<div class="WordSection1">
  <table style="width:100%;border-collapse:collapse;border-bottom:2pt solid #172B3E;margin-bottom:12pt;">
    <tr>
      <td style="width:66pt;vertical-align:top;padding-bottom:8pt;">${logoCell}</td>
      <td style="vertical-align:top;padding:0 10pt 8pt 6pt;">
        <div style="font-size:14pt;font-weight:bold;color:#172B3E;">${escapeHtml(letterhead.agencyName)}</div>
        <div style="font-size:9pt;color:#475569;">${escapeHtml(letterhead.slogan)}</div>
        <div style="font-size:8.5pt;color:#475569;">${escapeHtml(letterhead.poBox)} · ${escapeHtml(letterhead.city)}</div>
        <div style="font-size:8.5pt;color:#475569;">Tél: ${escapeHtml(letterhead.phone)} · Email: ${escapeHtml(letterhead.email)}</div>
        <div style="font-size:8.5pt;font-weight:bold;color:#0F172A;">NIU: ${escapeHtml(letterhead.niuTaxId)} · RCCM: ${escapeHtml(letterhead.rccmNumber)}</div>
      </td>
      <td style="width:170pt;vertical-align:top;text-align:right;padding-bottom:8pt;">
        <div style="font-size:9.5pt;font-weight:bold;color:#172B3E;text-transform:uppercase;">${escapeHtml(doc.kindLabel)}</div>
        <div style="font-size:9.5pt;font-weight:bold;margin-top:3pt;">Réf: ${escapeHtml(doc.docRef)}</div>
        <div style="font-size:8pt;color:#475569;margin-top:2pt;">Émis le ${escapeHtml(doc.issueDate)}</div>
        ${qrDataUrl ? `<img src="${qrDataUrl}" width="64" height="64" alt="QR" style="margin-top:4pt;border:1px solid #CBD5E1;padding:2pt;" />` : ''}
      </td>
    </tr>
  </table>

  <table style="width:100%;border-collapse:collapse;border:1px solid #CBD5E1;margin-bottom:10pt;">
    <tr>
      <td style="width:55%;padding:8pt;border-right:1px solid #CBD5E1;vertical-align:top;">
        <div style="font-size:8pt;font-weight:bold;color:#475569;text-transform:uppercase;">Destinataire / Périmètre</div>
        <div style="font-size:11pt;font-weight:bold;color:#0F172A;margin-top:2pt;">${escapeHtml(doc.recipientTitle)}</div>
        ${doc.recipientSubtitle ? `<div style="font-size:8.5pt;color:#475569;margin-top:2pt;">${escapeHtml(doc.recipientSubtitle)}</div>` : ''}
      </td>
      <td style="width:45%;padding:8pt;text-align:right;vertical-align:top;">
        <div style="font-size:8pt;font-weight:bold;color:#475569;text-transform:uppercase;">Conformité &amp; Exercice</div>
        <div style="font-size:9pt;margin-top:2pt;">Date d'édition: <strong>${escapeHtml(doc.issueDate)}</strong></div>
        ${doc.validUntilOrPeriod ? `<div style="font-size:9pt;">Période / Validité: <strong>${escapeHtml(doc.validUntilOrPeriod)}</strong></div>` : ''}
        <div style="font-size:8.5pt;font-weight:bold;color:#176448;margin-top:3pt;">Norme: SYSCOHADA Révisé · Devise: XAF</div>
      </td>
    </tr>
  </table>

  <div style="border-top:1px solid #172B3E;border-bottom:1px solid #D9E0E7;padding:6pt 0;margin-bottom:10pt;">
    <div style="font-size:8pt;font-weight:bold;color:#475569;text-transform:uppercase;">Objet du Document</div>
    <div style="font-size:11.5pt;font-weight:bold;color:#0F172A;margin-top:2pt;">${escapeHtml(doc.subjectLine)}</div>
  </div>

  ${metaTable}
  ${structuredTablesHtml}
  ${lineItemsHtml}

  ${doc.notes ? `<div style="border-top:1px solid #CBD5E1;padding-top:8pt;margin-top:10pt;font-size:9pt;color:#475569;"><strong style="color:#0F172A;">Notes &amp; Mentions Légales :</strong> ${escapeHtml(doc.notes)}</div>` : ''}

  <table style="width:100%;border-collapse:collapse;margin-top:18pt;border-top:1px solid #CBD5E1;">
    <tr>
      <td style="width:50%;padding-top:10pt;vertical-align:top;">
        <div style="font-size:8pt;font-weight:bold;color:#475569;text-transform:uppercase;margin-bottom:4pt;">Cachet Officiel</div>
        <div style="border:1px dashed #172B3E;padding:8pt;width:165pt;text-align:center;color:#172B3E;font-size:8.5pt;font-weight:bold;">
          ${escapeHtml(letterhead.stampText)}<br/><span style="font-weight:normal;color:#475569;">${escapeHtml(letterhead.city)}</span>
        </div>
      </td>
      <td style="width:50%;padding-top:10pt;text-align:right;vertical-align:top;">
        <div style="font-size:8pt;font-weight:bold;color:#475569;text-transform:uppercase;margin-bottom:4pt;">Signature Autorisée</div>
        <div style="font-family:Georgia,serif;font-style:italic;font-size:13pt;color:#172B3E;border-bottom:1px solid #0F172A;padding-bottom:3pt;margin-left:auto;width:170pt;">${escapeHtml(letterhead.signatureName)}</div>
        <div style="font-size:9pt;font-weight:bold;margin-top:3pt;">${escapeHtml(letterhead.signatureName)}</div>
        <div style="font-size:8.5pt;color:#475569;">${escapeHtml(letterhead.signatureTitle)}</div>
      </td>
    </tr>
  </table>

  <div style="margin-top:12pt;padding-top:6pt;border-top:1px solid #E2E8F0;font-size:7.5pt;color:#475569;">
    Vérification d'authenticité QR / Registre : ${escapeHtml(verifyUrl)}
  </div>
</div>
</body>
</html>`;

  const blob = new Blob(['\uFEFF' + wordHtml], { type: 'application/msword;charset=utf-8' });
  triggerDownload(blob, `${doc.docRef.toLowerCase()}.doc`);
}

/**
 * Exports the Complete SYSCOHADA Révisé Multi-Sheet Excel Financial Pack (.xls)
 * Includes: Bilan Actif, Bilan Passif, Compte de Résultat (SIG), Flux de Trésorerie (TFT),
 * Balance Générale (6 colonnes), Grand Livre, and Audit Trail.
 */
export function exportCompleteSyscohadaExcelPack(
  letterhead: AgencyLetterheadConfig,
  statements: ComputedSyscohadaStatements,
  accounts: SyscohadaGlAccount[],
  journals: SyscohadaJournalEntry[],
  auditChain: AuditChainEntry[],
  periodLabel: string
): void {
  const acctName = (code: string) => accounts.find((a) => a.code === code)?.name || code;

  const sheets: ExcelWorksheetSpec[] = [
    {
      name: 'Bilan_Actif',
      title: `BILAN SYSCOHADA — ACTIF (${periodLabel})`,
      subtitle: 'Système Normal OHADA · Montants en Francs CFA (XAF)',
      headers: ['Réf', 'Libellé des Postes d\'Actif', 'Note', 'Brut (XAF)', 'Amort./Prov. (XAF)', 'Net (XAF)'],
      numericCols: [3, 4, 5],
      rows: statements.bilanActif.map((l) => [
        l.ref,
        l.label,
        l.note,
        l.brutXaf ?? 0,
        l.amortXaf ?? 0,
        l.netXaf,
      ]),
    },
    {
      name: 'Bilan_Passif',
      title: `BILAN SYSCOHADA — PASSIF (${periodLabel})`,
      subtitle: 'Système Normal OHADA · Montants en Francs CFA (XAF)',
      headers: ['Réf', 'Libellé des Postes de Passif', 'Note', 'Net (XAF)'],
      numericCols: [3],
      rows: statements.bilanPassif.map((l) => [l.ref, l.label, l.note, l.netXaf]),
    },
    {
      name: 'Compte_Resultat_SIG',
      title: `COMPTE DE RÉSULTAT SYSCOHADA & SIG (${periodLabel})`,
      subtitle: 'Soldes Intermédiaires de Gestion · Montants en XAF',
      headers: ['Réf', 'Postes de Charges, Produits & SIG', 'Signe', 'Montant (XAF)'],
      numericCols: [3],
      rows: statements.compteResultat.map((l) => [l.ref, l.label, l.sign, l.amountXaf]),
    },
    {
      name: 'Flux_Tresorerie_TFT',
      title: `TABLEAU DES FLUX DE TRÉSORERIE — TFT OHADA (${periodLabel})`,
      subtitle: 'Flux Opérationnels, Investissement & Financement (XAF)',
      headers: ['Réf', 'Flux de Trésorerie', 'Montant (XAF)'],
      numericCols: [2],
      rows: statements.cashFlow.map((l) => [l.ref, l.label, l.amountXaf]),
    },
    {
      name: 'Balance_Generale',
      title: `BALANCE GÉNÉRALE DES COMPTES — 6 COLONNES (${periodLabel})`,
      subtitle: 'Plan Comptable SYSCOHADA Révisé (Classes 1 à 8)',
      headers: [
        'Compte',
        'Intitulé du Compte',
        'Classe',
        'Ouv. Débit',
        'Ouv. Crédit',
        'Mvt Débit',
        'Mvt Crédit',
        'Solde Débit',
        'Solde Crédit',
      ],
      numericCols: [3, 4, 5, 6, 7, 8],
      rows: [
        ...statements.trialBalance.map((r) => [
          r.code,
          r.name,
          `Cl. ${r.ohadaClass}`,
          r.openingDebit,
          r.openingCredit,
          r.periodDebit,
          r.periodCredit,
          r.closingDebit,
          r.closingCredit,
        ]),
        [
          'TOTAL',
          'TOTAL BALANCE GÉNÉRALE',
          '',
          statements.tbTotals.openingDebit,
          statements.tbTotals.openingCredit,
          statements.tbTotals.periodDebit,
          statements.tbTotals.periodCredit,
          statements.tbTotals.closingDebit,
          statements.tbTotals.closingCredit,
        ],
      ],
    },
    {
      name: 'Grand_Livre',
      title: `GRAND LIVRE GÉNÉRAL DES ÉCRITURES (${periodLabel})`,
      subtitle: 'Écritures validées et tracées par pièce comptable & centre analytique',
      headers: [
        'Date',
        'Pièce N°',
        'Journal',
        'Compte',
        'Intitulé Compte',
        'Libellé Écriture',
        'Agence / Centre',
        'Débit (XAF)',
        'Crédit (XAF)',
        'Lettrage',
        'Hash SHA-256',
      ],
      numericCols: [7, 8],
      rows: journals
        .filter((j) => j.status === 'POSTED')
        .flatMap((j) =>
          j.lines.map((ln) => [
            j.postingDate,
            j.journalNo,
            j.journalCode,
            ln.accountCode,
            acctName(ln.accountCode),
            ln.label,
            `${ln.branchId} / ${ln.costCenter}`,
            ln.debitXaf,
            ln.creditXaf,
            ln.lettrage || '',
            j.hashDigest.slice(0, 14),
          ])
        ),
    },
    {
      name: 'Audit_Traceability',
      title: 'PISTE D\'AUDIT COMPTABLE & CHAÎNE DE TRAÇABILITÉ',
      subtitle: 'Horodatage, Séparation des Tâches (Maker-Checker) & Empreintes Cryptographiques',
      headers: ['Seq', 'Event Key', 'Acteur', 'Rôle', 'Commande / Action', 'Décision', 'Motif', 'Empreinte Hash', 'Horodatage'],
      rows: auditChain.map((a) => [
        a.seq,
        a.eventKey,
        a.actor,
        a.role,
        a.command,
        a.decision,
        a.reason,
        a.digest,
        a.timestampIso,
      ]),
    },
  ];

  exportExcelWorkbook(`syscohada-liasse-financiere-${periodLabel.replace(/\s+/g, '-').toLowerCase()}.xls`, letterhead, sheets);
}

/**
 * Exports standard FEC (Fichier des Écritures Comptables) audit file (tab-delimited UTF-8)
 * Compliant with OHADA / DGI statutory tax audit inspection format.
 */
export function exportSyscohadaFecAuditFile(
  accounts: SyscohadaGlAccount[],
  journals: SyscohadaJournalEntry[],
  niu: string,
  periodCode: string
): void {
  const acctName = (code: string) => accounts.find((a) => a.code === code)?.name || code;
  const headers = [
    'JournalCode',
    'JournalLib',
    'EcritureNum',
    'EcritureDate',
    'CompteNum',
    'CompteLib',
    'CompAuxNum',
    'CompAuxLib',
    'PieceRef',
    'PieceDate',
    'EcritureLib',
    'Debit',
    'Credit',
    'EcritureLet',
    'DateLet',
    'ValidDate',
    'Montantdevise',
    'Idevise',
  ];

  const rows: string[] = [headers.join('\t')];
  journals
    .filter((j) => j.status === 'POSTED')
    .forEach((j) => {
      const compactDate = j.postingDate.replace(/-/g, '');
      j.lines.forEach((ln) => {
        rows.push(
          [
            j.journalCode,
            JOURNAL_CODE_LABELS[j.journalCode],
            j.journalNo,
            compactDate,
            ln.accountCode,
            acctName(ln.accountCode),
            ln.partnerRef || '',
            ln.partnerRef || '',
            j.sourceDocRef,
            compactDate,
            ln.label,
            ln.debitXaf.toFixed(2),
            ln.creditXaf.toFixed(2),
            ln.lettrage || '',
            ln.lettrage ? compactDate : '',
            compactDate,
            '',
            'XAF',
          ]
            .map((v) => String(v).replace(/[\t\r\n]/g, ' '))
            .join('\t')
        );
      });
    });

  const blob = new Blob(['\uFEFF' + rows.join('\r\n')], { type: 'text/plain;charset=utf-8' });
  triggerDownload(blob, `${niu.replace(/[^A-Z0-9]/gi, '')}FEC${periodCode.replace(/-/g, '')}.txt`);
}
