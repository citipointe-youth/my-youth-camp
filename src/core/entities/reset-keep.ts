import type { ID, ISODateString } from '../types/common';
import type { AccommodationKind } from '../types/enums';

/**
 * L7.7 (EST Q-7): one person's manual work saved by a Full reset, put back by the next Form
 * import that creates the same person (first name, last name, mobile: the `allocation_overrides`
 * keys and matching rule). Consumed when put back. New Year clears the table.
 */
export interface ResetKeep {
  id: ID;
  firstNameKey: string;
  lastNameKey: string;
  /** Mobile digits; '' when the person had no mobile. */
  mobileKey: string;
  accommodationOverride: AccommodationKind | null;
  amountPaidOverride: number | null;
  refundAmount: number | null;
  refundedAt: ISODateString | null;
  cancelled: boolean;
  cancelledAt: ISODateString | null;
  createdAt: ISODateString;
}
