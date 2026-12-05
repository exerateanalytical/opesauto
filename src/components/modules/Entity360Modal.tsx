import React from 'react';
import {
  EmployeeRecord,
  Employee360Detail,
  EMPLOYEE_360_MAP,
  VehicleRecord,
  VEHICLE_360_MAP,
  SupplierRecord,
  CorporateClientRecord,
  ParcelRecord,
  TripRecord,
  PARCEL_TIMELINES,
} from '../../data/domainSeedData';
import { canSeeRestrictedSalary, maskPhoneForRole } from '../../auth/rbacEngine';
import { LocaleCode, formatXaf, t } from '../../i18n/translations';
import { StatusLabel } from '../ui/SharedPrimitives';
import { DocumentTemplatePayload } from '../documents/DocumentTemplateModal';
import {
  UserCheck,
  Bus,
  Building,
  Briefcase,
  Package,
  Award,
  Clock,
  FileText,
  ShieldCheck,
  X,
  Wrench,
} from 'lucide-react';

export type Entity360Target =
  | { kind: 'EMPLOYEE'; employee: EmployeeRecord }
  | { kind: 'VEHICLE'; vehicle: VehicleRecord }
  | { kind: 'SUPPLIER'; supplier: SupplierRecord }
  | { kind: 'CORPORATE'; client: CorporateClientRecord }
  | { kind: 'PARCEL'; parcel: ParcelRecord }
  | { kind: 'TRIP'; trip: TripRecord };

export const Entity360Modal: React.FC<{
  target: Entity360Target | null;
  roleCode: string;
  locale: LocaleCode;
  customEmployee360Map?: Record<string, Employee360Detail>;
  onClose: () => void;
  onOpenDocument: (doc: DocumentTemplatePayload) => void;
}> = ({ target, roleCode, locale, customEmployee360Map, onClose, onOpenDocument }) => {
  if (!target) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="entity-360-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 bg-[#172B3A]/45 z-50 flex items-center justify-center p-4"
    >
      <div className="bg-white border border-[#D6DFE7] rounded-[12px] max-w-4xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EDF2F6] pb-3">
          <div className="flex items-center gap-2.5">
            {target.kind === 'EMPLOYEE' && <UserCheck className="w-6 h-6 text-[#17446B]" aria-hidden="true" />}
            {target.kind === 'VEHICLE' && <Bus className="w-6 h-6 text-[#17446B]" aria-hidden="true" />}
            {target.kind === 'SUPPLIER' && <Building className="w-6 h-6 text-[#17446B]" aria-hidden="true" />}
            {target.kind === 'CORPORATE' && <Briefcase className="w-6 h-6 text-[#17446B]" aria-hidden="true" />}
            {target.kind === 'PARCEL' && <Package className="w-6 h-6 text-[#17446B]" aria-hidden="true" />}
            {target.kind === 'TRIP' && <Bus className="w-6 h-6 text-[#17446B]" aria-hidden="true" />}
            <h2 id="entity-360-title" className="text-xl font-bold text-[#172B3A]">
              {target.kind === 'EMPLOYEE' && `${target.employee.fullName.replace(' (DEMO)', '')} — 360° Staff Profile`}
              {target.kind === 'VEHICLE' && `Coach ${target.vehicle.plate} — 360° Fleet Profile`}
              {target.kind === 'SUPPLIER' && `${target.supplier.name} — 360° Supplier Profile`}
              {target.kind === 'CORPORATE' && `${target.client.name} — 360° Corporate Account`}
              {target.kind === 'PARCEL' && `Waybill ${target.parcel.waybill} — 360° Parcel Custody`}
              {target.kind === 'TRIP' && `Departure ${target.trip.tripCode} — 360° Dispatch & Load Profile`}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="erp-btn-secondary min-h-[42px] px-3 text-xs inline-flex items-center gap-1.5"
          >
            <X className="w-4 h-4" aria-hidden="true" />
            <span>Close</span>
          </button>
        </div>

        {target.kind === 'EMPLOYEE' && (() => {
          const emp = target.employee;
          const d = customEmployee360Map?.[emp.code] || EMPLOYEE_360_MAP[emp.code];
          const salaryAllowed = canSeeRestrictedSalary(roleCode);
          return (
            <div className="space-y-5 text-sm">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 erp-panel-muted p-4">
                <div><span className="text-xs text-[#465A69] block">Employee ID &amp; Dept</span><strong className="tabular-nums">{emp.code} · {d?.department || 'Operations'}</strong></div>
                <div><span className="text-xs text-[#465A69] block">Position &amp; Branch</span><strong>{emp.roleTitle} · {emp.branchId}</strong></div>
                <div><span className="text-xs text-[#465A69] block">Contract &amp; Hire Date</span><strong>{d?.contractType || 'CDI'} · {d?.hireDate || '2026-01-01'}</strong></div>
                <div><span className="text-xs text-[#465A69] block">Phone &amp; Email</span><strong className="tabular-nums">{maskPhoneForRole(d?.phone || '+237677000000', roleCode)}</strong>{d?.email && <span className="block text-xs text-[#465A69]">{d.email}</span>}</div>
                <div><span className="text-xs text-[#465A69] block">CNPS / National ID</span><strong className="tabular-nums">{d?.cnpsNumber || 'CM-300-001'}{d?.nationalId ? ` · ${d.nationalId}` : ''}</strong></div>
                <div>
                  <span className="text-xs text-[#465A69] block">Monthly Salary &amp; Allowances</span>
                  <strong>
                    {salaryAllowed
                      ? `${formatXaf(emp.baseSalaryXaf, locale)} (+${formatXaf(d?.allowancesXaf || 0, locale)})`
                      : <span className="text-[#7A4600]">{t(locale, 'redactedField')}</span>}
                  </strong>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="erp-panel p-4 space-y-2">
                  <div className="font-bold text-[#172B3A] inline-flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-[#176448]" aria-hidden="true" />
                    <span>Qualifications & Licenses</span>
                  </div>
                  <ul className="list-disc pl-5 text-xs space-y-1 text-[#465A69]">
                    {(d?.qualifications || ['Standard Safety Briefing']).map((q) => <li key={q}>{q}</li>)}
                  </ul>
                  <div className="text-xs pt-1">
                    License Expiry: <strong className="tabular-nums">{emp.licenseExpiry}</strong> · Leave Balance:{' '}
                    <strong className="tabular-nums">{d?.leaveBalanceDays ?? 14} days</strong>
                  </div>
                </div>

                <div className="erp-panel p-4 space-y-2">
                  <div className="font-bold text-[#172B3A] inline-flex items-center gap-2">
                    <Award className="w-4 h-4 text-[#7A4600]" aria-hidden="true" />
                    <span>Achievements & Awards</span>
                  </div>
                  <ul className="list-disc pl-5 text-xs space-y-1 text-[#465A69]">
                    {(d?.achievements || ['Reliable Service Commendation']).map((a) => <li key={a}>{a}</li>)}
                  </ul>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="erp-panel p-4 space-y-2">
                  <div className="font-bold text-[#172B3A] inline-flex items-center gap-2">
                    <Clock className="w-4 h-4 text-[#17446B]" aria-hidden="true" />
                    <span>Assigned Shifts</span>
                  </div>
                  <div className="space-y-2 text-xs">
                    {(d?.shifts || []).map((sh, i) => (
                      <div key={i} className="border border-[#EDF2F6] p-2.5 rounded-[6px]">
                        <div className="font-semibold text-[#172B3A]">{sh.day} · {sh.window}</div>
                        <div className="text-[#465A69]">{sh.assignment}</div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="erp-panel p-4 space-y-2">
                  <div className="font-bold text-[#172B3A] inline-flex items-center gap-2">
                    <Briefcase className="w-4 h-4 text-[#17446B]" aria-hidden="true" />
                    <span>Work History</span>
                  </div>
                  <div className="space-y-2 text-xs">
                    {(d?.workHistory || []).map((wh, i) => (
                      <div key={i} className="border border-[#EDF2F6] p-2.5 rounded-[6px]">
                        <div className="font-semibold text-[#172B3A]">{wh.period} — {wh.role} ({wh.branch})</div>
                        <div className="text-[#465A69]">{wh.note}</div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap gap-3 pt-2 border-t border-[#EDF2F6]">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenDocument({
                      kind: 'EMPLOYMENT_CONTRACT',
                      docRef: `CTR-${emp.code}-2026`,
                      recipientTitle: emp.fullName.replace(' (DEMO)', ''),
                      recipientSubtitle: `${emp.roleTitle} · ${emp.branchId}`,
                      subjectLine: `Cameroon Labor Code Employment Agreement (${d?.contractType || 'CDI'})`,
                      issueDate: d?.hireDate || '2022-01-01',
                      validUntilOrPeriod: 'Indefinite Term (CDI)',
                      metaFields: [
                        { label: 'Employee ID', value: emp.code },
                        { label: 'Department', value: d?.department || 'Operations' },
                        { label: 'CNPS Number', value: d?.cnpsNumber || 'CM-300-001' },
                        { label: 'Duty Location', value: emp.branchId },
                      ],
                      lineItems: [
                        { description: 'Monthly Base Gross Remuneration', qty: 1, unitPriceXaf: emp.baseSalaryXaf, totalXaf: emp.baseSalaryXaf },
                        { description: 'Transport & Meal Allowance', qty: 1, unitPriceXaf: d?.allowancesXaf || 35000, totalXaf: d?.allowancesXaf || 35000 },
                      ],
                      notes: 'Subject to CamTransport Interurbain Safety Charter, Code du Travail du Cameroun, and CNPS social security affiliation.',
                    });
                  }}
                  className="erp-btn-primary inline-flex items-center gap-2"
                >
                  <FileText className="w-4 h-4" aria-hidden="true" />
                  <span>Preview & Print Contract</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenDocument({
                      kind: 'PAYSLIP',
                      docRef: `PAY-${emp.code}-202611`,
                      recipientTitle: emp.fullName.replace(' (DEMO)', ''),
                      recipientSubtitle: `${emp.roleTitle} · CNPS ${d?.cnpsNumber || 'CM-300'}`,
                      subjectLine: 'Certified Monthly Pay Statement — November 2026',
                      issueDate: '2026-11-30',
                      validUntilOrPeriod: '01 Nov – 30 Nov 2026',
                      lineItems: [
                        { description: 'Base Monthly Salary', qty: 1, unitPriceXaf: emp.baseSalaryXaf, totalXaf: emp.baseSalaryXaf },
                        { description: 'Operational & Safety Allowance', qty: 1, unitPriceXaf: d?.allowancesXaf || 35000, totalXaf: d?.allowancesXaf || 35000 },
                        { description: `CNPS Employee Contribution (${emp.cnpsRatePct}%)`, qty: 1, unitPriceXaf: -Math.round((emp.baseSalaryXaf * emp.cnpsRatePct) / 100), totalXaf: -Math.round((emp.baseSalaryXaf * emp.cnpsRatePct) / 100) },
                        { description: 'IRPP Tax Withholding', qty: 1, unitPriceXaf: -(d?.irppWithheldXaf || 25000), totalXaf: -(d?.irppWithheldXaf || 25000) },
                      ],
                      notes: 'Net amount disbursed via Cameroon CEMAC bank transfer.',
                    });
                  }}
                  className="erp-btn-secondary inline-flex items-center gap-2"
                >
                  <FileText className="w-4 h-4" aria-hidden="true" />
                  <span>Preview & Print Payslip</span>
                </button>
              </div>
            </div>
          );
        })()}

        {target.kind === 'VEHICLE' && (() => {
          const v = target.vehicle;
          const d = VEHICLE_360_MAP[v.plate];
          return (
            <div className="space-y-5 text-sm">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 erp-panel-muted p-4">
                <div><span className="text-xs text-[#465A69] block">Registration & Model</span><strong>{v.plate} · {v.model}</strong></div>
                <div><span className="text-xs text-[#465A69] block">VIN / Year</span><strong className="tabular-nums">{d?.vin} ({d?.year})</strong></div>
                <div><span className="text-xs text-[#465A69] block">Odometer / Next Service</span><strong className="tabular-nums">{v.odometerKm.toLocaleString()} / {v.nextServiceKm.toLocaleString()} km</strong></div>
                <div><span className="text-xs text-[#465A69] block">Fuel Consumption</span><strong className="tabular-nums">{d?.avgFuelPer100Km} L/100km (Tank {d?.fuelTankLiters}L)</strong></div>
                <div><span className="text-xs text-[#465A69] block">Insurance Policy</span><strong className="tabular-nums">{d?.insurancePolicy}</strong></div>
                <div><span className="text-xs text-[#465A69] block">Technical Inspection Expiry</span><strong className="tabular-nums">{d?.technicalVisitExpiry}</strong></div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="erp-panel p-4 space-y-2">
                  <div className="font-bold text-[#172B3A] inline-flex items-center gap-2">
                    <Bus className="w-4 h-4 text-[#17446B]" aria-hidden="true" />
                    <span>Recent Trip Assignments</span>
                  </div>
                  {(d?.tripHistory || []).map((tr, i) => (
                    <div key={i} className="border border-[#EDF2F6] p-2.5 rounded-[6px] text-xs space-y-0.5">
                      <div className="font-semibold">{tr.date} · {tr.tripCode} ({tr.corridor})</div>
                      <div className="text-[#465A69]">Driver: {tr.driver} · {tr.distanceKm} km · {tr.status}</div>
                    </div>
                  ))}
                </div>

                <div className="erp-panel p-4 space-y-2">
                  <div className="font-bold text-[#172B3A] inline-flex items-center gap-2">
                    <Wrench className="w-4 h-4 text-[#7A4600]" aria-hidden="true" />
                    <span>Workshop & Maintenance History</span>
                  </div>
                  {(d?.maintenanceLogs || []).map((ml, i) => (
                    <div key={i} className="border border-[#EDF2F6] p-2.5 rounded-[6px] text-xs space-y-0.5">
                      <div className="font-semibold">{ml.date} · {ml.woId} — {formatXaf(ml.costXaf, locale)}</div>
                      <div className="text-[#465A69]">{ml.summary}</div>
                      <div className="text-[#176448] font-medium">Release: {ml.clearedBy}</div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="pt-2 border-t border-[#EDF2F6]">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenDocument({
                      kind: 'SAFETY_CERTIFICATE',
                      docRef: `SAF-${v.plate}-2026`,
                      recipientTitle: `Coach ${v.plate} — ${v.model}`,
                      recipientSubtitle: `Home Terminal: ${v.homeBranchId} · VIN: ${d?.vin || ''}`,
                      subjectLine: 'Independent Pre-Departure Roadworthiness & Braking Inspection Certificate',
                      issueDate: '2026-12-03',
                      validUntilOrPeriod: `Inspection valid until ${d?.technicalVisitExpiry || '2027-04-20'}`,
                      metaFields: [
                        { label: 'Safety Status', value: v.safetyStatus.replace(/_/g, ' ') },
                        { label: 'Odometer Reading', value: `${v.odometerKm.toLocaleString()} km` },
                        { label: 'Insurance Policy', value: d?.insurancePolicy || 'Active' },
                        { label: 'Assigned Corridor', value: d?.assignedCorridor || 'National' },
                      ],
                      lineItems: [],
                      notes: 'Issued under dual Maker/Checker separation of duties between Workshop Mechanic and Independent Safety Officer.',
                    });
                  }}
                  className="erp-btn-primary inline-flex items-center gap-2"
                >
                  <FileText className="w-4 h-4" aria-hidden="true" />
                  <span>Preview & Print Safety Certificate</span>
                </button>
              </div>
            </div>
          );
        })()}

        {target.kind === 'SUPPLIER' && (() => {
          const s = target.supplier;
          return (
            <div className="space-y-5 text-sm">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 erp-panel-muted p-4">
                <div><span className="text-xs text-[#465A69] block">Tax NIU</span><strong className="tabular-nums">{s.niu}</strong></div>
                <div><span className="text-xs text-[#465A69] block">Category & City</span><strong>{s.category} · {s.city}</strong></div>
                <div><span className="text-xs text-[#465A69] block">Primary Contact</span><strong>{s.contactPerson} ({s.phone})</strong></div>
                <div><span className="text-xs text-[#465A69] block">Payment Terms</span><strong>{s.paymentTerms}</strong></div>
                <div><span className="text-xs text-[#465A69] block">Vendor Rating</span><strong>{s.rating}</strong></div>
                <div><span className="text-xs text-[#465A69] block">YTD Total Spend</span><strong className="tabular-nums">{formatXaf(s.totalSpendXaf, locale)}</strong></div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="erp-panel p-4 space-y-2">
                  <div className="font-bold text-[#172B3A]">Supplied Parts & Catalog</div>
                  <ul className="list-disc pl-5 text-xs space-y-1 text-[#465A69]">
                    {s.suppliedItems.map((it) => <li key={it}>{it}</li>)}
                  </ul>
                </div>
                <div className="erp-panel p-4 space-y-2">
                  <div className="font-bold text-[#172B3A]">Purchase Order History</div>
                  {s.recentOrders.map((po) => (
                    <div key={po.poNumber} className="border border-[#EDF2F6] p-2.5 rounded-[6px] text-xs flex justify-between">
                      <div>
                        <div className="font-bold tabular-nums">{po.poNumber}</div>
                        <div className="text-[#465A69]">{po.date}</div>
                      </div>
                      <div className="text-right">
                        <div className="font-bold tabular-nums">{formatXaf(po.amountXaf, locale)}</div>
                        <StatusLabel tone={po.status === 'DELIVERED' ? 'success' : 'info'} label={po.status} />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="pt-2 border-t border-[#EDF2F6]">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenDocument({
                      kind: 'PURCHASE_ORDER',
                      docRef: s.recentOrders[0]?.poNumber || 'PO-2026-884',
                      recipientTitle: s.name,
                      recipientSubtitle: `NIU: ${s.niu} · Attn: ${s.contactPerson} (${s.phone})`,
                      subjectLine: `Authorized Fleet Spare Parts Purchase Order — ${s.category}`,
                      issueDate: s.recentOrders[0]?.date || '2026-12-01',
                      validUntilOrPeriod: s.paymentTerms,
                      lineItems: [
                        { description: s.suppliedItems[0] || 'Fleet Consumables Batch', qty: 10, unitPriceXaf: 185000, totalXaf: 1850000 },
                      ],
                      notes: 'Deliver goods to Douala Akwa Central Depot with signed delivery note.',
                    });
                  }}
                  className="erp-btn-primary inline-flex items-center gap-2"
                >
                  <FileText className="w-4 h-4" aria-hidden="true" />
                  <span>Preview & Print Purchase Order</span>
                </button>
              </div>
            </div>
          );
        })()}

        {target.kind === 'CORPORATE' && (() => {
          const c = target.client;
          return (
            <div className="space-y-5 text-sm">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 erp-panel-muted p-4">
                <div><span className="text-xs text-[#465A69] block">Corporate NIU</span><strong className="tabular-nums">{c.niu}</strong></div>
                <div><span className="text-xs text-[#465A69] block">Account Contact</span><strong>{c.contactName} · {c.city}</strong></div>
                <div><span className="text-xs text-[#465A69] block">Pass Tier & Active Passes</span><strong>{c.passTier} ({c.activePasses})</strong></div>
                <div><span className="text-xs text-[#465A69] block">Credit Limit</span><strong className="tabular-nums">{formatXaf(c.creditLimitXaf, locale)}</strong></div>
                <div><span className="text-xs text-[#465A69] block">Current Utilized</span><strong className="tabular-nums">{formatXaf(c.utilizedXaf, locale)}</strong></div>
                <div><span className="text-xs text-[#465A69] block">Loyalty Balance</span><strong className="tabular-nums">{c.loyaltyPoints.toLocaleString()} pts</strong></div>
              </div>

              <div className="erp-panel p-4 space-y-2">
                <div className="font-bold text-[#172B3A]">Quotations & Proforma Invoices</div>
                {c.recentInvoices.map((inv) => (
                  <div key={inv.ref} className="border border-[#EDF2F6] p-3 rounded-[6px] text-xs flex justify-between items-center">
                    <div>
                      <div className="font-bold tabular-nums">{inv.ref}</div>
                      <div className="text-[#465A69]">{inv.date}</div>
                    </div>
                    <div className="text-right">
                      <div className="font-bold tabular-nums">{formatXaf(inv.amountXaf, locale)}</div>
                      <StatusLabel tone={inv.status === 'PAID' ? 'success' : 'info'} label={inv.status.replace(/_/g, ' ')} />
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap gap-3 pt-2 border-t border-[#EDF2F6]">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenDocument({
                      kind: 'QUOTATION',
                      docRef: `QUO-${c.id}-2026`,
                      recipientTitle: c.name,
                      recipientSubtitle: `NIU: ${c.niu} · Attn: ${c.contactName}`,
                      subjectLine: 'Corporate Interurban Travel Passes & Charter Quotation',
                      issueDate: '2026-12-03',
                      validUntilOrPeriod: 'Valid for 30 days',
                      lineItems: [
                        { description: 'VIP Round-Trip Corporate Vouchers (Yaoundé ↔ Douala)', qty: 40, unitPriceXaf: 15000, totalXaf: 600000 },
                      ],
                      notes: 'Includes priority boarding, guaranteed seat lock, and monthly consolidated billing.',
                    });
                  }}
                  className="erp-btn-primary inline-flex items-center gap-2"
                >
                  <FileText className="w-4 h-4" aria-hidden="true" />
                  <span>Preview & Print Quotation</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenDocument({
                      kind: 'PROFORMA_INVOICE',
                      docRef: `PRO-${c.id}-2026`,
                      recipientTitle: c.name,
                      recipientSubtitle: `NIU: ${c.niu} · Attn: ${c.contactName}`,
                      subjectLine: 'Monthly Corporate Travel Pass Allocation — Proforma Invoice',
                      issueDate: '2026-12-01',
                      validUntilOrPeriod: 'Payment Net 15 Days',
                      lineItems: [
                        { description: 'Active Corporate Pass Bundle (VIP Corridor Network)', qty: c.activePasses, unitPriceXaf: 35000, totalXaf: c.activePasses * 35000 },
                      ],
                      notes: 'Settle via CEMAC bank transfer referencing Proforma ID.',
                    });
                  }}
                  className="erp-btn-secondary inline-flex items-center gap-2"
                >
                  <FileText className="w-4 h-4" aria-hidden="true" />
                  <span>Preview & Print Proforma</span>
                </button>
              </div>
            </div>
          );
        })()}

        {target.kind === 'PARCEL' && (() => {
          const p = target.parcel;
          const steps = PARCEL_TIMELINES[p.waybill] || [];
          return (
            <div className="space-y-5 text-sm">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 erp-panel-muted p-4">
                <div><span className="text-xs text-[#465A69] block">Sender</span><strong>{p.senderName} · {maskPhoneForRole(p.senderPhone, roleCode)}</strong></div>
                <div><span className="text-xs text-[#465A69] block">Recipient</span><strong>{p.recipientName} · {maskPhoneForRole(p.recipientPhone, roleCode)}</strong></div>
                <div><span className="text-xs text-[#465A69] block">Route & Fee</span><strong>{p.originBranchId} → {p.destCity} · {formatXaf(p.feeXaf, locale)}</strong></div>
              </div>

              <div className="erp-panel p-4 space-y-3">
                <div className="font-bold text-[#172B3A]">Chain of Custody Timeline</div>
                <ol className="space-y-3">
                  {steps.map((st, idx) => (
                    <li key={idx} className="flex items-start gap-3 text-xs">
                      <span
                        className={`w-3 h-3 rounded-full mt-1 shrink-0 ${
                          st.done ? 'bg-[#176448]' : 'bg-[#D6DFE7]'
                        }`}
                      />
                      <div className="flex-1 flex justify-between gap-2">
                        <div>
                          <div className="font-bold text-[#172B3A]">{st.step}</div>
                          <div className="text-[#465A69]">{st.location}</div>
                        </div>
                        <span className="tabular-nums text-[#465A69] shrink-0">{st.timestamp}</span>
                      </div>
                    </li>
                  ))}
                </ol>
              </div>

              <div className="pt-2 border-t border-[#EDF2F6]">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenDocument({
                      kind: 'PARCEL_WAYBILL',
                      docRef: p.waybill,
                      recipientTitle: `Recipient: ${p.recipientName}`,
                      recipientSubtitle: `Sender: ${p.senderName} · Dest: ${p.destCity}`,
                      subjectLine: `Official Interurban Parcel Waybill (${p.weightKg} kg)`,
                      issueDate: '2026-12-03',
                      validUntilOrPeriod: p.status.replace(/_/g, ' '),
                      lineItems: [
                        { description: `Express Parcel Carriage (${p.originBranchId} → ${p.destCity}, ${p.weightKg} kg)`, qty: 1, unitPriceXaf: p.feeXaf, totalXaf: p.feeXaf },
                      ],
                      notes: 'Recipient must present national ID and QR waybill code at destination counter.',
                    });
                  }}
                  className="erp-btn-primary inline-flex items-center gap-2"
                >
                  <FileText className="w-4 h-4" aria-hidden="true" />
                  <span>Preview & Print Waybill</span>
                </button>
              </div>
            </div>
          );
        })()}

        {target.kind === 'TRIP' && (() => {
          const tr = target.trip;
          const loadPct = Math.round((tr.occupiedSeats.length / Math.max(tr.totalSeats, 1)) * 100);
          const estRevenue = tr.occupiedSeats.length * tr.fareXaf;
          return (
            <div className="space-y-5 text-sm">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 erp-panel-muted p-4">
                <div><span className="text-xs text-[#465A69] block">Trip Code &amp; Corridor</span><strong>{tr.tripCode} · {tr.originCity} → {tr.destCity}</strong></div>
                <div><span className="text-xs text-[#465A69] block">Assigned Coach &amp; Safety</span><strong>{tr.vehiclePlate} · {tr.safetyCleared ? 'Safety Cleared' : 'Safety Hold'}</strong></div>
                <div><span className="text-xs text-[#465A69] block">Departure Crew</span><strong>{tr.driverName.replace(' (DEMO)', '')} / {tr.conductorName.replace(' (DEMO)', '')}</strong></div>
                <div><span className="text-xs text-[#465A69] block">70-Seat Occupancy</span><strong className="tabular-nums">{tr.occupiedSeats.length} / {tr.totalSeats} ({loadPct}%)</strong></div>
                <div><span className="text-xs text-[#465A69] block">Distance &amp; Est. Diesel</span><strong className="tabular-nums">{tr.distanceKm} km · {tr.fuelLitersEst} L</strong></div>
                <div><span className="text-xs text-[#465A69] block">Ticketed Fare Revenue</span><strong className="tabular-nums text-[#17446B]">{formatXaf(estRevenue, locale)}</strong></div>
              </div>

              <div className="erp-panel p-4 space-y-2 text-xs">
                <div className="font-bold text-[#172B3A]">Confirmed Seat Allocations ({tr.occupiedSeats.length} Seats)</div>
                <div className="flex flex-wrap gap-1.5 tabular-nums">
                  {tr.occupiedSeats.map((s) => (
                    <span key={s} className="px-2 py-1 border border-[#D6DFE7] bg-[#F6F8FA] rounded-[4px] font-semibold">
                      Seat {s}
                    </span>
                  ))}
                </div>
              </div>

              <div className="pt-2 border-t border-[#EDF2F6]">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenDocument({
                      kind: 'TRIP_MANIFEST',
                      docRef: `MAN-${tr.tripCode}-2026`,
                      recipientTitle: `${tr.originCity} → ${tr.destCity} (${tr.tripCode})`,
                      recipientSubtitle: `Coach ${tr.vehiclePlate} · Driver: ${tr.driverName.replace(' (DEMO)', '')}`,
                      subjectLine: `Official Departure Manifest & Crew Dispatch Release (${tr.totalSeats}-Seater Coach)`,
                      issueDate: tr.departureIso.slice(0, 10),
                      validUntilOrPeriod: tr.dispatchState.replace(/_/g, ' '),
                      metaFields: [
                        { label: 'Conductor', value: tr.conductorName.replace(' (DEMO)', '') },
                        { label: 'Confirmed Seats', value: `${tr.occupiedSeats.length} / ${tr.totalSeats}` },
                        { label: 'Safety Status', value: tr.safetyCleared ? 'INDEPENDENT RELEASED' : 'SAFETY HOLD' },
                        { label: 'Corridor Distance', value: `${tr.distanceKm} km` },
                      ],
                      lineItems: tr.occupiedSeats.map((seatCode, idx) => ({
                        description: `Boarded Passenger #${idx + 1} — Assigned Seat ${seatCode}`,
                        qty: 1,
                        unitPriceXaf: tr.fareXaf,
                        totalXaf: tr.fareXaf,
                      })),
                      notes: 'Driver & Conductor must retain stamped manifest onboard for highway gendarmerie and terminal gate verification.',
                    });
                  }}
                  className="erp-btn-primary inline-flex items-center gap-2"
                >
                  <FileText className="w-4 h-4" aria-hidden="true" />
                  <span>Preview &amp; Print Trip Manifest</span>
                </button>
              </div>
            </div>
          );
        })()}
      </div>
    </div>
  );
};
