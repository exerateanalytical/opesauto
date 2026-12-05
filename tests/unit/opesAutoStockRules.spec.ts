// OPES AUTO Domain & Stock Conservation Test Suite
// Mirrors Phase 1 StockRulesSelfTest (10,000 deterministic randomized cases)
// plus end-to-end Transfer SoD, Discrepancy, Strict Per-Sale Release,
// M11 Quotations, M13 AR Collections, M14 Returns/Credit Notes, M18 3-Way AP Match,
// M19 Replenishment, Offline Grant, 30 Synthetic Employees, and SYSCOHADA Trial Balance / Bilan parity.
import assert from 'node:assert/strict';
import {
  OpesAutoEngine,
  StockBucketBalance,
  applyReserveRule,
  applyDispatchRule,
  applyReceiptRule,
  availableQty,
  computeNextWeightedAverage,
  physicalOnHandQty,
} from '../../src/store/OpesAutoEngine';
import { ErpUnifiedStore } from '../../src/store/ErpUnifiedStore';
import { computeSyscohadaStatements } from '../../src/data/syscohadaData';
import { SYNTHETIC_EMPLOYEES } from '../../src/data/domainSeedData';
import { parseScannedPartCode } from '../../src/components/auto/InventoryQrScannerModal';
import { buildSparePartQrPayload } from '../../src/components/auto/SparePartQrLabelGenerator';

function totalBuckets(b: StockBucketBalance): number {
  return b.sellable + b.inTransit + b.quarantine + b.damaged;
}

// Deterministic PRNG (Mulberry32) for reproducible 10,000-case fuzz testing
function makeRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function runStockConservation10k() {
  const rng = makeRng(20261205);
  for (let i = 0; i < 10_000; i++) {
    const srcSellable = Math.floor(rng() * 80) + 10;
    const srcReserved = Math.floor(rng() * Math.min(5, srcSellable));
    const srcOffline = Math.floor(rng() * Math.min(4, srcSellable - srcReserved));
    const src: StockBucketBalance = {
      sellable: srcSellable,
      reserved: srcReserved,
      inTransit: 0,
      quarantine: 0,
      damaged: 0,
      offlineAllocated: srcOffline,
    };
    const dst: StockBucketBalance = {
      sellable: Math.floor(rng() * 20),
      reserved: 0,
      inTransit: 0,
      quarantine: 0,
      damaged: 0,
      offlineAllocated: 0,
    };

    const avail = availableQty(src);
    if (avail <= 0) continue;

    const requested = Math.floor(rng() * avail) + 1;
    const approved = Math.floor(rng() * requested) + 1;
    const initialSystemTotal = totalBuckets(src) + totalBuckets(dst);

    const reservedSrc = applyReserveRule(src, requested, approved);
    assert.equal(reservedSrc.reserved, src.reserved + approved);
    assert.equal(totalBuckets(reservedSrc) + totalBuckets(dst), initialSystemTotal);

    const dispatchedSrc = applyDispatchRule(reservedSrc, approved);
    assert.equal(dispatchedSrc.inTransit, approved);
    assert.equal(dispatchedSrc.reserved, src.reserved);
    assert.equal(totalBuckets(dispatchedSrc) + totalBuckets(dst), initialSystemTotal);

    const good = Math.floor(rng() * (approved + 1));
    const rem = approved - good;
    const damaged = Math.floor(rng() * (rem + 1));
    const missing = rem - damaged;

    const nextDest = applyReceiptRule(dst, approved, good, damaged, missing);
    const nextSource: StockBucketBalance = { ...dispatchedSrc, inTransit: dispatchedSrc.inTransit - approved };
    assert.equal(nextSource.inTransit, 0);
    assert.equal(nextDest.sellable, dst.sellable + good);
    assert.equal(nextDest.quarantine, dst.quarantine + damaged);
    assert.equal(
      totalBuckets(nextSource) + totalBuckets(nextDest) + missing,
      initialSystemTotal,
      `Stock conservation (on-hand + missing discrepancy) broken on iteration ${i}`
    );
    assert.ok(physicalOnHandQty(nextSource) >= 0);
    assert.ok(physicalOnHandQty(nextDest) >= 0);
  }
}

function runWeightedAverageTests() {
  assert.equal(computeNextWeightedAverage(10, 20000, 10, 30000), 25000);
  assert.equal(computeNextWeightedAverage(0, 0, 5, 42500), 42500);
  assert.equal(computeNextWeightedAverage(5, 10000, 0, 10000), 10000);
}

function runEndToEndWorkflows() {
  OpesAutoEngine.resetDemoState();
  const state0 = OpesAutoEngine.getState();

  // 1. Verify synthetic baseline (3 branches, 5 warehouses, 3 shops, 2,000 SKUs, 30 employees, 6 suppliers, 6 departments)
  assert.equal(state0.branches.length, 3, 'Expected 3 Cameroon branches');
  assert.equal(state0.locations.filter((l) => l.type === 'WAREHOUSE').length, 5, 'Expected 5 warehouses');
  assert.equal(state0.locations.filter((l) => l.type === 'SHOP').length, 3, 'Expected 3 retail shops');
  assert.equal(state0.parts.length, 2000, 'Expected 2,000 synthetic spare-parts SKUs');
  assert.equal(state0.suppliers.length, 6, 'Expected 6 synthetic suppliers');
  assert.equal(state0.departments.length, 6, 'Expected 6 departments with cost centres');
  assert.equal(SYNTHETIC_EMPLOYEES.length, 30, 'Expected 30 synthetic OPES AUTO employees');
  assert.equal(state0.strictSaleReleaseMode, true, 'Strict per-sale manager approval pilot must be active by default');

  // Verify enriched AutoPart fields (barcode, wholesale, chassis/gearbox/axle, priceHistory)
  const samplePart = state0.parts[0];
  assert.ok(samplePart.barcode.length >= 10, 'Expected EAN/barcode on every part');
  assert.ok(samplePart.wholesalePriceXaf > 0 && samplePart.wholesalePriceXaf < samplePart.listPriceXaf);
  assert.ok(samplePart.alternativeRefs.length >= 2, 'Expected alternative cross-refs');
  assert.ok(samplePart.fitments[0].chassis && samplePart.fitments[0].gearbox && samplePart.fitments[0].axle);
  assert.ok(samplePart.priceHistory.length >= 2, 'Expected pricing history');

  const testSku = samplePart.sku;
  const customerCode = state0.customers[0].code;
  const srcBefore = OpesAutoEngine.getBalance('WH1', testSku);
  const dstBefore = OpesAutoEngine.getBalance('SH1', testSku);
  const initialCombined = totalBuckets(srcBefore) + totalBuckets(dstBefore);
  const journalsBeforeTransfer = ErpUnifiedStore.getState().journals.length;

  // 2. Request transfer as SHOP_EMPLOYEE (allowed) + idempotency replay
  const req = OpesAutoEngine.requestTransfer({
    role: 'SHOP_EMPLOYEE',
    isOffline: false,
    sourceLocationCode: 'WH1',
    destinationLocationCode: 'SH1',
    sku: testSku,
    requestedQty: 5,
    reason: 'Test conservation & SoD',
    idempotencyKey: 'TEST-TRF-IDEM-001',
  });
  assert.equal(req.ok, true);
  assert.ok(req.data);
  const transferId = req.data.id;

  const replay = OpesAutoEngine.requestTransfer({
    role: 'SHOP_EMPLOYEE',
    isOffline: false,
    sourceLocationCode: 'WH1',
    destinationLocationCode: 'SH1',
    sku: testSku,
    requestedQty: 5,
    reason: 'Duplicate replay',
    idempotencyKey: 'TEST-TRF-IDEM-001',
  });
  assert.equal(replay.code, 'IDEMPOTENT_REPLAY');

  // 3. SHOP_EMPLOYEE cannot approve transfer (WITHHELD) & offline approval blocked
  const deniedShopApprove = OpesAutoEngine.approveTransferAndReserve({
    role: 'SHOP_EMPLOYEE',
    isOffline: false,
    transferId,
    approvedQty: 5,
    expectedVersion: 1,
  });
  assert.equal(deniedShopApprove.ok, false);
  assert.equal(deniedShopApprove.code, 'DENY_WITHHELD');

  const deniedOfflineApprove = OpesAutoEngine.approveTransferAndReserve({
    role: 'STOCK_MANAGER',
    isOffline: true,
    transferId,
    approvedQty: 5,
    expectedVersion: 1,
  });
  assert.equal(deniedOfflineApprove.ok, false);
  assert.equal(deniedOfflineApprove.code, 'DENY_OFFLINE_T2_T3');

  // 4. Independent STOCK_MANAGER approves & reserves 4 of 5 requested -> WAREHOUSE_CLERK dispatches -> SHOP_MANAGER receives 3 good + 1 missing
  const app = OpesAutoEngine.approveTransferAndReserve({
    role: 'STOCK_MANAGER',
    isOffline: false,
    transferId,
    approvedQty: 4,
    expectedVersion: 1,
  });
  assert.equal(app.ok, true);
  assert.equal(app.data?.status, 'APPROVED_RESERVED');

  const dsp = OpesAutoEngine.dispatchTransfer({
    role: 'WAREHOUSE_CLERK',
    isOffline: false,
    transferId,
    expectedVersion: 2,
  });
  assert.equal(dsp.ok, true);
  assert.equal(dsp.data?.status, 'DISPATCHED_IN_TRANSIT');

  // Dispatcher cannot self-confirm receipt
  const deniedSelfReceive = OpesAutoEngine.confirmReceipt({
    role: 'WAREHOUSE_CLERK',
    isOffline: false,
    transferId,
    goodQty: 4,
    damagedQty: 0,
    missingQty: 0,
    evidenceNote: 'Attempted self-receive',
    expectedVersion: 3,
  });
  assert.equal(deniedSelfReceive.ok, false);

  const rcv = OpesAutoEngine.confirmReceipt({
    role: 'SHOP_MANAGER',
    isOffline: false,
    transferId,
    goodQty: 3,
    damagedQty: 0,
    missingQty: 1,
    evidenceNote: '1 carton manquant à la livraison',
    expectedVersion: 3,
  });
  assert.equal(rcv.ok, true);
  assert.equal(rcv.data?.status, 'DISCREPANCY_OPEN');

  const srcAfter = OpesAutoEngine.getBalance('WH1', testSku);
  const dstAfter = OpesAutoEngine.getBalance('SH1', testSku);
  assert.equal(totalBuckets(srcAfter) + totalBuckets(dstAfter) + 1, initialCombined);
  assert.equal(
    ErpUnifiedStore.getState().journals.length,
    journalsBeforeTransfer,
    'Internal transfers must never post artificial inter-branch sales revenue'
  );

  // 5. POS Sale under strict pilot + Mobile Money fail-closed + Manager Release
  const saleRes = OpesAutoEngine.createPosSale({
    role: 'CASHIER',
    isOffline: false,
    shopCode: 'SH1',
    customerCode,
    sku: testSku,
    qty: 2,
    paymentMethod: 'CASH',
  });
  assert.equal(saleRes.ok, true);
  assert.equal(saleRes.data?.releaseStatus, 'AWAITING_MANAGER_APPROVAL');

  const momoRes = OpesAutoEngine.createPosSale({
    role: 'CASHIER',
    isOffline: false,
    shopCode: 'SH1',
    customerCode,
    sku: testSku,
    qty: 1,
    paymentMethod: 'MOBILE_MONEY',
  });
  assert.equal(momoRes.ok, false);
  assert.equal(momoRes.code, 'DENY_PSP_UNCONFIGURED');

  const deniedRelease = OpesAutoEngine.approveAndReleaseSaleStock({
    role: 'SHOP_EMPLOYEE',
    isOffline: false,
    saleId: saleRes.data!.id,
  });
  assert.equal(deniedRelease.ok, false);
  assert.equal(deniedRelease.code, 'DENY_WITHHELD');

  const releaseRes = OpesAutoEngine.approveAndReleaseSaleStock({
    role: 'STOCK_MANAGER',
    isOffline: false,
    saleId: saleRes.data!.id,
  });
  assert.equal(releaseRes.ok, true);
  assert.equal(releaseRes.data?.releaseStatus, 'RELEASED');

  // 6. M11 Quotation creation (discount cap guard) + Convert to Sale
  const blockedDiscountQuote = OpesAutoEngine.createQuotation({
    role: 'SALESPERSON',
    isOffline: false,
    customerCode,
    sku: testSku,
    qty: 1,
    discountPct: 60,
  });
  assert.equal(blockedDiscountQuote.ok, false, 'Excessive below-cost / over-cap discount must be rejected');

  const validQuote = OpesAutoEngine.createQuotation({
    role: 'SALESPERSON',
    isOffline: false,
    customerCode,
    sku: testSku,
    qty: 1,
    discountPct: 5,
  });
  assert.equal(validQuote.ok, true);
  const convertedSale = OpesAutoEngine.convertQuotationToSale({
    role: 'CASHIER',
    isOffline: false,
    quoteId: validQuote.data!.id,
    shopCode: 'SH1',
  });
  assert.equal(convertedSale.ok, true);

  // 7. M13 Customer AR Payment Collection
  const creditCustomer = OpesAutoEngine.getState().customers.find((c) => c.currentExposureXaf > 0)!;
  const exposureBefore = creditCustomer.currentExposureXaf;
  const payAmount = Math.min(50_000, exposureBefore);
  const arPay = OpesAutoEngine.recordCustomerPayment({
    role: 'ACCOUNTANT',
    isOffline: false,
    customerCode: creditCustomer.code,
    amountXaf: payAmount,
    method: 'BANK_TRANSFER',
  });
  assert.equal(arPay.ok, true);
  assert.equal(arPay.data!.currentExposureXaf, exposureBefore - payAmount);

  // 8. M14 Customer Return + Maker!=Checker Independent Manager Approval & SYSCOHADA Credit Note
  const overReturn = OpesAutoEngine.createCustomerReturn({
    role: 'CASHIER',
    isOffline: false,
    saleId: saleRes.data!.id,
    returnQty: 99,
    disposition: 'RESTOCK_SELLABLE',
    reason: 'Quantité excessive',
  });
  assert.equal(overReturn.ok, false, 'Return quantity exceeding sold quantity must fail');

  const retReq = OpesAutoEngine.createCustomerReturn({
    role: 'CASHIER',
    isOffline: false,
    saleId: saleRes.data!.id,
    returnQty: 1,
    disposition: 'QUARANTINE_WARRANTY',
    reason: 'Défaut de pression sous garantie',
  });
  assert.equal(retReq.ok, true);

  const retApprove = OpesAutoEngine.approveCustomerReturn({
    role: 'STOCK_MANAGER',
    isOffline: false,
    returnId: retReq.data!.id,
  });
  assert.equal(retApprove.ok, true);
  assert.equal(retApprove.data?.status, 'APPROVED_CREDITED');

  // 9. M09/M10/M18 Procurement PO -> Approve -> Receive GRN -> 3-Way Match & Pay AP
  const poDraft = OpesAutoEngine.createPurchaseOrder({
    role: 'BUYER',
    isOffline: false,
    supplierName: state0.suppliers[0].name,
    destinationLocationCode: 'WH1',
    sku: testSku,
    orderedQty: 4,
    unitCostXaf: samplePart.movingAvgCostXaf,
  });
  assert.equal(poDraft.ok, true);

  const poApprove = OpesAutoEngine.approvePurchaseOrder({
    role: 'OWNER',
    isOffline: false,
    poId: poDraft.data!.id,
  });
  assert.equal(poApprove.ok, true);

  const poGrn = OpesAutoEngine.receivePurchaseOrder({
    role: 'WAREHOUSE_CLERK',
    isOffline: false,
    poId: poDraft.data!.id,
    acceptedQty: 4,
    rejectedQty: 0,
  });
  assert.equal(poGrn.ok, true);

  const apPaid = OpesAutoEngine.matchAndPaySupplierPo({
    role: 'FINANCE',
    isOffline: false,
    poId: poDraft.data!.id,
  });
  assert.equal(apPaid.ok, true);
  assert.equal(apPaid.data?.status, 'MATCHED_AP');

  // 10. M19 Replenishment Execution (Shop -> Transfer Request, Warehouse -> Draft PO)
  const shopReplenish = OpesAutoEngine.executeReplenishmentSuggestion({
    role: 'SHOP_MANAGER',
    isOffline: false,
    locationCode: 'SH2',
    sku: testSku,
    suggestedQty: 3,
  });
  assert.equal(shopReplenish.ok, true);

  const whReplenish = OpesAutoEngine.executeReplenishmentSuggestion({
    role: 'BUYER',
    isOffline: false,
    locationCode: 'WH2',
    sku: testSku,
    suggestedQty: 10,
  });
  assert.equal(whReplenish.ok, true);

  // 11. Final SYSCOHADA Trial Balance & Bilan Exact Parity (0 XAF variance) after ALL operational postings!
  const erpState = ErpUnifiedStore.getState();
  const statements = computeSyscohadaStatements(erpState.accounts, erpState.journals);
  assert.equal(
    statements.tbTotals.isBalanced,
    true,
    `SYSCOHADA Trial Balance out of balance: Dr=${statements.tbTotals.closingDebit} vs Cr=${statements.tbTotals.closingCredit}`
  );
  assert.equal(
    statements.bilanBalanced,
    true,
    `SYSCOHADA Bilan Actif != Passif: Actif=${statements.totalActifNet} vs Passif=${statements.totalPassif}`
  );
  assert.equal(statements.totalActifNet, statements.totalPassif);
  assert.ok(statements.kpis.chiffreAffairesXaf > 0, 'Revenue (701100) must roll up into Compte de Résultat');

  // 12. Offline exclusive grant & owner-only policy toggle
  const nonOwnerToggle = OpesAutoEngine.toggleStrictSaleReleasePolicy('SHOP_MANAGER');
  assert.equal(nonOwnerToggle.ok, false);
  assert.equal(nonOwnerToggle.code, 'DENY_OWNER_ONLY');

  const grantRes = OpesAutoEngine.issueOfflineGrant({
    role: 'STOCK_MANAGER',
    isOffline: false,
    deviceId: 'ANDROID-FIELD-01',
    locationCode: 'WH1',
    sku: testSku,
    allocatedQty: 2,
  });
  assert.equal(grantRes.ok, true);
  assert.equal(grantRes.data?.status, 'ACTIVE');

  // 13. Batch Category Reclassification & Governed Batch Warehouse Relocation (RBAC + Offline + Stock Conservation)
  const batchSkus = ['OA-0003', 'OA-0004'];
  const shopEmpBatchCat = OpesAutoEngine.batchUpdatePartCategories({
    role: 'SHOP_EMPLOYEE',
    isOffline: false,
    skus: batchSkus,
    targetCategory: 'Transmission Lourde',
  });
  assert.equal(shopEmpBatchCat.ok, false, 'SHOP_EMPLOYEE must not batch-edit catalog categories');

  const offlineBatchCat = OpesAutoEngine.batchUpdatePartCategories({
    role: 'STOCK_MANAGER',
    isOffline: true,
    skus: batchSkus,
    targetCategory: 'Transmission Lourde',
  });
  assert.equal(offlineBatchCat.ok, false);
  assert.equal(offlineBatchCat.code, 'DENY_OFFLINE_T2_T3');

  const okBatchCat = OpesAutoEngine.batchUpdatePartCategories({
    role: 'STOCK_MANAGER',
    isOffline: false,
    skus: batchSkus,
    targetCategory: 'Transmission Lourde',
  });
  assert.equal(okBatchCat.ok, true);
  assert.equal(okBatchCat.data?.updatedSkus.length, 2);
  for (const sku of batchSkus) {
    assert.equal(OpesAutoEngine.getPartBySku(sku)?.category, 'Transmission Lourde');
  }

  const wh1BeforeBatchMove = OpesAutoEngine.getBalance('WH1', 'OA-0003').sellable;
  const batchMoveRes = OpesAutoEngine.batchRelocateStockToLocation({
    role: 'STOCK_MANAGER',
    isOffline: false,
    sourceLocationCode: 'WH1',
    destinationLocationCode: 'WH2',
    skus: batchSkus,
    quantityMode: 'FIXED',
    fixedQty: 2,
    reason: 'Rééquilibrage groupé WH1 -> WH2',
  });
  assert.equal(batchMoveRes.ok, true);
  assert.equal(batchMoveRes.data?.createdTransfers.length, 2);
  assert.equal(batchMoveRes.data?.createdTransfers[0].status, 'SUBMITTED');
  assert.equal(
    OpesAutoEngine.getBalance('WH1', 'OA-0003').sellable,
    wh1BeforeBatchMove,
    'Batch warehouse relocation must enter approval queue rather than silently deducting stock'
  );

  // 14. QR Label Generator & Scanner Payload Round-Trip
  assert.equal(parseScannedPartCode('OA-0001'), 'OA-0001');
  assert.equal(parseScannedPartCode('{"sku":"OA-0004","app":"OPES-AUTO"}'), 'OA-0004');
  assert.equal(parseScannedPartCode('https://opesauto.cm/?verify=OA-0002&type=PART'), 'OA-0002');
  assert.equal(parseScannedPartCode('opesauto://part/OA-0005'), 'OA-0005');
  assert.equal(parseScannedPartCode('OPES AUTO\nSKU: OA-0003\nBIN: A-04'), 'OA-0003');

  const qrPart = OpesAutoEngine.getPartBySku('OA-0001');
  assert.ok(qrPart, 'Seeded part OA-0001 must exist for QR label payload test');
  const jsonQrPayload = buildSparePartQrPayload(qrPart, 'WH1', 'JSON');
  const skuOnlyQrPayload = buildSparePartQrPayload(qrPart, 'WH1', 'SKU_ONLY');
  assert.equal(parseScannedPartCode(jsonQrPayload), 'OA-0001');
  assert.equal(parseScannedPartCode(skuOnlyQrPayload), 'OA-0001');
  assert.equal(JSON.parse(jsonQrPayload).loc, 'WH1');
  assert.equal(JSON.parse(jsonQrPayload).bin, qrPart.shelfBin);

  // 15. Automated Critical Low-Stock Alerts (In-App Dashboard + Email Outbox + Auto-Resolution)
  const initialAlerts = OpesAutoEngine.getState().lowStockNotifications;
  const wh1CritAlert = initialAlerts.find((a) => a.locationCode === 'WH1' && a.sku === 'OA-0007');
  assert.ok(wh1CritAlert, 'Seeded critical low-stock item WH1::OA-0007 must trigger an automated alert');
  assert.equal(wh1CritAlert.inAppStatus, 'UNREAD');
  assert.equal(wh1CritAlert.emailStatus, 'QUEUED_SMTP_UNCONFIGURED');

  const ackRes = OpesAutoEngine.acknowledgeLowStockNotification({
    role: 'STOCK_MANAGER',
    notificationId: wh1CritAlert.id,
  });
  assert.equal(ackRes.ok, true);
  assert.equal(ackRes.data?.inAppStatus, 'ACKNOWLEDGED');

  const digestRes = OpesAutoEngine.queueManagerEmailDigest({
    role: 'STOCK_MANAGER',
    isOffline: false,
  });
  assert.equal(digestRes.ok, true);
  assert.ok((digestRes.data?.queuedCount || 0) >= 1);
  assert.ok((digestRes.data?.recipients.length || 0) >= 1);

  // Replenishing WH1::OA-0007 via approved PO + GRN must automatically resolve the critical alert
  const replPo = OpesAutoEngine.createPurchaseOrder({
    role: 'BUYER',
    isOffline: false,
    supplierName: 'EuroTruck Parts Distribution GmbH',
    destinationLocationCode: 'WH1',
    sku: 'OA-0007',
    orderedQty: 20,
    unitCostXaf: 25000,
  });
  assert.equal(replPo.ok, true);
  const approveReplPo = OpesAutoEngine.approvePurchaseOrder({
    role: 'OWNER',
    isOffline: false,
    poId: replPo.data!.id,
  });
  assert.equal(approveReplPo.ok, true);
  const grnRepl = OpesAutoEngine.receivePurchaseOrder({
    role: 'WAREHOUSE_CLERK',
    isOffline: false,
    poId: replPo.data!.id,
    acceptedQty: 20,
    rejectedQty: 0,
  });
  assert.equal(grnRepl.ok, true);
  const resolvedWh1Alert = OpesAutoEngine.getState().lowStockNotifications.find(
    (a) => a.locationCode === 'WH1' && a.sku === 'OA-0007'
  );
  assert.equal(
    resolvedWh1Alert?.inAppStatus,
    'RESOLVED',
    'Critical low-stock alert must auto-resolve when stock is replenished above critical threshold'
  );

  // 16. Periodic Inventory Audit (Spot Check) with Discrepancy Recording, SoD & Auto-Alert Trigger
  const auditStart = OpesAutoEngine.startInventoryAuditSession({
    role: 'WAREHOUSE_CLERK',
    isOffline: false,
    locationCode: 'WH1',
    auditMode: 'SPOT_CHECK',
    selectionStrategy: 'SAMPLE',
    explicitSkus: ['OA-0010', 'OA-0012'],
    title: 'Periodic Spot Check — Aisle B',
  });
  assert.equal(auditStart.ok, true);
  const sessId = auditStart.data!.id;
  const oa10Sys = auditStart.data!.lines.find((l) => l.sku === 'OA-0010')!.systemQty;
  const oa12Sys = auditStart.data!.lines.find((l) => l.sku === 'OA-0012')!.systemQty;

  // Record exact match on OA-0010 and a shortage dropping OA-0012 down to 1 (below critical threshold)
  assert.equal(
    OpesAutoEngine.recordAuditLineCount({
      role: 'WAREHOUSE_CLERK',
      isOffline: false,
      sessionId: sessId,
      sku: 'OA-0010',
      countedQty: oa10Sys,
    }).ok,
    true
  );
  const recDisc = OpesAutoEngine.recordAuditLineCount({
    role: 'WAREHOUSE_CLERK',
    isOffline: false,
    sessionId: sessId,
    sku: 'OA-0012',
    countedQty: 1,
    discrepancyReason: 'THEFT_SHRINKAGE',
    note: 'Spot check shortage verified by two clerks',
  });
  assert.equal(recDisc.ok, true);
  assert.equal(
    recDisc.data!.lines.find((l) => l.sku === 'OA-0012')!.discrepancyQty,
    1 - oa12Sys
  );

  const submitAudit = OpesAutoEngine.submitInventoryAuditSession({
    role: 'WAREHOUSE_CLERK',
    isOffline: false,
    sessionId: sessId,
  });
  assert.equal(submitAudit.ok, true);
  assert.equal(submitAudit.data?.status, 'SUBMITTED_FOR_APPROVAL');

  // Maker cannot self-approve their own audit adjustments
  const selfApproveAudit = OpesAutoEngine.approveInventoryAuditSession({
    role: 'WAREHOUSE_CLERK',
    isOffline: false,
    sessionId: sessId,
  });
  assert.equal(selfApproveAudit.ok, false);

  // Independent Stock Manager approves and posts adjustments -> updates balance & triggers critical low-stock alert!
  const mgrApproveAudit = OpesAutoEngine.approveInventoryAuditSession({
    role: 'STOCK_MANAGER',
    isOffline: false,
    sessionId: sessId,
  });
  assert.equal(mgrApproveAudit.ok, true);
  assert.equal(mgrApproveAudit.data?.status, 'COMPLETED_ADJUSTED');
  assert.equal(OpesAutoEngine.getBalance('WH1', 'OA-0012').sellable, 1);

  const triggeredAuditAlert = OpesAutoEngine.getState().lowStockNotifications.find(
    (a) => a.locationCode === 'WH1' && a.sku === 'OA-0012' && a.inAppStatus === 'UNREAD'
  );
  assert.ok(
    triggeredAuditAlert,
    'Approved audit shortage dropping WH1::OA-0012 to 1 must automatically trigger an unread critical low-stock alert'
  );

  // 17. Global Branch Selector State, Branch-Scoped Queries & 30-Day Movement Trends
  assert.equal(OpesAutoEngine.getState().activeBranchId, 'BR-DLA');
  assert.deepEqual(OpesAutoEngine.getLocationCodesForBranch(), ['WH1', 'WH2', 'SH1']);

  const invalidBranchRes = OpesAutoEngine.setActiveBranch('BR-UNKNOWN');
  assert.equal(invalidBranchRes.ok, false, 'Invalid branch override must be rejected');
  assert.equal(invalidBranchRes.code, 'INVALID_BRANCH_ID');
  assert.equal(OpesAutoEngine.getState().activeBranchId, 'BR-DLA');

  const switchYaoRes = OpesAutoEngine.setActiveBranch('BR-YAO');
  assert.equal(switchYaoRes.ok, true);
  assert.equal(OpesAutoEngine.getState().activeBranchId, 'BR-YAO');
  assert.deepEqual(OpesAutoEngine.getLocationCodesForBranch(), ['WH3', 'WH4', 'SH2']);

  const dlaVal = OpesAutoEngine.getInventoryValuationForBranchXaf('BR-DLA');
  const yaoVal = OpesAutoEngine.getInventoryValuationForBranchXaf('BR-YAO');
  const bafVal = OpesAutoEngine.getInventoryValuationForBranchXaf('BR-BAF');
  assert.ok(dlaVal > 0 && yaoVal > 0 && bafVal > 0, 'Every branch must hold non-zero inventory valuation');
  assert.equal(
    dlaVal + yaoVal + bafVal,
    OpesAutoEngine.getTotalInventoryValuationXaf(),
    'Sum of branch-scoped valuations must exactly equal total company valuation'
  );

  const yaoSummary = OpesAutoEngine.getBranchInventorySummary('BR-YAO');
  assert.equal(yaoSummary.branchId, 'BR-YAO');
  assert.equal(yaoSummary.locationBreakdown.length, 3);
  assert.equal(yaoSummary.totalValuationXaf, yaoVal);

  const yaoTrends = OpesAutoEngine.getStockMovementTrends30Days('BR-YAO', 30);
  const bafTrendsBefore = OpesAutoEngine.getStockMovementTrends30Days('BR-BAF', 30);
  assert.equal(yaoTrends.length, 30, '30-day stock movement series must contain exactly 30 ordered daily points');
  const yaoTotalInboundBefore = yaoTrends.reduce((sum, pt) => sum + pt.inboundQty, 0);
  const bafTotalInboundBefore = bafTrendsBefore.reduce((sum, pt) => sum + pt.inboundQty, 0);
  assert.ok(yaoTotalInboundBefore > 0, 'BR-YAO 30-day trend must include historical inbound stock movements');

  // Receiving a PO in WH3 (BR-YAO) must increment BR-YAO 30-day inbound trend without mutating BR-BAF trend
  const yaoPo = OpesAutoEngine.createPurchaseOrder({
    role: 'BUYER',
    isOffline: false,
    supplierName: 'EuroTruck Parts Distribution GmbH',
    destinationLocationCode: 'WH3',
    sku: 'OA-0005',
    orderedQty: 6,
    unitCostXaf: 18000,
  });
  assert.equal(yaoPo.ok, true);
  assert.equal(
    OpesAutoEngine.approvePurchaseOrder({ role: 'OWNER', isOffline: false, poId: yaoPo.data!.id }).ok,
    true
  );
  assert.equal(
    OpesAutoEngine.receivePurchaseOrder({
      role: 'WAREHOUSE_CLERK',
      isOffline: false,
      poId: yaoPo.data!.id,
      acceptedQty: 6,
      rejectedQty: 0,
    }).ok,
    true
  );

  const yaoTrendsAfter = OpesAutoEngine.getStockMovementTrends30Days('BR-YAO', 30);
  const bafTrendsAfter = OpesAutoEngine.getStockMovementTrends30Days('BR-BAF', 30);
  assert.equal(
    yaoTrendsAfter.reduce((sum, pt) => sum + pt.inboundQty, 0),
    yaoTotalInboundBefore + 6,
    'Receiving stock in WH3 must increment BR-YAO 30-day inbound trend by +6'
  );
  assert.equal(
    bafTrendsAfter.reduce((sum, pt) => sum + pt.inboundQty, 0),
    bafTotalInboundBefore,
    'Receiving stock in BR-YAO must not mutate BR-BAF movement trends'
  );

  // Restore default active branch
  assert.equal(OpesAutoEngine.setActiveBranch('BR-DLA').ok, true);
}

runStockConservation10k();
runWeightedAverageTests();
runEndToEndWorkflows();

console.log('ALL OPES AUTO STOCK CONSERVATION (10,000 CASES), SOD, M09-M19 COMMERCE/AP/RETURNS, 30 EMPLOYEES, BRANCH SCOPING & SYSCOHADA PARITY TESTS PASSED');
