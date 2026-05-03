import { PaginationMeta } from "./pagination.types";

export interface EnrollCourseInput {
  courseCode: string;
}
export interface PaginatedEnrollmentsResult {
  enrollments: any[];
  pagination: PaginationMeta;
}