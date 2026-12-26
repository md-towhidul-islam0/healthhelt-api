import type { Document, Filter, Sort } from "mongodb";
import { alldoctordata } from "./doctor.model.js";

export class DoctorSearchError extends Error {
  statusCode: number;

  constructor(message: string, statusCode = 400) {
    super(message);
    this.statusCode = statusCode;
  }
}

export interface DoctorSearchQuery {
  department?: string;
  minFee?: number;
  maxFee?: number;
  location?: string;
  search?: string;
  sort?: string;
  order?: string;
  page?: number;
  limit?: number;
}

export interface DoctorSearchResult {
  doctors: Record<string, unknown>[];
  pagination: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
    hasNextPage: boolean;
    hasPrevPage: boolean;
  };
  filters: {
    department: string | null;
    minFee: number | null;
    maxFee: number | null;
    location: string | null;
    search: string | null;
  };
  sort: string;
}

const MAX_LIMIT = 50;
const DEFAULT_LIMIT = 12;
const DEFAULT_SORT = "popular";

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function pickString(value: unknown): string {
  if (Array.isArray(value)) return pickString(value[0]);
  return typeof value === "string" ? value.trim() : "";
}

function parseOptionalNumber(
  value: unknown,
  fieldName: string
): number | undefined {
  const raw = pickString(value);
  if (!raw) return undefined;
  const num = Number(raw);
  if (!Number.isFinite(num)) {
    throw new DoctorSearchError(`${fieldName} must be a valid number.`, 400);
  }
  return num;
}

function parsePositiveInt(
  value: unknown,
  fieldName: string,
  fallback: number,
  max?: number
): number {
  const num = parseOptionalNumber(value, fieldName);
  if (num === undefined) return fallback;
  if (!Number.isInteger(num) || num < 1) {
    throw new DoctorSearchError(`${fieldName} must be a positive integer.`, 400);
  }
  return max ? Math.min(num, max) : num;
}

function resolveSort(
  sortValue: string,
  orderValue: string
): { name: string; spec: Sort } {
  const raw = sortValue.toLowerCase();
  const order = orderValue.toLowerCase();

  const aliases: Record<string, string> = {
    popular: "popular",
    searchcount: "popular",
    searchcount_desc: "popular",
    fee: order === "desc" ? "fee_desc" : "fee_asc",
    consultationfee: order === "desc" ? "fee_desc" : "fee_asc",
    fee_asc: "fee_asc",
    min_fee: "fee_asc",
    fee_desc: "fee_desc",
    max_fee: "fee_desc",
    rating: order === "asc" ? "rating_asc" : "rating_desc",
    rating_asc: "rating_asc",
    rating_desc: "rating_desc",
    experience: order === "asc" ? "experience_asc" : "experience_desc",
    experience_asc: "experience_asc",
    experience_desc: "experience_desc",
    name: order === "desc" ? "name_desc" : "name_asc",
    name_asc: "name_asc",
    name_desc: "name_desc",
    newest: "newest",
    latest: "newest",
  };

  const resolved = aliases[raw || DEFAULT_SORT] ?? DEFAULT_SORT;
  const specs: Record<string, Sort> = {
    popular: { searchCount: -1, name: 1 },
    fee_asc: { consultationFee: 1, name: 1 },
    fee_desc: { consultationFee: -1, name: 1 },
    rating_asc: { averageRating: 1, rating: 1, name: 1 },
    rating_desc: { averageRating: -1, rating: -1, totalReviews: -1, name: 1 },
    experience_asc: { experienceYears: 1, name: 1 },
    experience_desc: { experienceYears: -1, name: 1 },
    name_asc: { name: 1 },
    name_desc: { name: -1 },
    newest: { createdAt: -1, _id: -1 },
  };

  return { name: resolved, spec: specs[resolved] ?? specs[DEFAULT_SORT] };
}

export function parseDoctorSearchQuery(
  query: Record<string, unknown>
): DoctorSearchQuery {
  const department = pickString(
    query.department ??
      query.specialty ??
      query.specialtySlug ??
      query.departmentSlug ??
      query.dept
  );
  const minFee = parseOptionalNumber(
    query.minFee ?? query.min_fee ?? query.feeMin ?? query.minConsultationFee,
    "minFee"
  );
  const maxFee = parseOptionalNumber(
    query.maxFee ?? query.max_fee ?? query.feeMax ?? query.maxConsultationFee,
    "maxFee"
  );
  if (minFee !== undefined && maxFee !== undefined && minFee > maxFee) {
    throw new DoctorSearchError("minFee cannot be greater than maxFee.", 400);
  }

  const location = pickString(
    query.location ??
      query.workingArea ??
      query.area ??
      query.district ??
      query.division ??
      query.city
  );
  const search = pickString(query.q ?? query.search ?? query.query ?? query.keyword);
  const sort = pickString(query.sort ?? query.sortBy ?? "");
  const order = pickString(query.order);
  const page = parsePositiveInt(query.page, "page", 1);
  const limit = parsePositiveInt(
    query.limit ?? query.pageSize ?? query.perPage,
    "limit",
    DEFAULT_LIMIT,
    MAX_LIMIT
  );

  return {
    department: department || undefined,
    minFee,
    maxFee,
    location: location || undefined,
    search: search || undefined,
    sort: sort || undefined,
    order: order || undefined,
    page,
    limit,
  };
}

export async function searchDoctors(
  query: Record<string, unknown>
): Promise<DoctorSearchResult> {
  const params = parseDoctorSearchQuery(query);
  const page = params.page ?? 1;
  const limit = params.limit ?? DEFAULT_LIMIT;
  const skip = (page - 1) * limit;

  const conditions: Filter<Document>[] = [];

  if (params.department) {
    const regex = new RegExp(escapeRegExp(params.department), "i");
    const departmentSlug = params.department
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
    conditions.push({
      $or: [
        ...(departmentSlug ? [{ specialtySlug: departmentSlug }] : []),
        { specialtySlug: regex },
        { specialty: regex },
        { specialtyName: regex },
        { department: regex },
        { departmentName: regex },
        { departmentSlug: regex },
      ],
    });
  }

  if (params.minFee !== undefined || params.maxFee !== undefined) {
    const feeFilter: Record<string, number> = {};
    if (params.minFee !== undefined) feeFilter.$gte = params.minFee;
    if (params.maxFee !== undefined) feeFilter.$lte = params.maxFee;
    conditions.push({
      $or: [{ consultationFee: feeFilter }, { fee: feeFilter }],
    });
  }

  if (params.location) {
    const regex = new RegExp(escapeRegExp(params.location), "i");
    conditions.push({
      $or: [
        { workingArea: regex },
        { workplace: regex },
        { location: regex },
        { address: regex },
        { clinicAddress: regex },
        { district: regex },
        { division: regex },
        { area: regex },
        { city: regex },
      ],
    });
  }

  if (params.search) {
    const regex = new RegExp(escapeRegExp(params.search), "i");
    conditions.push({
      $or: [
        { name: regex },
        { qualifications: regex },
        { bio: regex },
        { specialty: regex },
        { specialtyName: regex },
        { specialtySlug: regex },
        { department: regex },
        { workplace: regex },
        { workingArea: regex },
      ],
    });
  }

  const filter: Filter<Document> =
    conditions.length > 0 ? { $and: conditions } : {};

  const { name: sortName, spec: sortSpec } = resolveSort(
    params.sort ?? "",
    params.order ?? ""
  );

  const [doctors, total] = await Promise.all([
    alldoctordata
      .find(filter)
      .sort(sortSpec)
      .skip(skip)
      .limit(limit)
      .toArray(),
    alldoctordata.countDocuments(filter),
  ]);

  const totalPages = total === 0 ? 0 : Math.ceil(total / limit);

  return {
    doctors: doctors.map((doctor) => ({
      ...doctor,
      id: doctor._id.toString(),
    })),
    pagination: {
      total,
      page,
      limit,
      totalPages,
      hasNextPage: page < totalPages,
      hasPrevPage: page > 1,
    },
    filters: {
      department: params.department ?? null,
      minFee: params.minFee ?? null,
      maxFee: params.maxFee ?? null,
      location: params.location ?? null,
      search: params.search ?? null,
    },
    sort: sortName,
  };
}

const alldoctor = async () => {
  const doctors = await alldoctordata.find().toArray();
  return doctors;
};

export default { alldoctor, searchDoctors, parseDoctorSearchQuery };
