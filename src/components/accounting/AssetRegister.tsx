export {
  FixedAssetRegister as AssetRegister,
  FixedAssetRegister as default,
  buildAssetMonthlySchedule,
  computeMonthlyDepreciationCharge,
} from './FixedAssetRegister';

export type {
  DepreciationMethod,
  DepreciationRunRecord,
  FixedAssetRegisterProps as AssetRegisterProps,
  MonthlyScheduleRow,
} from './FixedAssetRegister';
