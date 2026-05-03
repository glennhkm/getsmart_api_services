import { z } from "zod";

const contentField = z
  .string({ message: "Konten harus berupa teks" })
  .trim()
  .min(1, { message: "Konten tidak boleh kosong" })
  .max(5000, { message: "Konten maksimal 5000 karakter" });

const commentContentField = z
  .string({ message: "Konten harus berupa teks" })
  .trim()
  .min(1, { message: "Konten tidak boleh kosong" })
  .max(2000, { message: "Konten maksimal 2000 karakter" });

const sortByDiscussion = z
  .enum(["latest", "oldest", "top"], {
    message: "sortBy harus salah satu dari: latest, oldest, top",
  })
  .optional()
  .default("top");

const sortByComment = z
  .enum(["latest", "oldest", "top"], {
    message: "sortBy harus salah satu dari: latest, oldest, top",
  })
  .optional()
  .default("top");

export const createDiscussionSchema = z.object({
  params: z.object({
    courseId: z.uuid("courseId harus berupa UUID yang valid"),
  }),
  body: z.object({
    content: contentField,
    imageUrl: z.url({ message: "imageUrl harus berupa URL yang valid" }).optional(),
    courseModuleId: z
      .uuid("courseModuleId harus berupa UUID yang valid")
      .optional(),
  }),
});

export const listDiscussionsSchema = z.object({
  params: z.object({
    courseId: z.uuid("courseId harus berupa UUID yang valid"),
  }),
  query: z.object({
    page: z.string().regex(/^\d+$/, "Page harus berupa angka").optional().default("1"),
    limit: z.string().regex(/^\d+$/, "Limit harus berupa angka").optional().default("10"),
    search: z.string().optional(),
    courseModuleId: z
      .uuid("courseModuleId harus berupa UUID yang valid")
      .optional(),
    sortBy: sortByDiscussion,
  }),
});

export const discussionIdSchema = z.object({
  params: z.object({
    id: z.uuid("Discussion ID harus berupa UUID yang valid"),
  }),
});

export const updateDiscussionSchema = z.object({
  params: z.object({
    id: z.uuid("Discussion ID harus berupa UUID yang valid"),
  }),
  body: z
    .object({
      content: contentField.optional(),
      imageUrl: z
        .url({ message: "imageUrl harus berupa URL yang valid" })
        .nullish(),
      courseModuleId: z
        .uuid("courseModuleId harus berupa UUID yang valid")
        .nullish(),
    })
    .superRefine((data, ctx) => {
      if (
        data.content === undefined &&
        data.imageUrl === undefined &&
        data.courseModuleId === undefined
      ) {
        ctx.addIssue({
          code: "custom",
          message: "Minimal satu field harus diisi untuk update diskusi",
        });
      }
    }),
});

export const createCommentSchema = z.object({
  params: z.object({
    id: z.uuid("Discussion ID harus berupa UUID yang valid"),
  }),
  body: z.object({
    content: commentContentField,
    parentCommentId: z
      .uuid("parentCommentId harus berupa UUID yang valid")
      .optional(),
  }),
});

export const listCommentsSchema = z.object({
  params: z.object({
    id: z.uuid("Discussion ID harus berupa UUID yang valid"),
  }),
  query: z.object({
    page: z.string().regex(/^\d+$/, "Page harus berupa angka").optional().default("1"),
    limit: z.string().regex(/^\d+$/, "Limit harus berupa angka").optional().default("10"),
    parentCommentId: z
      .uuid("parentCommentId harus berupa UUID yang valid")
      .optional(),
    sortBy: sortByComment,
  }),
});

export const commentIdSchema = z.object({
  params: z.object({
    commentId: z.uuid("Comment ID harus berupa UUID yang valid"),
  }),
});

export const updateCommentSchema = z.object({
  params: z.object({
    commentId: z.uuid("Comment ID harus berupa UUID yang valid"),
  }),
  body: z.object({
    content: commentContentField,
  }),
});
