import { PaginationMeta } from "./pagination.types";

export interface CreateCourseInput {
  courseName: string;
  totalStudentLimit?: number;
  schoolYear?: string;
}

export interface UpdateCourseInput {
  courseName?: string;
}

export interface PaginatedCoursesResult {
  courses: any[];
  pagination: PaginationMeta;
}
