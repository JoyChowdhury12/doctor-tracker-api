import type { SortOrder } from 'mongoose';

export interface PageMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPrevPage: boolean;
}

export function pageMeta(page: number, limit: number, total: number): PageMeta {
  const totalPages = Math.max(1, Math.ceil(total / limit));
  return { page, limit, total, totalPages, hasNextPage: page < totalPages, hasPrevPage: page > 1 };
}

export type SortKey = 'newest' | 'oldest' | 'name_asc' | 'name_desc';

/** Every sort ends with _id so pagination is stable when values tie. */
export function sortSpec(sort: SortKey, dateField: string): Record<string, SortOrder> {
  switch (sort) {
    case 'oldest':
      return { [dateField]: 1, _id: 1 };
    case 'name_asc':
      return { name: 1, _id: 1 };
    case 'name_desc':
      return { name: -1, _id: -1 };
    case 'newest':
    default:
      return { [dateField]: -1, _id: -1 };
  }
}

/** Inclusive date range; `to` covers the whole day. */
export function dateRange(from?: Date, to?: Date) {
  if (!from && !to) return undefined;
  const range: { $gte?: Date; $lte?: Date } = {};
  if (from) range.$gte = from;
  if (to) {
    const end = new Date(to);
    end.setUTCHours(23, 59, 59, 999);
    range.$lte = end;
  }
  return range;
}
