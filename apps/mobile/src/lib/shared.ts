// Re-export pure-JS business logic from packages/shared so web and mobile
// stay 100% consistent with zero duplicated code.
export {
  formatShowDate,
  formatShowDateLong,
  formatScheduleTime,
  formatShowTime,
  showBookingStatus,
} from "../../../../packages/shared/src/showSchedule.js";

export {
  SRV_SEAT_LAYOUT,
  getRowSeats,
  compareSeats,
  sortSeats,
  makeShowSlotKey,
} from "../../../../packages/shared/src/seatBlocks.js";

export { toPaise, formatInrFromPaise } from "../../../../packages/shared/src/revenue.js";
