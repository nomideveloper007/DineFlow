import type {
  AnalyticsDatePreset,
  AnalyticsDateRangeResolved,
  AnalyticsKpiComparison,
  AnalyticsKpiMetrics,
} from "./analytics.types";

function getLocalDateParts(date: Date, timeZone: string): { year: number; month: number; day: number } {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  const parts = formatter.formatToParts(date);
  const year = Number(parts.find((p) => p.type === "year")?.value ?? "1970");
  const month = Number(parts.find((p) => p.type === "month")?.value ?? "1");
  const day = Number(parts.find((p) => p.type === "day")?.value ?? "1");
  return { year, month, day };
}

function formatYmd(year: number, month: number, day: number): string {
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function addDaysYmd(ymd: string, deltaDays: number): string {
  const [y = 1970, m = 1, d = 1] = ymd.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return formatYmd(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
}

/**
 * Converts a local calendar date (YYYY-MM-DD at 00:00:00) in an IANA timezone to a UTC Date.
 */
export function zonedStartOfDayToUtc(ymd: string, timeZone: string): Date {
  const [y = 1970, m = 1, d = 1] = ymd.split("-").map(Number);
  const utcGuess = new Date(Date.UTC(y, m - 1, d, 0, 0, 0));

  const tzDate = new Date(utcGuess.toLocaleString("en-US", { timeZone }));
  const utcDate = new Date(utcGuess.toLocaleString("en-US", { timeZone: "UTC" }));
  const offsetMs = tzDate.getTime() - utcDate.getTime();
  return new Date(utcGuess.getTime() - offsetMs);
}

export function resolveAnalyticsDateRange(input: {
  preset: AnalyticsDatePreset;
  timezone: string;
  customStartDate?: string | null | undefined;
  customEndDate?: string | null | undefined;
  now?: Date | undefined;
}): AnalyticsDateRangeResolved {
  const now = input.now ?? new Date();
  let timezone = input.timezone || "UTC";
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: timezone }).format(now);
  } catch {
    timezone = "UTC";
  }

  const todayParts = getLocalDateParts(now, timezone);
  const todayYmd = formatYmd(todayParts.year, todayParts.month, todayParts.day);

  let startDateLocal: string;
  let endDateLocal: string;

  switch (input.preset) {
    case "today":
      startDateLocal = todayYmd;
      endDateLocal = todayYmd;
      break;
    case "yesterday": {
      const yest = addDaysYmd(todayYmd, -1);
      startDateLocal = yest;
      endDateLocal = yest;
      break;
    }
    case "last_7_days":
      startDateLocal = addDaysYmd(todayYmd, -6);
      endDateLocal = todayYmd;
      break;
    case "last_30_days":
      startDateLocal = addDaysYmd(todayYmd, -29);
      endDateLocal = todayYmd;
      break;
    case "this_month":
      startDateLocal = formatYmd(todayParts.year, todayParts.month, 1);
      endDateLocal = todayYmd;
      break;
    case "previous_month": {
      const firstOfThisMonth = new Date(Date.UTC(todayParts.year, todayParts.month - 1, 1));
      const lastOfPrevMonth = new Date(firstOfThisMonth.getTime() - 86_400_000);
      startDateLocal = formatYmd(
        lastOfPrevMonth.getUTCFullYear(),
        lastOfPrevMonth.getUTCMonth() + 1,
        1,
      );
      endDateLocal = formatYmd(
        lastOfPrevMonth.getUTCFullYear(),
        lastOfPrevMonth.getUTCMonth() + 1,
        lastOfPrevMonth.getUTCDate(),
      );
      break;
    }
    case "custom":
      startDateLocal = input.customStartDate || todayYmd;
      endDateLocal = input.customEndDate || todayYmd;
      break;
  }

  const endExclusiveYmd = addDaysYmd(endDateLocal, 1);
  const startAt = zonedStartOfDayToUtc(startDateLocal, timezone);
  const endAt = zonedStartOfDayToUtc(endExclusiveYmd, timezone);

  const durationMs = Math.max(86_400_000, endAt.getTime() - startAt.getTime());
  const prevEndAt = startAt;
  const prevStartAt = new Date(prevEndAt.getTime() - durationMs);

  return {
    preset: input.preset,
    timezone,
    startDateLocal,
    endDateLocal,
    startAtIso: startAt.toISOString(),
    endAtIso: endAt.toISOString(),
    prevStartAtIso: prevStartAt.toISOString(),
    prevEndAtIso: prevEndAt.toISOString(),
  };
}

export function computeDeltaPct(current: number, previous: number): number | null {
  if (previous === 0) {
    return current === 0 ? 0 : null;
  }
  return Number((((current - previous) / previous) * 100).toFixed(1));
}

export function computeAnalyticsComparison(
  current: AnalyticsKpiMetrics,
  previous: Pick<
    AnalyticsKpiMetrics,
    | "totalSales"
    | "totalOrders"
    | "averageOrderValue"
    | "paidPaymentsAmount"
    | "refundedAmount"
    | "cancelledOrders"
  >,
): AnalyticsKpiComparison {
  return {
    totalSalesDeltaPct: computeDeltaPct(current.totalSales, previous.totalSales),
    totalOrdersDeltaPct: computeDeltaPct(current.totalOrders, previous.totalOrders),
    averageOrderValueDeltaPct: computeDeltaPct(
      current.averageOrderValue,
      previous.averageOrderValue,
    ),
    paidPaymentsDeltaPct: computeDeltaPct(
      current.paidPaymentsAmount,
      previous.paidPaymentsAmount,
    ),
    refundedAmountDeltaPct: computeDeltaPct(current.refundedAmount, previous.refundedAmount),
    cancelledOrdersDeltaPct: computeDeltaPct(current.cancelledOrders, previous.cancelledOrders),
  };
}

/**
 * Escapes CSV cell values and neutralizes spreadsheet formula injection (=, +, -, @, \t, \r).
 */
export function escapeCsvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return '""';
  let str = String(value);
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  return `"${str.replace(/"/g, '""')}"`;
}

export function buildCsvDocument(headers: string[], rows: (string | number | null | undefined)[][]): string {
  const lines = [headers.map(escapeCsvCell).join(",")];
  for (const row of rows) {
    lines.push(row.map(escapeCsvCell).join(","));
  }
  return lines.join("\r\n");
}
