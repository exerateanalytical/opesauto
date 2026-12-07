import React, { useMemo, useState } from 'react';
import {
  FiscalPeriodRecord,
  FixedAssetRecord,
  SyscohadaGlAccount,
  SyscohadaJournalEntry,
  SyscohadaJournalLine,
} from '../../data/syscohadaData';
import { AuditChainEntry } from '../../data/domainSeedData';
import { LocaleCode, formatXaf } from '../../i18n/translations';
import {
  AgencyLetterheadConfig,
  FeedbackBanner,
  MetricCard,
  StatusLabel,
} from '../ui/SharedPrimitives';
import { DocumentTemplatePayload } from '../documents/DocumentTemplateModal';
import {
  GeneratedDocumentRecord,
  buildJournalVoucherPdfDocument,
  exportDocumentPayloadToCsv,
  exportDocumentPayloadToXlsx,
  generateBrandedPdf,
} from '../../services/accounting/DocumentGenerator';
import { AssetLifecycleAdvancedPanel } from './AssetLifecycleAdvancedPanel';
import {
  Building2,
  Calculator,
  Calendar,
  CheckCircle2,
  Eye,
  FileDown,
  FileSpreadsheet,
  Plus,
  Printer,
  Trash2,
  TrendingDown,
} from 'lucide-react';

export type DepreciationMethod = 'LINEAR' | 'DECLINING_BALANCE';

export interface MonthlyScheduleRow {
  monthIndex: number;
  periodCode: string;
  openingNbvXaf: number;
  monthlyChargeXaf: number;
  accumulatedDepXaf: number;
  closingNbvXaf: number;
  status: 'POSTED' | 'PROJECTED';
}

export interface DepreciationRunRecord {
  id: string;
  periodCode: string;
  postingDate: string;
  journalId: string;
  journalNo: string;
  assetsDepreciated: number;
  totalChargeXaf: number;
  executedBy: string;
}

export interface FixedAssetRegisterProps {
  assets: FixedAssetRecord[];
  accounts: SyscohadaGlAccount[];
  journals: SyscohadaJournalEntry[];
  periods: FiscalPeriodRecord[];
  roleCode: string;
  branchId: string;
  locale: LocaleCode;
  letterhead: AgencyLetterheadConfig;
  onUpdateAssets: React.Dispatch<React.SetStateAction<FixedAssetRecord[]>>;
  onAddJournal: (entry: SyscohadaJournalEntry) => void;
  onOpenDocument: (doc: DocumentTemplatePayload) => void;
  onRecordAudit: (entry: Omit<AuditChainEntry, 'seq' | 'digest' | 'timestampIso'>) => void;
  onDocumentGenerated?: (rec: GeneratedDocumentRecord) => void;
}

const ASSET_CATEGORY_PRESETS = [
  {
    key: 'FLEET',
    label: 'Matériel de Transport (245100)',
    accountCode: '245100',
    accumDepAccountCode: '284500',
    expenseAccountCode: '681300',
    defaultLifeMonths: 84, // 7 years (14.29% / yr)
  },
  {
    key: 'TERMINAL',
    label: 'Agencements & Installations (231300)',
    accountCode: '231300',
    accumDepAccountCode: '281300',
    expenseAccountCode: '681300',
    defaultLifeMonths: 120, // 10 years (10% / yr)
  },
  {
    key: 'SOFTWARE',
    label: 'Logiciels & Licences (213100)',
    accountCode: '213100',
    accumDepAccountCode: '281300',
    expenseAccountCode: '681200',
    defaultLifeMonths: 48, // 4 years (25% / yr)
  },
  {
    key: 'IT_OFFICE',
    label: 'Matériel Informatique & Bureau (244100)',
    accountCode: '244100',
    accumDepAccountCode: '284400',
    expenseAccountCode: '681300',
    defaultLifeMonths: 36, // 3 years (33.33% / yr)
  },
];

function quickDigest(seed: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < seed.length; i++) {
    const ch = seed.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 16777619);
    h2 = Math.imul(h2 ^ ch, 2654435761);
  }
  return (
    (h1 >>> 0).toString(16).padStart(8, '0') +
    (h2 >>> 0).toString(16).padStart(8, '0') +
    ((h1 ^ h2) >>> 0).toString(16).padStart(8, '0')
  );
}

function addMonthsToDate(isoDate: string, monthsToAdd: number): string {
  const [yStr, mStr] = isoDate.split('-');
  let y = Number(yStr) || 2026;
  let m = (Number(mStr) || 1) + monthsToAdd;
  while (m > 12) {
    m -= 12;
    y += 1;
  }
  return `${y}-${String(m).padStart(2, '0')}`;
}

/**
 * Computes monthly SYSCOHADA depreciation charge for a single asset.
 * - LINEAR: (AcquisitionCost - ResidualValue) / usefulLifeMonths, capped at remaining depreciable amount.
 * - DECLINING_BALANCE (CGI Cameroun coeff 1.5 / 2.0 / 2.5): switches to straight-line over remaining months when linear > declining.
 */
export function computeMonthlyDepreciationCharge(
  asset: FixedAssetRecord,
  method: DepreciationMethod
): number {
  if (asset.status !== 'IN_SERVICE') return 0;
  const depreciableBase = Math.max(0, asset.acquisitionCostXaf - asset.residualValueXaf);
  const remainingDep = Math.max(0, depreciableBase - asset.accumulatedDepXaf);
  if (remainingDep <= 0 || asset.monthsDepreciated >= asset.usefulLifeMonths) return 0;

  const remainingMonths = Math.max(1, asset.usefulLifeMonths - asset.monthsDepreciated);
  const linearMonthly = Math.round(depreciableBase / Math.max(1, asset.usefulLifeMonths));

  if (method === 'LINEAR') {
    return Math.min(remainingDep, remainingMonths === 1 ? remainingDep : linearMonthly);
  }

  // Declining Balance (Dégressif fiscal OHADA/CGI)
  const years = asset.usefulLifeMonths / 12;
  const coeff = years <= 4 ? 1.5 : years <= 6 ? 2.0 : 2.5;
  const annualDecliningRate = (1 / Math.max(1, years)) * coeff;
  const nbv = Math.max(asset.residualValueXaf, asset.acquisitionCostXaf - asset.accumulatedDepXaf);
  const decliningMonthly = Math.round((nbv * annualDecliningRate) / 12);
  const switchLinear = Math.round(remainingDep / remainingMonths);
  const chosen = Math.max(decliningMonthly, switchLinear);
  return Math.min(remainingDep, remainingMonths === 1 ? remainingDep : chosen);
}

/**
 * Generates the complete month-by-month SYSCOHADA amortization schedule from acquisition to full depreciation.
 */
export function buildAssetMonthlySchedule(
  asset: FixedAssetRecord,
  method: DepreciationMethod
): MonthlyScheduleRow[] {
  const rows: MonthlyScheduleRow[] = [];
  const depreciableBase = Math.max(0, asset.acquisitionCostXaf - asset.residualValueXaf);
  const years = asset.usefulLifeMonths / 12;
  const coeff = years <= 4 ? 1.5 : years <= 6 ? 2.0 : 2.5;
  const annualDecliningRate = (1 / Math.max(1, years)) * coeff;
  const linearMonthly = Math.round(depreciableBase / Math.max(1, asset.usefulLifeMonths));

  let accum = 0;
  for (let m = 1; m <= asset.usefulLifeMonths; m++) {
    const openingNbv = Math.max(asset.residualValueXaf, asset.acquisitionCostXaf - accum);
    const remainingDep = Math.max(0, depreciableBase - accum);
    const remainingMonths = asset.usefulLifeMonths - m + 1;

    let charge = 0;
    if (remainingDep > 0) {
      if (method === 'LINEAR') {
        charge = remainingMonths === 1 ? remainingDep : Math.min(remainingDep, linearMonthly);
      } else {
        const decl = Math.round((openingNbv * annualDecliningRate) / 12);
        const linRem = Math.round(remainingDep / remainingMonths);
        charge = remainingMonths === 1 ? remainingDep : Math.min(remainingDep, Math.max(decl, linRem));
      }
    }

    accum += charge;
    const closingNbv = Math.max(asset.residualValueXaf, asset.acquisitionCostXaf - accum);

    rows.push({
      monthIndex: m,
      periodCode: addMonthsToDate(asset.acquisitionDate, m - 1),
      openingNbvXaf: openingNbv,
      monthlyChargeXaf: charge,
      accumulatedDepXaf: accum,
      closingNbvXaf: closingNbv,
      status: m <= asset.monthsDepreciated ? 'POSTED' : 'PROJECTED',
    });
  }

  return rows;
}

export const FixedAssetRegister: React.FC<FixedAssetRegisterProps> = ({
  assets,
  accounts,
  journals,
  periods,
  roleCode,
  branchId,
  locale,
  letterhead,
  onUpdateAssets,
  onAddJournal,
  onOpenDocument,
  onRecordAudit,
  onDocumentGenerated,
}) => {
  const [method, setMethod] = useState<DepreciationMethod>('LINEAR');
  const [targetPeriod, setTargetPeriod] = useState<string>('2026-12');
  const [selectedAssetId, setSelectedAssetId] = useState<string>(() => assets[0]?.id || '');
  const [scheduleGranularity, setScheduleGranularity] = useState<'MONTHLY' | 'ANNUAL'>('MONTHLY');
  const [runs, setRuns] = useState<DepreciationRunRecord[]>([]);
  const [banner, setBanner] = useState<{ tone: 'success' | 'warning' | 'danger' | 'info'; text: string } | null>(null);

  // Add New Fixed Asset Form
  const [addFormOpen, setAddFormOpen] = useState<boolean>(false);
  const [newName, setNewName] = useState<string>('Serveur Billetterie Edge & Bornes QR Douala Akwa');
  const [newCatKey, setNewCatKey] = useState<string>('IT_OFFICE');
  const [newAcqDate, setNewAcqDate] = useState<string>('2026-12-01');
  const [newCost, setNewCost] = useState<string>('8400000');
  const [newResidual, setNewResidual] = useState<string>('400000');
  const [newLifeMonths, setNewLifeMonths] = useState<string>('36');
  const [newCounterpartAcct, setNewCounterpartAcct] = useState<'401100' | '521100'>('401100');
  const [autoPostCapitalization, setAutoPostCapitalization] = useState<boolean>(true);

  const isReadOnlyRole = roleCode === 'AUDITOR';
  const canPost = ['OWNER', 'ADMINISTRATOR', 'FINANCE', 'ACCOUNTANT', 'TREASURY_OFFICER', 'BRANCH_MANAGER', 'HQ_EXEC', 'FINANCE_MANAGER', 'SYSTEM_ADMIN'].includes(roleCode);

  const selectedAsset = useMemo(
    () => assets.find((a) => a.id === selectedAssetId) || assets[0] || null,
    [assets, selectedAssetId]
  );

  const portfolioSummary = useMemo(() => {
    const activeAssets = assets.filter((a) => a.status !== 'DISPOSED');
    const totalGross = activeAssets.reduce((s, a) => s + a.acquisitionCostXaf, 0);
    const totalAccumDep = activeAssets.reduce((s, a) => s + a.accumulatedDepXaf, 0);
    const totalNbv = totalGross - totalAccumDep;
    const monthlyRunCharge = activeAssets.reduce(
      (s, a) => s + computeMonthlyDepreciationCharge(a, method),
      0
    );
    const avgWearPct = totalGross > 0 ? Math.round((totalAccumDep / totalGross) * 100) : 0;
    return {
      count: activeAssets.length,
      inServiceCount: activeAssets.filter((a) => a.status === 'IN_SERVICE').length,
      totalGross,
      totalAccumDep,
      totalNbv,
      monthlyRunCharge,
      avgWearPct,
    };
  }, [assets, method]);

  const selectedSchedule = useMemo(() => {
    if (!selectedAsset) return [];
    return buildAssetMonthlySchedule(selectedAsset, method);
  }, [selectedAsset, method]);

  const annualSchedule = useMemo(() => {
    const byYear = new Map<
      string,
      { year: string; openingNbvXaf: number; annualChargeXaf: number; accumulatedDepXaf: number; closingNbvXaf: number; monthsCount: number }
    >();
    selectedSchedule.forEach((row) => {
      const yr = row.periodCode.slice(0, 4);
      const existing = byYear.get(yr);
      if (!existing) {
        byYear.set(yr, {
          year: yr,
          openingNbvXaf: row.openingNbvXaf,
          annualChargeXaf: row.monthlyChargeXaf,
          accumulatedDepXaf: row.accumulatedDepXaf,
          closingNbvXaf: row.closingNbvXaf,
          monthsCount: 1,
        });
      } else {
        existing.annualChargeXaf += row.monthlyChargeXaf;
        existing.accumulatedDepXaf = row.accumulatedDepXaf;
        existing.closingNbvXaf = row.closingNbvXaf;
        existing.monthsCount += 1;
      }
    });
    return Array.from(byYear.values());
  }, [selectedSchedule]);

  const handleCategoryChange = (key: string) => {
    setNewCatKey(key);
    const preset = ASSET_CATEGORY_PRESETS.find((c) => c.key === key);
    if (preset) {
      setNewLifeMonths(String(preset.defaultLifeMonths));
    }
  };

  const handleAddFixedAsset = (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnlyRole) {
      setBanner({ tone: 'danger', text: 'Rôle Auditeur en lecture seule.' });
      return;
    }
    const cost = Math.max(0, Math.round(Number(newCost || 0)));
    const residual = Math.max(0, Math.round(Number(newResidual || 0)));
    const life = Math.max(12, Math.round(Number(newLifeMonths || 36)));
    if (!newName.trim() || cost <= 0 || residual >= cost) {
      setBanner({
        tone: 'danger',
        text: 'Vérifiez le libellé, la valeur brute (> 0) et la valeur résiduelle (< valeur brute).',
      });
      return;
    }

    const preset = ASSET_CATEGORY_PRESETS.find((c) => c.key === newCatKey) || ASSET_CATEGORY_PRESETS[0];
    const nextCode = `IMM-${preset.key.slice(0, 3)}-${String(assets.length + 1).padStart(3, '0')}`;
    const newAsset: FixedAssetRecord = {
      id: `FA-${Date.now()}`,
      assetCode: nextCode,
      name: newName.trim(),
      category: preset.label,
      accountCode: preset.accountCode,
      accumDepAccountCode: preset.accumDepAccountCode,
      expenseAccountCode: preset.expenseAccountCode,
      branchId,
      acquisitionDate: newAcqDate,
      acquisitionCostXaf: cost,
      residualValueXaf: residual,
      usefulLifeMonths: life,
      monthsDepreciated: 0,
      accumulatedDepXaf: 0,
      status: 'IN_SERVICE',
    };

    onUpdateAssets((prev) => [newAsset, ...prev]);
    setSelectedAssetId(newAsset.id);

    if (autoPostCapitalization) {
      const periodCode = newAcqDate.slice(0, 7);
      const locked = periods.find((p) => p.periodCode === periodCode && p.status === 'HARD_CLOSED');
      if (locked) {
        setBanner({
          tone: 'warning',
          text: `Immobilisation ${nextCode} ajoutée au registre, mais l'écriture d'acquisition sur ${periodCode} a été bloquée (période HARD_CLOSED).`,
        });
      } else {
        const jNo = `AC-${periodCode}-${String(journals.length + 1).padStart(3, '0')}`;
        const prevHash = journals[0]?.hashDigest || '0000000000000000';
        const capEntry: SyscohadaJournalEntry = {
          id: `JE-CAP-${Date.now()}`,
          journalNo: jNo,
          journalCode: 'AC',
          postingDate: newAcqDate,
          periodCode,
          description: `Immobilisation ${nextCode} — ${newAsset.name}`,
          sourceModule: 'M37-ASSETS',
          sourceDocRef: nextCode,
          branchId,
          status: 'POSTED',
          makerId: `USER-${roleCode}`,
          makerName: roleCode,
          approverId: `USER-${roleCode}`,
          approverName: `${roleCode} (Capitalisation OHADA)`,
          prevHashDigest: prevHash,
          hashDigest: quickDigest(`${prevHash}|${jNo}|${cost}`),
          lines: [
            {
              id: `CAP-D-${Date.now()}`,
              accountCode: preset.accountCode,
              label: `Acquisition immobilisation ${nextCode} (${newAsset.name})`,
              branchId,
              costCenter: 'CC-CAPEX',
              debitXaf: cost,
              creditXaf: 0,
            },
            {
              id: `CAP-C-${Date.now()}`,
              accountCode: newCounterpartAcct,
              label:
                newCounterpartAcct === '401100'
                  ? `Fournisseur d'immobilisations (${nextCode})`
                  : `Règlement bancaire acquisition (${nextCode})`,
              branchId,
              costCenter: 'CC-TREASURY',
              debitXaf: 0,
              creditXaf: cost,
            },
          ],
        };
        onAddJournal(capEntry);
        setBanner({
          tone: 'success',
          text: `Immobilisation ${nextCode} enregistrée et capitalisée au Grand Livre (${jNo} · Débit ${preset.accountCode} / Crédit ${newCounterpartAcct} · ${formatXaf(cost, locale)}).`,
        });
      }
    } else {
      setBanner({
        tone: 'success',
        text: `Immobilisation ${nextCode} ajoutée au registre des immobilisations SYSCOHADA.`,
      });
    }

    onRecordAudit({
      eventKey: `AST-${Date.now().toString().slice(-5)}`,
      actor: `${roleCode.toLowerCase()}.user`,
      role: roleCode,
      command: 'accounting.assets.capitalize',
      decision: 'ALLOW',
      reason: `CAPITALIZED_${nextCode}_${cost}XAF`,
    });

    setAddFormOpen(false);
  };

  const handleRunMonthlyDepreciation = () => {
    if (isReadOnlyRole || !canPost) {
      setBanner({ tone: 'danger', text: 'Autorisation insuffisante pour comptabiliser les dotations.' });
      return;
    }

    const lockedPeriod = periods.find((p) => p.periodCode === targetPeriod && p.status === 'HARD_CLOSED');
    if (lockedPeriod) {
      setBanner({
        tone: 'danger',
        text: `Dotation bloquée : la période ${targetPeriod} est définitivement clôturée (HARD_CLOSED). Sélectionnez une période ouverte.`,
      });
      return;
    }

    if (runs.some((r) => r.periodCode === targetPeriod)) {
      setBanner({
        tone: 'warning',
        text: `La dotation aux amortissements de ${targetPeriod} a déjà été comptabilisée au Grand Livre (protection anti-doublon).`,
      });
      return;
    }

    const itemsToPost = assets
      .map((a) => ({ asset: a, charge: computeMonthlyDepreciationCharge(a, method) }))
      .filter((x) => x.charge > 0);

    if (itemsToPost.length === 0) {
      setBanner({ tone: 'info', text: 'Aucune immobilisation en service restante à amortir.' });
      return;
    }

    // Group debit lines by expense account (681300 / 681200) and credit lines by contra-asset account (284500 / 281300 / 284400)
    const debitByExpense = new Map<string, number>();
    const creditByAccum = new Map<string, number>();
    itemsToPost.forEach(({ asset, charge }) => {
      debitByExpense.set(asset.expenseAccountCode, (debitByExpense.get(asset.expenseAccountCode) || 0) + charge);
      creditByAccum.set(asset.accumDepAccountCode, (creditByAccum.get(asset.accumDepAccountCode) || 0) + charge);
    });

    const totalCharge = itemsToPost.reduce((s, x) => s + x.charge, 0);
    const lines: SyscohadaJournalLine[] = [];
    let idx = 0;

    debitByExpense.forEach((amt, acctCode) => {
      idx += 1;
      lines.push({
        id: `DEP-D-${Date.now()}-${idx}`,
        accountCode: acctCode,
        label: `Dotation mensuelle amortissements ${targetPeriod} (${method === 'LINEAR' ? 'Linéaire OHADA' : 'Dégressif CGI'})`,
        branchId,
        costCenter: 'CC-ASSET-DEP',
        debitXaf: amt,
        creditXaf: 0,
      });
    });

    creditByAccum.forEach((amt, acctCode) => {
      idx += 1;
      lines.push({
        id: `DEP-C-${Date.now()}-${idx}`,
        accountCode: acctCode,
        label: `Amortissements cumulés ${targetPeriod} (${itemsToPost.length} immobilisations)`,
        branchId,
        costCenter: 'CC-ASSET-DEP',
        debitXaf: 0,
        creditXaf: amt,
      });
    });

    const postingDate = `${targetPeriod}-28`;
    const jNo = `OD-${targetPeriod}-DEP${String(runs.length + 1).padStart(2, '0')}`;
    const prevHash = journals[0]?.hashDigest || '0000000000000000';

    const depJournal: SyscohadaJournalEntry = {
      id: `JE-DEP-${Date.now()}`,
      journalNo: jNo,
      journalCode: 'OD',
      postingDate,
      periodCode: targetPeriod,
      description: `Dotation mensuelle aux amortissements SYSCOHADA — ${targetPeriod} (${itemsToPost.length} actifs)`,
      sourceModule: 'M37-ASSETS',
      sourceDocRef: `DEP-RUN-${targetPeriod}`,
      branchId,
      status: 'POSTED',
      makerId: `USER-${roleCode}`,
      makerName: `${roleCode} (Registre Immobilisations)`,
      approverId: `USER-${roleCode}`,
      approverName: `${roleCode} (Auto-Dotation OHADA)`,
      prevHashDigest: prevHash,
      hashDigest: quickDigest(`${prevHash}|${jNo}|${totalCharge}`),
      lines,
    };

    onAddJournal(depJournal);

    const chargeByAssetId = new Map(itemsToPost.map((x) => [x.asset.id, x.charge]));
    onUpdateAssets((prev) =>
      prev.map((a) => {
        const chg = chargeByAssetId.get(a.id);
        if (!chg) return a;
        const nextAccum = a.accumulatedDepXaf + chg;
        const nextMonths = Math.min(a.usefulLifeMonths, a.monthsDepreciated + 1);
        const depBase = Math.max(0, a.acquisitionCostXaf - a.residualValueXaf);
        return {
          ...a,
          monthsDepreciated: nextMonths,
          accumulatedDepXaf: nextAccum,
          status: nextAccum >= depBase || nextMonths >= a.usefulLifeMonths ? 'FULLY_DEPRECIATED' : 'IN_SERVICE',
        };
      })
    );

    const runRec: DepreciationRunRecord = {
      id: `DRUN-${Date.now()}`,
      periodCode: targetPeriod,
      postingDate,
      journalId: depJournal.id,
      journalNo: jNo,
      assetsDepreciated: itemsToPost.length,
      totalChargeXaf: totalCharge,
      executedBy: roleCode,
    };
    setRuns((prev) => [runRec, ...prev]);

    onRecordAudit({
      eventKey: `DEP-${Date.now().toString().slice(-5)}`,
      actor: `${roleCode.toLowerCase()}.user`,
      role: roleCode,
      command: 'accounting.assets.post-monthly-depreciation',
      decision: 'ALLOW',
      reason: `${targetPeriod}_${jNo}_${totalCharge}XAF_${method}`,
    });

    setBanner({
      tone: 'success',
      text: `Dotation mensuelle ${targetPeriod} comptabilisée au Grand Livre (${jNo} · ${formatXaf(totalCharge, locale)} sur ${itemsToPost.length} immobilisations). Bilan & Compte de Résultat mis à jour.`,
    });
  };

  const handleDisposeAsset = (asset: FixedAssetRecord) => {
    if (isReadOnlyRole || asset.status === 'DISPOSED') return;
    const locked = periods.find((p) => p.periodCode === targetPeriod && p.status === 'HARD_CLOSED');
    if (locked) {
      setBanner({ tone: 'danger', text: `Sortie d'actif bloquée : la période ${targetPeriod} est clôturée.` });
      return;
    }

    const nbv = Math.max(0, asset.acquisitionCostXaf - asset.accumulatedDepXaf);
    const jNo = `OD-${targetPeriod}-DSP${String(journals.length + 1).padStart(2, '0')}`;
    const prevHash = journals[0]?.hashDigest || '0000000000000000';
    const lines: SyscohadaJournalLine[] = [];

    if (asset.accumulatedDepXaf > 0) {
      lines.push({
        id: `DSP-1-${Date.now()}`,
        accountCode: asset.accumDepAccountCode,
        label: `Reprise amortissements cumulés sortie ${asset.assetCode}`,
        branchId: asset.branchId,
        costCenter: 'CC-ASSET-DISP',
        debitXaf: asset.accumulatedDepXaf,
        creditXaf: 0,
      });
    }
    if (nbv > 0) {
      lines.push({
        id: `DSP-2-${Date.now()}`,
        accountCode: '681300',
        label: `Valeur nette comptable sortie d'immobilisation ${asset.assetCode}`,
        branchId: asset.branchId,
        costCenter: 'CC-ASSET-DISP',
        debitXaf: nbv,
        creditXaf: 0,
      });
    }
    lines.push({
      id: `DSP-3-${Date.now()}`,
      accountCode: asset.accountCode,
      label: `Sortie du patrimoine valeur brute ${asset.assetCode} (${asset.name})`,
      branchId: asset.branchId,
      costCenter: 'CC-ASSET-DISP',
      debitXaf: 0,
      creditXaf: asset.acquisitionCostXaf,
    });

    onAddJournal({
      id: `JE-DSP-${Date.now()}`,
      journalNo: jNo,
      journalCode: 'OD',
      postingDate: `${targetPeriod}-28`,
      periodCode: targetPeriod,
      description: `Sortie / Mise au rebut immobilisation ${asset.assetCode} (VNC ${nbv.toLocaleString('fr-FR')} XAF)`,
      sourceModule: 'M37-ASSETS',
      sourceDocRef: asset.assetCode,
      branchId: asset.branchId,
      status: 'POSTED',
      makerId: `USER-${roleCode}`,
      makerName: roleCode,
      approverId: `USER-${roleCode}`,
      approverName: `${roleCode} (Sortie Actif OHADA)`,
      prevHashDigest: prevHash,
      hashDigest: quickDigest(`${prevHash}|${jNo}|${asset.acquisitionCostXaf}`),
      lines,
    });

    onUpdateAssets((prev) =>
      prev.map((a) => (a.id === asset.id ? { ...a, status: 'DISPOSED' } : a))
    );

    onRecordAudit({
      eventKey: `DSP-${Date.now().toString().slice(-5)}`,
      actor: `${roleCode.toLowerCase()}.user`,
      role: roleCode,
      command: 'accounting.assets.dispose',
      decision: 'ALLOW',
      reason: `DISPOSED_${asset.assetCode}_VNC_${nbv}`,
    });

    setBanner({
      tone: 'warning',
      text: `Immobilisation ${asset.assetCode} sortie du bilan (${jNo} · VNC résiduelle ${formatXaf(nbv, locale)}).`,
    });
  };

  const buildRegisterDocument = (): DocumentTemplatePayload => ({
    kind: 'FIXED_ASSET_REGISTER',
    docRef: `IMM-REG-${targetPeriod}`,
    recipientTitle: 'Direction Générale, Commissaires aux Comptes & DGI Cameroun',
    recipientSubtitle: `Note 3A / 3C SYSCOHADA — Tableau des Immobilisations & Amortissements (${method === 'LINEAR' ? 'Linéaire' : 'Dégressif CGI'})`,
    subjectLine: `Registre des Immobilisations & Plan d'Amortissement au ${targetPeriod}`,
    issueDate: new Date().toISOString().slice(0, 10),
    validUntilOrPeriod: `Exercice 2026 · Période ${targetPeriod}`,
    metaFields: [
      { label: 'Valeur Brute Totale', value: formatXaf(portfolioSummary.totalGross, locale) },
      { label: 'Amortissements Cumulés', value: formatXaf(portfolioSummary.totalAccumDep, locale) },
      { label: 'Valeur Nette Comptable (VNC)', value: formatXaf(portfolioSummary.totalNbv, locale) },
      { label: 'Dotation Mensuelle Courante', value: formatXaf(portfolioSummary.monthlyRunCharge, locale) },
    ],
    structuredTables: [
      {
        title: 'TABLEAU DES IMMOBILISATIONS & AMORTISSEMENTS SYSCOHADA (XAF)',
        headers: ['Code', 'Désignation & Compte', 'Acquisition', 'Durée', 'Brut (XAF)', 'Amort. Cumulés', 'VNC (XAF)', 'Dotation / Mois', 'Statut'],
        alignments: ['left', 'left', 'center', 'center', 'right', 'right', 'right', 'right', 'center'],
        rows: [
          ...assets.map((a) => ({
            cells: [
              a.assetCode,
              `${a.name} (${a.accountCode})`,
              a.acquisitionDate,
              `${a.monthsDepreciated}/${a.usefulLifeMonths}m`,
              a.acquisitionCostXaf,
              a.accumulatedDepXaf,
              a.acquisitionCostXaf - a.accumulatedDepXaf,
              computeMonthlyDepreciationCharge(a, method),
              a.status,
            ],
          })),
          {
            cells: [
              'TOTAL',
              `${portfolioSummary.count} immobilisations actives`,
              '—',
              '—',
              portfolioSummary.totalGross,
              portfolioSummary.totalAccumDep,
              portfolioSummary.totalNbv,
              portfolioSummary.monthlyRunCharge,
              'ACTIF',
            ],
            isGrandTotal: true,
          },
        ],
      },
    ],
    lineItems: [],
    notes: 'Établi conformément à l\'Acte Uniforme OHADA (SYSCOHADA Révisé — Notes Annexes 3A et 3C sur les immobilisations corporelles et incorporelles).',
  });

  return (
    <div className="space-y-5">
      {banner && <FeedbackBanner tone={banner.tone} text={banner.text} onDismiss={() => setBanner(null)} />}

      {/* Header & Monthly Depreciation Execution Bar */}
      <div className="erp-panel p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2">
            <Building2 className="w-5 h-5 text-[#172B3E]" aria-hidden="true" />
            <h3 className="text-base font-bold text-[#172B3E]">
              Fixed Asset Register — Registre des Immobilisations &amp; Amortissements SYSCOHADA
            </h3>
          </div>
          <p className="text-xs text-[#4B5E71]">
            Suivi du patrimoine Classe 2 (213 / 231 / 244 / 245), calcul automatique des tableaux d&apos;amortissement et comptabilisation mensuelle directe au Grand Livre (681 / 28x).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Méthode d'amortissement"
            value={method}
            onChange={(e) => setMethod(e.target.value as DepreciationMethod)}
            className="erp-input min-h-[40px] text-xs font-semibold"
          >
            <option value="LINEAR">Méthode Linéaire (OHADA Normal)</option>
            <option value="DECLINING_BALANCE">Dégressif Fiscal (CGI Cameroun)</option>
          </select>

          <select
            aria-label="Période de dotation"
            value={targetPeriod}
            onChange={(e) => setTargetPeriod(e.target.value)}
            className="erp-input min-h-[40px] text-xs font-bold tabular-nums"
          >
            {periods.map((p) => (
              <option key={p.periodCode} value={p.periodCode}>
                {p.periodCode} ({p.status.replace(/_/g, ' ')})
              </option>
            ))}
            <option value="2027-01">2027-01 (OPEN)</option>
            <option value="2027-02">2027-02 (OPEN)</option>
          </select>

          {!isReadOnlyRole && (
            <>
              <button
                type="button"
                onClick={handleRunMonthlyDepreciation}
                className="erp-btn-primary min-h-[40px] px-3.5 text-xs inline-flex items-center gap-1.5"
              >
                <Calculator className="w-4 h-4" aria-hidden="true" />
                <span>Comptabiliser Dotation ({targetPeriod})</span>
              </button>
              <button
                type="button"
                onClick={() => setAddFormOpen((v) => !v)}
                className="erp-btn-secondary min-h-[40px] px-3 text-xs inline-flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4 text-[#172B3E]" aria-hidden="true" />
                <span>{addFormOpen ? 'Fermer' : 'Nouvelle Immobilisation'}</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* KPI Ribbon */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricCard
          label="Valeur Brute Immobilisations (Cl. 2)"
          value={formatXaf(portfolioSummary.totalGross, locale)}
          detail={`${portfolioSummary.inServiceCount} en service / ${portfolioSummary.count} actives`}
          tone="info"
        />
        <MetricCard
          label="Amortissements Cumulés (28x)"
          value={formatXaf(portfolioSummary.totalAccumDep, locale)}
          detail={`Taux d'amortissement moyen : ${portfolioSummary.avgWearPct}%`}
          tone="warning"
        />
        <MetricCard
          label="Valeur Nette Comptable (VNC)"
          value={formatXaf(portfolioSummary.totalNbv, locale)}
          detail="Actif Immobilisé Net au Bilan OHADA"
          tone="success"
        />
        <MetricCard
          label={`Dotation Mensuelle (${method === 'LINEAR' ? 'Linéaire' : 'Dégressif'})`}
          value={formatXaf(portfolioSummary.monthlyRunCharge, locale)}
          detail={`Écriture OD 681 / 28x pour ${targetPeriod}`}
          tone="neutral"
        />
      </div>

      {/* Add / Capitalize Fixed Asset Form */}
      {addFormOpen && (
        <form onSubmit={handleAddFixedAsset} className="erp-panel p-5 space-y-4">
          <div className="border-b border-[#E6ECF2] pb-2.5">
            <h4 className="text-sm font-bold text-[#172B3E]">
              Acquisition &amp; Capitalisation d&apos;une Immobilisation (Classe 2 SYSCOHADA)
            </h4>
            <p className="text-xs text-[#4B5E71]">
              Enregistre l&apos;actif dans le registre et peut générer automatiquement l&apos;écriture d&apos;acquisition au Grand Livre.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 text-xs">
            <div className="sm:col-span-2">
              <label htmlFor="fa-name" className="block font-semibold text-[#4B5E71] mb-1">
                Désignation de l&apos;Immobilisation
              </label>
              <input
                id="fa-name"
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                className="erp-input w-full min-h-[40px] text-xs"
              />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="fa-cat" className="block font-semibold text-[#4B5E71] mb-1">
                Catégorie &amp; Compte SYSCOHADA
              </label>
              <select
                id="fa-cat"
                value={newCatKey}
                onChange={(e) => handleCategoryChange(e.target.value)}
                className="erp-input w-full min-h-[40px] text-xs"
              >
                {ASSET_CATEGORY_PRESETS.map((c) => (
                  <option key={c.key} value={c.key}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="fa-date" className="block font-semibold text-[#4B5E71] mb-1">
                Date Mise en Service
              </label>
              <input
                id="fa-date"
                type="date"
                value={newAcqDate}
                onChange={(e) => setNewAcqDate(e.target.value)}
                className="erp-input w-full min-h-[40px] text-xs tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="fa-life" className="block font-semibold text-[#4B5E71] mb-1">
                Durée (Mois)
              </label>
              <input
                id="fa-life"
                type="number"
                min={12}
                max={360}
                value={newLifeMonths}
                onChange={(e) => setNewLifeMonths(e.target.value)}
                className="erp-input w-full min-h-[40px] text-xs tabular-nums"
              />
            </div>

            <div>
              <label htmlFor="fa-cost" className="block font-semibold text-[#4B5E71] mb-1">
                Coût Acquisition (XAF)
              </label>
              <input
                id="fa-cost"
                type="number"
                min={1}
                value={newCost}
                onChange={(e) => setNewCost(e.target.value)}
                className="erp-input w-full min-h-[40px] text-xs tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="fa-res" className="block font-semibold text-[#4B5E71] mb-1">
                Valeur Résiduelle (XAF)
              </label>
              <input
                id="fa-res"
                type="number"
                min={0}
                value={newResidual}
                onChange={(e) => setNewResidual(e.target.value)}
                className="erp-input w-full min-h-[40px] text-xs tabular-nums"
              />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="fa-cp" className="block font-semibold text-[#4B5E71] mb-1">
                Compte de Contrepartie (Acquisition)
              </label>
              <select
                id="fa-cp"
                value={newCounterpartAcct}
                onChange={(e) => setNewCounterpartAcct(e.target.value as '401100' | '521100')}
                className="erp-input w-full min-h-[40px] text-xs"
              >
                <option value="401100">401100 — Fournisseur d&apos;Immobilisations</option>
                <option value="521100">521100 — Règlement Banque Afriland / SG</option>
              </select>
            </div>
            <div className="sm:col-span-2 flex items-end justify-between gap-2">
              <label className="inline-flex items-center gap-2 text-xs text-[#172B3E] cursor-pointer mb-2">
                <input
                  type="checkbox"
                  checked={autoPostCapitalization}
                  onChange={(e) => setAutoPostCapitalization(e.target.checked)}
                />
                <span>Poster l&apos;écriture au Grand Livre</span>
              </label>
              <button type="submit" className="erp-btn-primary min-h-[40px] px-4 text-xs">
                Capitaliser
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Export Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-xs font-bold text-[#172B3E]">
          Inventaire des Immobilisations ({assets.length} fiches) — Cliquez sur un actif pour inspecter son tableau d&apos;amortissement mensuel
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              const doc = buildRegisterDocument();
              const rec = exportDocumentPayloadToXlsx(doc, letterhead, `fixed-assets-${targetPeriod}`);
              onDocumentGenerated?.(rec);
              setBanner({ tone: 'success', text: `Registre des immobilisations exporté en Excel (.xlsx).` });
            }}
            className="erp-btn-secondary min-h-[40px] px-3 text-xs inline-flex items-center gap-1"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-[#0F766E]" aria-hidden="true" />
            <span>Excel (.xlsx)</span>
          </button>
          <button
            type="button"
            onClick={() => {
              const doc = buildRegisterDocument();
              const rec = exportDocumentPayloadToCsv(doc, letterhead, `fixed-assets-${targetPeriod}`);
              onDocumentGenerated?.(rec);
              setBanner({ tone: 'info', text: `Registre des immobilisations exporté en CSV.` });
            }}
            className="erp-btn-secondary min-h-[40px] px-3 text-xs inline-flex items-center gap-1"
          >
            <FileDown className="w-3.5 h-3.5" aria-hidden="true" />
            <span>CSV</span>
          </button>
          <button
            type="button"
            onClick={() => {
              void (async () => {
                const doc = buildRegisterDocument();
                const rec = await generateBrandedPdf(doc, letterhead, {
                  orientation: 'landscape',
                  watermark: 'ORIGINAL',
                  includeStampAndSignature: true,
                  includeQrCode: true,
                });
                onDocumentGenerated?.(rec);
                setBanner({ tone: 'success', text: `Tableau des Immobilisations Note 3 PDF (${rec.docRef}) généré.` });
              })();
            }}
            className="erp-btn-secondary min-h-[40px] px-3 text-xs inline-flex items-center gap-1"
          >
            <Printer className="w-3.5 h-3.5 text-[#172B3E]" aria-hidden="true" />
            <span>PDF Note 3 OHADA</span>
          </button>
        </div>
      </div>

      {/* Main Fixed Asset Register Table */}
      <div className="overflow-x-auto border border-[#D9E0E7] rounded-[8px] bg-white">
        <table className="w-full text-left text-xs">
          <thead className="bg-[#E6ECF2] text-[#4B5E71]">
            <tr>
              <th className="p-3 font-semibold">Code &amp; Immobilisation</th>
              <th className="p-3 font-semibold">Comptes OHADA</th>
              <th className="p-3 font-semibold text-center">Avancement</th>
              <th className="p-3 font-semibold text-right">Valeur Brute</th>
              <th className="p-3 font-semibold text-right">Amort. Cumulés</th>
              <th className="p-3 font-semibold text-right">VNC Nette</th>
              <th className="p-3 font-semibold text-right">Dotation / Mois</th>
              <th className="p-3 font-semibold text-center">Statut</th>
              <th className="p-3 font-semibold text-center">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E6ECF2] tabular-nums">
            {assets.map((asset) => {
              const nbv = Math.max(0, asset.acquisitionCostXaf - asset.accumulatedDepXaf);
              const monthlyCharge = computeMonthlyDepreciationCharge(asset, method);
              const progressPct = Math.min(100, Math.round((asset.monthsDepreciated / Math.max(1, asset.usefulLifeMonths)) * 100));
              const isSelected = selectedAsset?.id === asset.id;
              return (
                <tr
                  key={asset.id}
                  onClick={() => setSelectedAssetId(asset.id)}
                  className={`cursor-pointer ${isSelected ? 'bg-[#E6ECF2]/70' : 'hover:bg-[#F6F8FA]'}`}
                >
                  <td className="p-3 max-w-[260px]">
                    <div className="font-mono font-bold text-[#172B3E]">{asset.assetCode}</div>
                    <div className="font-semibold text-[#172B3E]">{asset.name}</div>
                    <div className="text-[11px] text-[#4B5E71]">
                      Acquis {asset.acquisitionDate} · {asset.branchId} · Résid. {asset.residualValueXaf.toLocaleString('fr-FR')}
                    </div>
                  </td>
                  <td className="p-3 whitespace-nowrap font-mono text-[11px] text-[#4B5E71]">
                    <div>Actif : <strong className="text-[#172B3E]">{asset.accountCode}</strong></div>
                    <div>Cumul : <strong className="text-[#172B3E]">{asset.accumDepAccountCode}</strong></div>
                    <div>Charge : <strong className="text-[#7A4600]">{asset.expenseAccountCode}</strong></div>
                  </td>
                  <td className="p-3 text-center whitespace-nowrap">
                    <div className="font-semibold text-[#172B3E]">
                      {asset.monthsDepreciated} / {asset.usefulLifeMonths} mois
                    </div>
                    <div className="w-24 h-1.5 bg-[#E6ECF2] rounded-sm overflow-hidden mx-auto mt-1 border border-[#D9E0E7]">
                      <div className="h-full bg-[#172B3E]" style={{ width: `${progressPct}%` }} />
                    </div>
                    <div className="text-[10px] text-[#4B5E71] mt-0.5">
                      {(1200 / Math.max(1, asset.usefulLifeMonths)).toFixed(1)}% / an
                    </div>
                  </td>
                  <td className="p-3 text-right font-semibold text-[#172B3E] whitespace-nowrap">
                    {asset.acquisitionCostXaf.toLocaleString('fr-FR')}
                  </td>
                  <td className="p-3 text-right font-semibold text-[#7A4600] whitespace-nowrap">
                    {asset.accumulatedDepXaf.toLocaleString('fr-FR')}
                  </td>
                  <td className="p-3 text-right font-bold text-[#0F766E] whitespace-nowrap">
                    {nbv.toLocaleString('fr-FR')}
                  </td>
                  <td className="p-3 text-right font-bold text-[#172B3E] whitespace-nowrap">
                    {monthlyCharge > 0 ? monthlyCharge.toLocaleString('fr-FR') : '—'}
                  </td>
                  <td className="p-3 text-center whitespace-nowrap">
                    <StatusLabel
                      tone={
                        asset.status === 'IN_SERVICE'
                          ? 'success'
                          : asset.status === 'FULLY_DEPRECIATED'
                            ? 'info'
                            : 'danger'
                      }
                      label={asset.status.replace(/_/g, ' ')}
                    />
                  </td>
                  <td className="p-3 whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                    <div className="flex items-center justify-center gap-1">
                      <button
                        type="button"
                        onClick={() => setSelectedAssetId(asset.id)}
                        className="erp-btn-secondary min-h-[40px] px-2 text-[11px] inline-flex items-center gap-1"
                        title="Voir tableau d'amortissement"
                      >
                        <Eye className="w-3 h-3" aria-hidden="true" />
                        <span>Plan</span>
                      </button>
                      {!isReadOnlyRole && asset.status !== 'DISPOSED' && (
                        <button
                          type="button"
                          onClick={() => handleDisposeAsset(asset)}
                          className="erp-btn-secondary min-h-[40px] px-2 text-[11px] text-[#A12222]"
                          title="Sortie / Mise au rebut (OD au Grand Livre)"
                        >
                          <Trash2 className="w-3 h-3" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Selected Asset Amortization Schedule (Monthly / Annual) */}
      {selectedAsset && (
        <div className="erp-panel p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E6ECF2] pb-3">
            <div>
              <h4 className="text-sm font-bold text-[#172B3E] flex items-center gap-2">
                <TrendingDown className="w-4 h-4 text-[#172B3E]" aria-hidden="true" />
                <span>
                  Tableau d&apos;Amortissement SYSCOHADA — {selectedAsset.assetCode} ({selectedAsset.name})
                </span>
              </h4>
              <p className="text-xs text-[#4B5E71] tabular-nums">
                Base amortissable : {formatXaf(selectedAsset.acquisitionCostXaf - selectedAsset.residualValueXaf, locale)} · Durée : {selectedAsset.usefulLifeMonths} mois ({(selectedAsset.usefulLifeMonths / 12).toFixed(1)} ans) · Méthode : {method === 'LINEAR' ? 'Linéaire OHADA' : 'Dégressif CGI'}
              </p>
            </div>
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => setScheduleGranularity('MONTHLY')}
                className={`min-h-[40px] px-3 text-xs font-semibold rounded-[6px] border inline-flex items-center gap-1 ${
                  scheduleGranularity === 'MONTHLY'
                    ? 'bg-[#172B3E] text-white border-[#172B3E]'
                    : 'bg-white text-[#172B3E] border-[#D9E0E7]'
                }`}
              >
                <Calendar className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Plan Mensuel ({selectedSchedule.length}m)</span>
              </button>
              <button
                type="button"
                onClick={() => setScheduleGranularity('ANNUAL')}
                className={`min-h-[40px] px-3 text-xs font-semibold rounded-[6px] border ${
                  scheduleGranularity === 'ANNUAL'
                    ? 'bg-[#172B3E] text-white border-[#172B3E]'
                    : 'bg-white text-[#172B3E] border-[#D9E0E7]'
                }`}
              >
                Synthèse Annuelle ({annualSchedule.length} exercices)
              </button>
            </div>
          </div>

          <div className="overflow-x-auto border border-[#D9E0E7] rounded-[6px] bg-white max-h-[340px]">
            {scheduleGranularity === 'MONTHLY' ? (
              <table className="w-full text-left text-xs">
                <thead className="bg-[#E6ECF2] text-[#4B5E71] sticky top-0">
                  <tr>
                    <th className="p-2.5 font-semibold">Mois #</th>
                    <th className="p-2.5 font-semibold">Période</th>
                    <th className="p-2.5 font-semibold text-right">VNC Ouverture</th>
                    <th className="p-2.5 font-semibold text-right">Dotation Mensuelle</th>
                    <th className="p-2.5 font-semibold text-right">Amort. Cumulés</th>
                    <th className="p-2.5 font-semibold text-right">VNC Clôture</th>
                    <th className="p-2.5 font-semibold text-center">Statut</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6ECF2] tabular-nums">
                  {selectedSchedule.map((row) => (
                    <tr key={row.monthIndex} className={row.status === 'POSTED' ? 'bg-[#F6F8FA]' : 'hover:bg-[#F6F8FA]'}>
                      <td className="p-2.5 font-mono text-[#4B5E71]">M{String(row.monthIndex).padStart(3, '0')}</td>
                      <td className="p-2.5 font-bold text-[#172B3E]">{row.periodCode}</td>
                      <td className="p-2.5 text-right">{row.openingNbvXaf.toLocaleString('fr-FR')}</td>
                      <td className="p-2.5 text-right font-semibold text-[#172B3E]">{row.monthlyChargeXaf.toLocaleString('fr-FR')}</td>
                      <td className="p-2.5 text-right text-[#7A4600]">{row.accumulatedDepXaf.toLocaleString('fr-FR')}</td>
                      <td className="p-2.5 text-right font-bold text-[#0F766E]">{row.closingNbvXaf.toLocaleString('fr-FR')}</td>
                      <td className="p-2.5 text-center">
                        <StatusLabel tone={row.status === 'POSTED' ? 'success' : 'neutral'} label={row.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <table className="w-full text-left text-xs">
                <thead className="bg-[#E6ECF2] text-[#4B5E71] sticky top-0">
                  <tr>
                    <th className="p-2.5 font-semibold">Exercice</th>
                    <th className="p-2.5 font-semibold text-center">Mois</th>
                    <th className="p-2.5 font-semibold text-right">VNC Début Exercice</th>
                    <th className="p-2.5 font-semibold text-right">Annuité Dotation (681)</th>
                    <th className="p-2.5 font-semibold text-right">Amort. Cumulés (28x)</th>
                    <th className="p-2.5 font-semibold text-right">VNC Fin Exercice</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6ECF2] tabular-nums">
                  {annualSchedule.map((yr) => (
                    <tr key={yr.year} className="hover:bg-[#F6F8FA]">
                      <td className="p-2.5 font-bold text-[#172B3E]">{yr.year}</td>
                      <td className="p-2.5 text-center">{yr.monthsCount}</td>
                      <td className="p-2.5 text-right">{yr.openingNbvXaf.toLocaleString('fr-FR')}</td>
                      <td className="p-2.5 text-right font-semibold text-[#172B3E]">{yr.annualChargeXaf.toLocaleString('fr-FR')}</td>
                      <td className="p-2.5 text-right text-[#7A4600]">{yr.accumulatedDepXaf.toLocaleString('fr-FR')}</td>
                      <td className="p-2.5 text-right font-bold text-[#0F766E]">{yr.closingNbvXaf.toLocaleString('fr-FR')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* Enterprise Asset Lifecycle: Components, 812/822 Disposal, 105 Revaluation, 29x Impairment, QR Audit, Transfers & M25 TCO */}
      {selectedAsset && (
        <AssetLifecycleAdvancedPanel
          asset={selectedAsset}
          roleCode={roleCode}
          branchId={branchId}
          locale={locale}
          onAddJournal={onAddJournal}
          onUpdateAsset={(updated) =>
            onUpdateAssets(assets.map((a) => (a.id === updated.id ? updated : a)))
          }
          onRecordAudit={onRecordAudit}
        />
      )}

      {/* Posted Depreciation Runs History */}
      <div className="erp-panel p-4 space-y-3">
        <div className="flex items-center justify-between border-b border-[#E6ECF2] pb-2">
          <h4 className="text-sm font-bold text-[#172B3E] flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4 text-[#0F766E]" aria-hidden="true" />
            <span>Dotations Mensuelles Comptabilisées au Grand Livre</span>
          </h4>
          <span className="text-xs text-[#4B5E71] tabular-nums">{runs.length} lot(s) posté(s)</span>
        </div>

        {runs.length === 0 ? (
          <div className="text-xs text-[#4B5E71] py-3 text-center">
            Cliquez sur &laquo; Comptabiliser Dotation ({targetPeriod}) &raquo; en haut pour poster l&apos;écriture OD 681 / 28x directement dans le Grand Livre.
          </div>
        ) : (
          <div className="overflow-x-auto border border-[#D9E0E7] rounded-[6px] bg-white">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#E6ECF2] text-[#4B5E71]">
                <tr>
                  <th className="p-2.5 font-semibold">Période</th>
                  <th className="p-2.5 font-semibold">Pièce OD Grand Livre</th>
                  <th className="p-2.5 font-semibold text-center">Immobilisations</th>
                  <th className="p-2.5 font-semibold text-right">Dotation Totale (XAF)</th>
                  <th className="p-2.5 font-semibold">Exécuté par</th>
                  <th className="p-2.5 font-semibold text-center">Pièce PDF</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6ECF2] tabular-nums">
                {runs.map((run) => {
                  const jrn = journals.find((j) => j.id === run.journalId || j.journalNo === run.journalNo);
                  return (
                    <tr key={run.id} className="hover:bg-[#F6F8FA]">
                      <td className="p-2.5 font-bold text-[#172B3E]">{run.periodCode}</td>
                      <td className="p-2.5 font-mono font-bold text-[#172B3E]">{run.journalNo}</td>
                      <td className="p-2.5 text-center">{run.assetsDepreciated} actifs</td>
                      <td className="p-2.5 text-right font-bold text-[#0F766E]">{formatXaf(run.totalChargeXaf, locale)}</td>
                      <td className="p-2.5">{run.executedBy}</td>
                      <td className="p-2.5 text-center">
                        {jrn && (
                          <button
                            type="button"
                            onClick={() => onOpenDocument(buildJournalVoucherPdfDocument(jrn, accounts))}
                            className="erp-btn-secondary min-h-[40px] px-2 text-[11px] inline-flex items-center gap-1"
                          >
                            <Printer className="w-3 h-3" aria-hidden="true" />
                            <span>PDF</span>
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
