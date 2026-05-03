import { z } from "zod";
import { ModuleTypeEnum } from "../types/enums";

export const createCourseModulesSchema = z.object({
  params: z.object({
    courseId: z.uuid("courseId harus berupa UUID yang valid"),
  }),
  body: z.object({
    order: z.int({ message: "Order harus berupa bilangan bulat" }).min(1, { message: "Order minimal 1" }),
    type: z.enum(Object.values(ModuleTypeEnum) as [ModuleTypeEnum, ...ModuleTypeEnum[]], {
      message: "Type harus berupa SUBJECT atau DIAGNOSTIC_TEST",
    }),
    subjectId: z.uuid("subjectId harus berupa UUID yang valid").optional(),
    diagnosticTestId: z.uuid("diagnosticTestId harus berupa UUID yang valid").optional(),
    deadline: z.iso.datetime({ message: "Deadline harus berupa ISO datetime yang valid (contoh: 2026-05-01T00:00:00Z)" }).optional(),
  })
    .superRefine((data, ctx) => {
      if (data.type === ModuleTypeEnum.SUBJECT && !data.subjectId) {
        ctx.addIssue({
          code: "custom",
          message: "subjectId wajib diisi jika type adalah SUBJECT",
          path: ["subjectId"],
        });
      }
      if (data.type === ModuleTypeEnum.DIAGNOSTIC_TEST && !data.diagnosticTestId) {
        ctx.addIssue({
          code: "custom",
          message: "diagnosticTestId wajib diisi jika type adalah DIAGNOSTIC_TEST",
          path: ["diagnosticTestId"],
        });
      }
    })
});

export const courseModulesByCourseSchema = z.object({
  params: z.object({
    courseId: z.uuid("courseId harus berupa UUID yang valid"),
  }),
});

export const courseModuleIdSchema = z.object({
  params: z.object({
    id: z.uuid("Module ID harus berupa UUID yang valid"),
  }),
});

export const updateCourseModuleSchema = z.object({
  params: z.object({
    id: z.uuid("Module ID harus berupa UUID yang valid"),
  }),
  body: z
    .object({
      order: z.int({ message: "Order harus berupa bilangan bulat" }).min(1, { message: "Order minimal 1" }).optional(),
      deadline: z.iso.datetime({ message: "Deadline harus berupa ISO datetime yang valid" }).nullish(),
    })
    .superRefine((data, ctx) => {
      if (data.order === undefined && data.deadline === undefined) {
        ctx.addIssue({
          code: "custom",
          message: "Minimal satu field (order atau deadline) harus diisi",
        });
      }
    }),
});

const reorderModuleItemSchema = z.object({
  id: z.uuid("Module ID harus berupa UUID yang valid"),
  order: z.int({ message: "Order harus berupa bilangan bulat" }).min(1, { message: "Order minimal 1" }),
});

export const reorderCourseModulesSchema = z.object({
  params: z.object({
    courseId: z.uuid("courseId harus berupa UUID yang valid"),
  }),
  body: z.object({
    modules: z
      .array(reorderModuleItemSchema)
      .min(1, { message: "Minimal 1 modul harus disertakan" }),
  }),
});