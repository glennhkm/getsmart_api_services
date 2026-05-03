import { z } from "zod";

export const courseModuleIdParamSchema = z.object({
  params: z.object({
    courseModuleId: z.uuid("courseModuleId harus berupa UUID yang valid"),
  }),
});

export const courseIdParamSchema = z.object({
  params: z.object({
    courseId: z.uuid("courseId harus berupa UUID yang valid"),
  }),
});

export const elkpdGradeListSchema = z.object({
  params: z.object({
    courseModuleId: z.uuid("courseModuleId harus berupa UUID yang valid"),
  }),
});

export const gradeELKPDSchema = z.object({
  params: z.object({
    courseModuleId: z.uuid("courseModuleId harus berupa UUID yang valid"),
    eLKPDId: z.uuid("eLKPDId harus berupa UUID yang valid"),
    studentId: z.uuid("studentId harus berupa UUID yang valid"),
  }),
  body: z.object({
    score: z
      .number({ message: "score harus berupa angka" })
      .min(0, "score minimal 0")
      .max(100, "score maksimal 100"),
    teacherNote: z
      .string()
      .trim()
      .max(2000, "teacherNote maksimal 2000 karakter")
      .optional(),
  }),
});

export const resetELKPDGradeSchema = z.object({
  params: z.object({
    courseModuleId: z.uuid("courseModuleId harus berupa UUID yang valid"),
    eLKPDId: z.uuid("eLKPDId harus berupa UUID yang valid"),
    studentId: z.uuid("studentId harus berupa UUID yang valid"),
  }),
});

export const startTestAttemptSchema = z.object({
  params: z.object({
    courseModuleId: z.uuid("courseModuleId harus berupa UUID yang valid"),
  }),
});

export const submitTestAttemptSchema = z.object({
  params: z.object({
    courseModuleId: z.uuid("courseModuleId harus berupa UUID yang valid"),
    attemptId: z.uuid("attemptId harus berupa UUID yang valid"),
  }),
  body: z.object({
    answers: z
      .array(
        z.object({
          testQuestionId: z.uuid("testQuestionId harus berupa UUID yang valid"),
          selectedOptionId: z
            .uuid("selectedOptionId harus berupa UUID yang valid")
            .nullable(),
        }),
      )
      .min(1, "answers tidak boleh kosong")
      .superRefine((arr, ctx) => {
        const ids = arr.map((a) => a.testQuestionId);
        if (new Set(ids).size !== ids.length) {
          ctx.addIssue({
            code: "custom",
            message: "testQuestionId tidak boleh duplikat dalam satu submission",
          });
        }
      }),
  }),
});
