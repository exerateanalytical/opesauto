import { SyscohadaJournalEntry } from '../../data/syscohadaData';

export type SupportedCurrencyCode = 'XAF' | 'EUR' | 'USD' | 'GBP' | 'NGN' | 'XOF' | 'CAD';

export interface CurrencyRateQuote {
  code: SupportedCurrencyCode;
  name: string;
  symbol: string;
  rateToXaf: number; // 1 unit of currency = X XAF
  previousRateToXaf: number;
  deltaPct: number;
  isPegged: boolean;
  source: 'BEAC_PEG' | 'LIVE_MARKET_API' | 'BEAC_REFERENCE' | 'MANUAL_OVERRIDE';
  updatedAtIso: string;
}

export interface FxRateSnapshot {
  baseCurrency: 'XAF';
  quotes: Record<SupportedCurrencyCode, CurrencyRateQuote>;
  sourceLabel: string;
  isLiveFeed: boolean;
  lastSyncedIso: string;
  errorNote?: string;
}

export interface FxTransactionPosition {
  id: string;
  ref: string;
  date: string;
  counterparty: string;
  description: string;
  side: 'RECEIVABLE' | 'PAYABLE';
  currency: SupportedCurrencyCode;
  foreignAmount: number;
  bookingRateToXaf: number;
  settlementRateToXaf?: number;
  status: 'OPEN' | 'SETTLED';
  glAccountCode: string; // e.g. 411100 or 401100
  postedFxJournalNo?: string;
}

export interface FxGainLossResult {
  foreignAmount: number;
  currency: SupportedCurrencyCode;
  side: 'RECEIVABLE' | 'PAYABLE';
  bookingRateToXaf: number;
  comparisonRateToXaf: number;
  bookedXaf: number;
  revaluedOrSettledXaf: number;
  fxDeltaXaf: number; // positive = FX GAIN (776000), negative = FX LOSS (676000)
  classification: 'GAIN' | 'LOSS' | 'NEUTRAL';
  syscohadaAccount: '776000' | '676000' | 'NONE';
  syscohadaAccountName: string;
}

export interface UnrealizedFxRevaluationSummary {
  positions: (FxTransactionPosition & { eval: FxGainLossResult })[];
  totalBookedXaf: number;
  totalRevaluedXaf: number;
  totalUnrealizedGainXaf: number;
  totalUnrealizedLossXaf: number;
  netUnrealizedFxXaf: number;
}

/**
 * Official BEAC / Franc Zone fixed parity: 1 EUR = 655.957 XAF.
 */
export const OFFICIAL_EUR_TO_XAF_PEG = 655.957;

const BASE_REFERENCE_QUOTES: Record<
  SupportedCurrencyCode,
  { name: string; symbol: string; rateToXaf: number; isPegged: boolean }
> = {
  XAF: { name: 'Franc CFA CEMAC (Base)', symbol: 'FCFA', rateToXaf: 1, isPegged: true },
  EUR: { name: 'Euro (Parité Fixe BEAC)', symbol: '€', rateToXaf: OFFICIAL_EUR_TO_XAF_PEG, isPegged: true },
  USD: { name: 'Dollar Américain', symbol: '$', rateToXaf: 612.45, isPegged: false },
  GBP: { name: 'Livre Sterling', symbol: '£', rateToXaf: 778.9, isPegged: false },
  NGN: { name: 'Naira Nigérian (Corridor Ekok)', symbol: '₦', rateToXaf: 0.398, isPegged: false },
  XOF: { name: 'Franc CFA UEMOA', symbol: 'CFA', rateToXaf: 1, isPegged: true },
  CAD: { name: 'Dollar Canadien', symbol: 'C$', rateToXaf: 438.2, isPegged: false },
};

export const INITIAL_FX_POSITIONS: FxTransactionPosition[] = [
  {
    id: 'FX-POS-001',
    ref: 'INV-YUTONG-EU-2026-41',
    date: '2026-11-12',
    counterparty: 'Yutong Bus Parts Europe GmbH',
    description: 'Importation kits embrayage & injecteurs flotte VIP (EUR)',
    side: 'PAYABLE',
    currency: 'EUR',
    foreignAmount: 6850,
    bookingRateToXaf: 655.957,
    settlementRateToXaf: 655.957,
    status: 'SETTLED',
    glAccountCode: '401100',
  },
  {
    id: 'FX-POS-002',
    ref: 'PO-USD-2026-889',
    date: '2026-11-18',
    counterparty: 'Global Bus Telemetry Inc. (USA)',
    description: 'Renouvellement boîtiers GPS & licences télématiques flotte (USD)',
    side: 'PAYABLE',
    currency: 'USD',
    foreignAmount: 4200,
    bookingRateToXaf: 604.1,
    status: 'OPEN',
    glAccountCode: '401100',
  },
  {
    id: 'FX-POS-003',
    ref: 'DIASP-GBP-2026-1201',
    date: '2026-11-26',
    counterparty: 'Cameroon Diaspora Travel UK Ltd',
    description: 'Lot billets VIP prépayés diaspora Londres → Yaoundé/Douala (GBP)',
    side: 'RECEIVABLE',
    currency: 'GBP',
    foreignAmount: 3600,
    bookingRateToXaf: 769.5,
    status: 'OPEN',
    glAccountCode: '411100',
  },
  {
    id: 'FX-POS-004',
    ref: 'CORR-NGN-2026-1202',
    date: '2026-11-29',
    counterparty: 'Cross-River Logistics Partners (Calabar)',
    description: 'Affrètement & messagerie transfrontalière Douala ↔ Calabar (NGN)',
    side: 'RECEIVABLE',
    currency: 'NGN',
    foreignAmount: 4500000,
    bookingRateToXaf: 0.415,
    status: 'OPEN',
    glAccountCode: '411100',
  },
  {
    id: 'FX-POS-005',
    ref: 'DIASP-USD-2026-1120',
    date: '2026-11-20',
    counterparty: 'Atlantic Remit & Booking Corp (USA)',
    description: 'Règlement billets interurbains en ligne carte USD',
    side: 'RECEIVABLE',
    currency: 'USD',
    foreignAmount: 5400,
    bookingRateToXaf: 605.0,
    settlementRateToXaf: 612.45,
    status: 'SETTLED',
    glAccountCode: '411100',
  },
];

function createInitialSnapshot(): FxRateSnapshot {
  const now = new Date().toISOString();
  const quotes = {} as Record<SupportedCurrencyCode, CurrencyRateQuote>;
  (Object.keys(BASE_REFERENCE_QUOTES) as SupportedCurrencyCode[]).forEach((code) => {
    const cfg = BASE_REFERENCE_QUOTES[code];
    quotes[code] = {
      code,
      name: cfg.name,
      symbol: cfg.symbol,
      rateToXaf: cfg.rateToXaf,
      previousRateToXaf: cfg.rateToXaf,
      deltaPct: 0,
      isPegged: cfg.isPegged,
      source: cfg.isPegged ? 'BEAC_PEG' : 'BEAC_REFERENCE',
      updatedAtIso: now,
    };
  });
  return {
    baseCurrency: 'XAF',
    quotes,
    sourceLabel: 'BEAC / Franc Zone Reference Rates',
    isLiveFeed: false,
    lastSyncedIso: now,
  };
}

function hashDigest(seed: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b1;
  for (let i = 0; i < seed.length; i++) {
    const ch = seed.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 16777619);
    h2 = Math.imul(h2 ^ ch, 2246822519);
  }
  return (
    (h1 >>> 0).toString(16).padStart(8, '0') +
    (h2 >>> 0).toString(16).padStart(8, '0') +
    ((h1 ^ h2) >>> 0).toString(16).padStart(8, '0') +
    ((h1 + h2) >>> 0).toString(16).padStart(8, '0')
  );
}

type RateListener = (snapshot: FxRateSnapshot) => void;

/**
 * Multi-Currency & FX Gain/Loss Service (SYSCOHADA Accounts 676000 / 776000)
 * Fetches real-time exchange rates with BEAC peg enforcement (1 EUR = 655.957 XAF),
 * supports manual CFO rate overrides, computes realized & unrealized FX gain/loss,
 * and builds balanced SYSCOHADA FX adjustment journal entries.
 */
export class AccountingCurrencyService {
  private snapshot: FxRateSnapshot = createInitialSnapshot();
  private listeners = new Set<RateListener>();

  getSnapshot(): FxRateSnapshot {
    return this.snapshot;
  }

  getRateToXaf(currency: SupportedCurrencyCode): number {
    return this.snapshot.quotes[currency]?.rateToXaf ?? 1;
  }

  subscribe(listener: RateListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(): void {
    this.listeners.forEach((fn) => fn(this.snapshot));
  }

  /**
   * Fetches real-time FX quotes relative to EUR from a public zero-key market feed
   * and anchors every XAF conversion to the official BEAC fixed peg (1 EUR = 655.957 XAF).
   * Falls back cleanly to updated BEAC reference rates if offline or blocked.
   */
  async fetchLiveExchangeRates(): Promise<FxRateSnapshot> {
    const now = new Date().toISOString();
    const prevQuotes = this.snapshot.quotes;

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 4500);
      const response = await fetch('https://open.er-api.com/v6/latest/EUR', {
        signal: controller.signal,
      });
      clearTimeout(timeoutId);

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const data = (await response.json()) as {
        result?: string;
        rates?: Record<string, number>;
        time_last_update_utc?: string;
      };

      const rates = data?.rates;
      if (!rates || typeof rates.USD !== 'number') {
        throw new Error('Malformed FX feed payload');
      }

      const eurToXaf = OFFICIAL_EUR_TO_XAF_PEG;
      const nextQuotes = {} as Record<SupportedCurrencyCode, CurrencyRateQuote>;

      (Object.keys(BASE_REFERENCE_QUOTES) as SupportedCurrencyCode[]).forEach((code) => {
        const prev = prevQuotes[code];
        const cfg = BASE_REFERENCE_QUOTES[code];

        let rateToXaf = cfg.rateToXaf;
        let source: CurrencyRateQuote['source'] = cfg.isPegged ? 'BEAC_PEG' : 'LIVE_MARKET_API';

        if (code === 'XAF' || code === 'XOF') {
          rateToXaf = 1;
          source = 'BEAC_PEG';
        } else if (code === 'EUR') {
          rateToXaf = eurToXaf;
          source = 'BEAC_PEG';
        } else if (typeof rates[code] === 'number' && rates[code] > 0) {
          // 1 EUR = rates[code] units of `code` => 1 unit of `code` = eurToXaf / rates[code] XAF
          const raw = eurToXaf / rates[code];
          rateToXaf = code === 'NGN' ? Number(raw.toFixed(4)) : Number(raw.toFixed(2));
        }

        const deltaPct =
          prev.rateToXaf > 0
            ? Number((((rateToXaf - prev.rateToXaf) / prev.rateToXaf) * 100).toFixed(3))
            : 0;

        nextQuotes[code] = {
          code,
          name: cfg.name,
          symbol: cfg.symbol,
          rateToXaf,
          previousRateToXaf: prev.rateToXaf,
          deltaPct,
          isPegged: cfg.isPegged,
          source,
          updatedAtIso: now,
        };
      });

      this.snapshot = {
        baseCurrency: 'XAF',
        quotes: nextQuotes,
        sourceLabel: 'Live Market Feed (Open ER-API · Anchored EUR/XAF 655.957)',
        isLiveFeed: true,
        lastSyncedIso: now,
      };
      this.emit();
      return this.snapshot;
    } catch {
      // Offline / sandbox fallback: retain BEAC parity and apply transparent micro-refresh metadata
      const nextQuotes = { ...prevQuotes };
      (Object.keys(BASE_REFERENCE_QUOTES) as SupportedCurrencyCode[]).forEach((code) => {
        const prev = prevQuotes[code];
        nextQuotes[code] = {
          ...prev,
          source: prev.isPegged ? 'BEAC_PEG' : 'BEAC_REFERENCE',
          updatedAtIso: now,
        };
      });
      this.snapshot = {
        baseCurrency: 'XAF',
        quotes: nextQuotes,
        sourceLabel: 'BEAC Reference Rates (Mode Hors-Ligne / Fallback)',
        isLiveFeed: false,
        lastSyncedIso: now,
        errorNote: 'Flux marché externe indisponible : taux de référence BEAC conservés.',
      };
      this.emit();
      return this.snapshot;
    }
  }

  /**
   * Manually sets a treasury or closing rate for a floating currency (for revaluation or stress testing).
   */
  setManualRate(currency: SupportedCurrencyCode, newRateToXaf: number): FxRateSnapshot {
    if (currency === 'XAF' || !Number.isFinite(newRateToXaf) || newRateToXaf <= 0) {
      return this.snapshot;
    }
    const prev = this.snapshot.quotes[currency];
    const rounded = currency === 'NGN' ? Number(newRateToXaf.toFixed(4)) : Number(newRateToXaf.toFixed(3));
    const deltaPct =
      prev.rateToXaf > 0
        ? Number((((rounded - prev.rateToXaf) / prev.rateToXaf) * 100).toFixed(3))
        : 0;
    const now = new Date().toISOString();

    this.snapshot = {
      ...this.snapshot,
      quotes: {
        ...this.snapshot.quotes,
        [currency]: {
          ...prev,
          previousRateToXaf: prev.rateToXaf,
          rateToXaf: rounded,
          deltaPct,
          source: 'MANUAL_OVERRIDE',
          updatedAtIso: now,
        },
      },
      lastSyncedIso: now,
    };
    this.emit();
    return this.snapshot;
  }

  convertToBaseXaf(
    amount: number,
    currency: SupportedCurrencyCode,
    customRateToXaf?: number
  ): number {
    const rate = customRateToXaf ?? this.getRateToXaf(currency);
    return Math.round(amount * rate);
  }

  convertBetween(
    amount: number,
    fromCurrency: SupportedCurrencyCode,
    toCurrency: SupportedCurrencyCode
  ): number {
    if (fromCurrency === toCurrency) return amount;
    const xafValue = amount * this.getRateToXaf(fromCurrency);
    const targetRate = this.getRateToXaf(toCurrency);
    if (targetRate <= 0) return 0;
    const res = xafValue / targetRate;
    return toCurrency === 'XAF' || toCurrency === 'XOF'
      ? Math.round(res)
      : Number(res.toFixed(2));
  }

  /**
   * Computes SYSCOHADA FX Gain (776000) or FX Loss (676000) between booking rate
   * and settlement / closing rate.
   *
   * - RECEIVABLE (Client in FX): higher settlement rate => more XAF received => FX GAIN (776000).
   * - PAYABLE (Supplier in FX): lower settlement rate => less XAF paid => FX GAIN (776000).
   */
  calculateFxGainLoss(params: {
    foreignAmount: number;
    currency: SupportedCurrencyCode;
    side: 'RECEIVABLE' | 'PAYABLE';
    bookingRateToXaf: number;
    comparisonRateToXaf?: number;
  }): FxGainLossResult {
    const compRate = params.comparisonRateToXaf ?? this.getRateToXaf(params.currency);
    const bookedXaf = Math.round(params.foreignAmount * params.bookingRateToXaf);
    const revaluedOrSettledXaf = Math.round(params.foreignAmount * compRate);
    const fxDeltaXaf =
      params.side === 'RECEIVABLE'
        ? revaluedOrSettledXaf - bookedXaf
        : bookedXaf - revaluedOrSettledXaf;

    const classification: FxGainLossResult['classification'] =
      fxDeltaXaf > 0 ? 'GAIN' : fxDeltaXaf < 0 ? 'LOSS' : 'NEUTRAL';

    return {
      foreignAmount: params.foreignAmount,
      currency: params.currency,
      side: params.side,
      bookingRateToXaf: params.bookingRateToXaf,
      comparisonRateToXaf: compRate,
      bookedXaf,
      revaluedOrSettledXaf,
      fxDeltaXaf,
      classification,
      syscohadaAccount:
        classification === 'GAIN' ? '776000' : classification === 'LOSS' ? '676000' : 'NONE',
      syscohadaAccountName:
        classification === 'GAIN'
          ? '776000 — Gains de Change'
          : classification === 'LOSS'
            ? '676000 — Pertes de Change'
            : 'Aucun écart de change',
    };
  }

  /**
   * Period-end unrealized FX revaluation across all open foreign-currency positions.
   */
  evaluatePortfolio(positions: FxTransactionPosition[]): UnrealizedFxRevaluationSummary {
    const evaluated = positions.map((pos) => {
      const comparisonRate =
        pos.status === 'SETTLED' && pos.settlementRateToXaf
          ? pos.settlementRateToXaf
          : this.getRateToXaf(pos.currency);
      const evalRes = this.calculateFxGainLoss({
        foreignAmount: pos.foreignAmount,
        currency: pos.currency,
        side: pos.side,
        bookingRateToXaf: pos.bookingRateToXaf,
        comparisonRateToXaf: comparisonRate,
      });
      return { ...pos, eval: evalRes };
    });

    const totalBookedXaf = evaluated.reduce((s, p) => s + p.eval.bookedXaf, 0);
    const totalRevaluedXaf = evaluated.reduce((s, p) => s + p.eval.revaluedOrSettledXaf, 0);
    const totalUnrealizedGainXaf = evaluated
      .filter((p) => p.eval.fxDeltaXaf > 0)
      .reduce((s, p) => s + p.eval.fxDeltaXaf, 0);
    const totalUnrealizedLossXaf = evaluated
      .filter((p) => p.eval.fxDeltaXaf < 0)
      .reduce((s, p) => s + Math.abs(p.eval.fxDeltaXaf), 0);

    return {
      positions: evaluated,
      totalBookedXaf,
      totalRevaluedXaf,
      totalUnrealizedGainXaf,
      totalUnrealizedLossXaf,
      netUnrealizedFxXaf: totalUnrealizedGainXaf - totalUnrealizedLossXaf,
    };
  }

  /**
   * Builds a strictly balanced SYSCOHADA journal entry recording realized or
   * period-end FX gain (776000) or FX loss (676000) against the partner/bank account.
   */
  buildFxAdjustmentJournalEntry(params: {
    position: FxTransactionPosition;
    evalResult: FxGainLossResult;
    branchId: string;
    roleCode: string;
    canApprove: boolean;
    prevHashDigest: string;
    seqNo: number;
    settleToBank?: boolean;
  }): SyscohadaJournalEntry | null {
    const { position, evalResult, branchId, roleCode, canApprove, prevHashDigest, seqNo, settleToBank } =
      params;
    const absDelta = Math.abs(evalResult.fxDeltaXaf);
    if (!settleToBank && absDelta === 0) return null;

    const ts = Date.now();
    const jNo = `${settleToBank ? 'BQ' : 'OD'}-FX-2026-12-${String(seqNo).padStart(3, '0')}`;
    const lines: SyscohadaJournalEntry['lines'] = [];

    if (settleToBank) {
      // Full settlement of FX receivable/payable into Bank 521100 + realized FX Gain (776000) or Loss (676000)
      if (position.side === 'RECEIVABLE') {
        lines.push({
          id: `FX-L1-${ts}`,
          accountCode: '521100',
          label: `Encaissement devise ${position.foreignAmount.toLocaleString('fr-FR')} ${position.currency} (${position.counterparty})`,
          branchId,
          costCenter: 'CC-TREASURY',
          debitXaf: evalResult.revaluedOrSettledXaf,
          creditXaf: 0,
        });
        lines.push({
          id: `FX-L2-${ts}`,
          accountCode: position.glAccountCode || '411100',
          label: `Apurement créance devise ${position.ref}`,
          branchId,
          costCenter: 'CC-CORP-SALES',
          debitXaf: 0,
          creditXaf: evalResult.bookedXaf,
        });
        if (evalResult.fxDeltaXaf > 0) {
          lines.push({
            id: `FX-L3-${ts}`,
            accountCode: '776000',
            label: `Gain de change réalisé ${position.currency}/XAF (${position.ref})`,
            branchId,
            costCenter: 'CC-TREASURY',
            debitXaf: 0,
            creditXaf: absDelta,
          });
        } else if (evalResult.fxDeltaXaf < 0) {
          lines.push({
            id: `FX-L3-${ts}`,
            accountCode: '676000',
            label: `Perte de change réalisée ${position.currency}/XAF (${position.ref})`,
            branchId,
            costCenter: 'CC-TREASURY',
            debitXaf: absDelta,
            creditXaf: 0,
          });
        }
      } else {
        // PAYABLE settlement
        lines.push({
          id: `FX-L1-${ts}`,
          accountCode: position.glAccountCode || '401100',
          label: `Règlement fournisseur devise ${position.ref} (${position.counterparty})`,
          branchId,
          costCenter: 'CC-WORKSHOP',
          debitXaf: evalResult.bookedXaf,
          creditXaf: 0,
        });
        lines.push({
          id: `FX-L2-${ts}`,
          accountCode: '521100',
          label: `Virement bancaire devise ${position.foreignAmount.toLocaleString('fr-FR')} ${position.currency}`,
          branchId,
          costCenter: 'CC-TREASURY',
          debitXaf: 0,
          creditXaf: evalResult.revaluedOrSettledXaf,
        });
        if (evalResult.fxDeltaXaf > 0) {
          lines.push({
            id: `FX-L3-${ts}`,
            accountCode: '776000',
            label: `Gain de change réalisé fournisseur ${position.currency}/XAF`,
            branchId,
            costCenter: 'CC-TREASURY',
            debitXaf: 0,
            creditXaf: absDelta,
          });
        } else if (evalResult.fxDeltaXaf < 0) {
          lines.push({
            id: `FX-L3-${ts}`,
            accountCode: '676000',
            label: `Perte de change réalisée fournisseur ${position.currency}/XAF`,
            branchId,
            costCenter: 'CC-TREASURY',
            debitXaf: absDelta,
            creditXaf: 0,
          });
        }
      }
    } else {
      // Pure FX revaluation entry (no bank movement yet)
      if (evalResult.fxDeltaXaf > 0) {
        lines.push(
          {
            id: `FX-R1-${ts}`,
            accountCode: position.glAccountCode,
            label: `Réévaluation devise ${position.currency}/XAF (${position.ref})`,
            branchId,
            costCenter: 'CC-TREASURY',
            debitXaf: absDelta,
            creditXaf: 0,
          },
          {
            id: `FX-R2-${ts}`,
            accountCode: '776000',
            label: `Gain de change constaté ${position.currency} → XAF`,
            branchId,
            costCenter: 'CC-TREASURY',
            debitXaf: 0,
            creditXaf: absDelta,
          }
        );
      } else {
        lines.push(
          {
            id: `FX-R1-${ts}`,
            accountCode: '676000',
            label: `Perte de change constatée ${position.currency} → XAF`,
            branchId,
            costCenter: 'CC-TREASURY',
            debitXaf: absDelta,
            creditXaf: 0,
          },
          {
            id: `FX-R2-${ts}`,
            accountCode: position.glAccountCode,
            label: `Ajustement valeur devise ${position.currency}/XAF (${position.ref})`,
            branchId,
            costCenter: 'CC-TREASURY',
            debitXaf: 0,
            creditXaf: absDelta,
          }
        );
      }
    }

    const totalDebit = lines.reduce((s, l) => s + l.debitXaf, 0);
    return {
      id: `JE-FX-${ts}`,
      journalNo: jNo,
      journalCode: settleToBank ? 'BQ' : 'OD',
      postingDate: '2026-12-04',
      periodCode: '2026-12',
      description: settleToBank
        ? `Règlement Devise ${position.currency} & Écart de Change (${position.ref})`
        : `Réévaluation Change ${position.currency}/XAF (${position.ref})`,
      sourceModule: 'M34-FX',
      sourceDocRef: position.ref,
      branchId,
      status: canApprove ? 'POSTED' : 'PENDING_APPROVAL',
      makerId: `USER-${roleCode}-01`,
      makerName: `${roleCode} (Multi-Currency FX)`,
      approverId: canApprove ? `USER-${roleCode}-01` : undefined,
      approverName: canApprove ? `${roleCode} (Directeur Financier)` : undefined,
      prevHashDigest,
      hashDigest: hashDigest(`${prevHashDigest}|${jNo}|${totalDebit}`),
      lines,
    };
  }
}

export const CurrencyService = new AccountingCurrencyService();
