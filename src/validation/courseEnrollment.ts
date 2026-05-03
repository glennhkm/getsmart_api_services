import { z } from "zod";
import { paginationQuery } from "./pagination";

const uuidParam = (name: string) =>
  z.string().uuid(`${name} harus berupa UUID yang valid`);

export const enrollCourseSchema = z.object({
  body: z.object({
    courseCode: z.string("courseCode harus valid"),
  }),
});

export const kickStudentSchema = z.object({
  params: z.object({
    courseId: uuidParam("Course ID"),
    studentId: uuidParam("Student ID"),
  }),
});

export const unenrollCourseSchema = z.object({
  params: z.object({ courseId: uuidParam("Course ID") }),
});

export const enrollmentsByCourseSchema = z.object({
  params: z.object({ courseId: uuidParam("Course ID") }),
  query: paginationQuery,
});

export const paginationQuerySchema = z.object({
  query: paginationQuery,
});
