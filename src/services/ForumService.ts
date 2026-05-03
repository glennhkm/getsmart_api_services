import { Op, ProjectionAlias, WhereOptions } from "sequelize";
import { sequelize } from "../config/database";
import {
  Course,
  CourseEnrollment,
  CourseModule,
  ForumComment,
  ForumDiscussion,
  ForumLike,
  Student,
  Teacher,
  User,
} from "../models";
import {
  CreateCommentInput,
  CreateDiscussionInput,
  ListCommentsQuery,
  ListDiscussionsQuery,
  PaginatedCommentsResult,
  PaginatedDiscussionsResult,
  ToggleLikeResult,
  UpdateCommentInput,
  UpdateDiscussionInput,
} from "../types/forum.types";
import { NotificationTypeEnum, SystemRoleEnum } from "../types/enums";
import { assertCourseMembership, buildPagination } from "../utils/helpers";
import NotificationService from "./NotificationService";

const authorIncludes = [
  {
    model: User,
    as: "author",
    attributes: ["id", "email"],
    include: [
      { model: Student, as: "student", attributes: ["id", "fullName"] },
      { model: Teacher, as: "teacher", attributes: ["id", "fullName"] },
    ],
  },
];

const discussionIncludes = [
  ...authorIncludes,
  {
    model: CourseModule,
    as: "courseModule",
    attributes: ["id", "order", "type"],
    required: false,
  },
];

const discussionCountAttributes: { include: ProjectionAlias[] } = {
  include: [
    [
      sequelize.literal(
        `(SELECT COUNT(*) FROM "forumLikes" WHERE "forumLikes"."discussionId" = "ForumDiscussion"."id")`,
      ),
      "totalLikes",
    ],
    [
      sequelize.literal(
        `(SELECT COUNT(*) FROM "forumComments" WHERE "forumComments"."discussionId" = "ForumDiscussion"."id")`,
      ),
      "totalComments",
    ],
  ],
};

const commentCountAttributes: { include: ProjectionAlias[] } = {
  include: [
    [
      sequelize.literal(
        `(SELECT COUNT(*) FROM "forumLikes" WHERE "forumLikes"."commentId" = "ForumComment"."id")`,
      ),
      "totalLikes",
    ],
    [
      sequelize.literal(
        `(SELECT COUNT(*) FROM "forumComments" AS "replies" WHERE "replies"."parentCommentId" = "ForumComment"."id")`,
      ),
      "totalReplies",
    ],
  ],
};

class ForumService {

  public createDiscussion = async (
    courseId: string,
    userId: string,
    role: SystemRoleEnum,
    input: CreateDiscussionInput,
  ) => {
    await assertCourseMembership(courseId, userId, role);

    if (input.courseModuleId) {
      const module = await CourseModule.findOne({
        where: { id: input.courseModuleId, courseId },
        attributes: ["id"],
      });
      if (!module) {
        throw { status: 400, message: "Modul tidak ditemukan di kelas ini" };
      }
    }

    const discussion = await ForumDiscussion.create({
      courseId,
      authorUserId: userId,
      courseModuleId: input.courseModuleId ?? null,
      content: input.content.trim(),
      imageUrl: input.imageUrl ?? null,
    });

    this.notifyNewDiscussion(discussion.id, courseId, userId).catch(() => {});

    return await this.findDiscussionWithDetails(discussion.id, userId);
  };

  public listDiscussions = async (
    courseId: string,
    userId: string,
    role: SystemRoleEnum,
    query: ListDiscussionsQuery,
  ): Promise<PaginatedDiscussionsResult> => {
    await assertCourseMembership(courseId, userId, role);

    const offset = (query.page - 1) * query.limit;

    const where: WhereOptions = { courseId };
    if (query.courseModuleId) (where as any).courseModuleId = query.courseModuleId;
    if (query.search) {
      (where as any).content = { [Op.iLike]: `%${query.search}%` };
    }

    const order: any[] =
      query.sortBy === "top"
        ? [
            [sequelize.literal(`"totalLikes"`), "DESC"],
            ["createdAt", "DESC"],
          ]
        : query.sortBy === "oldest"
          ? [["createdAt", "ASC"]]
          : [["createdAt", "DESC"]];

    const { rows, count } = await ForumDiscussion.findAndCountAll({
      where,
      attributes: {
        include: [
          ...discussionCountAttributes.include,
          [
            sequelize.literal(
              `(SELECT COUNT(*) > 0 FROM "forumLikes" WHERE "forumLikes"."discussionId" = "ForumDiscussion"."id" AND "forumLikes"."userId" = '${userId}')`,
            ),
            "isLiked",
          ],
        ],
      },
      include: discussionIncludes,
      limit: query.limit,
      offset,
      order,
      distinct: true,
      subQuery: false,
    });

    return {
      discussions: rows,
      pagination: buildPagination(query.page, query.limit, count),
    };
  };

  public getDiscussionById = async (
    id: string,
    userId: string,
    role: SystemRoleEnum,
  ) => {
    const discussion = await this.findDiscussionWithDetails(id, userId);
    await assertCourseMembership(discussion.courseId, userId, role);
    return discussion;
  };

  public updateDiscussion = async (
    id: string,
    userId: string,
    role: SystemRoleEnum,
    input: UpdateDiscussionInput,
  ) => {
    const discussion = await ForumDiscussion.findByPk(id);
    if (!discussion) {
      throw { status: 404, message: "Diskusi tidak ditemukan" };
    }

    if (discussion.authorUserId !== userId && role !== SystemRoleEnum.ADMIN) {
      throw { status: 403, message: "Anda tidak memiliki akses untuk mengubah diskusi ini" };
    }

    if (input.courseModuleId !== undefined && input.courseModuleId !== null) {
      const module = await CourseModule.findOne({
        where: { id: input.courseModuleId, courseId: discussion.courseId },
        attributes: ["id"],
      });
      if (!module) {
        throw { status: 400, message: "Modul tidak ditemukan di kelas ini" };
      }
    }

    const updates: Partial<{
      content: string;
      imageUrl: string | null;
      courseModuleId: string | null;
      isEdited: boolean;
    }> = { isEdited: true };

    if (input.content !== undefined) updates.content = input.content.trim();
    if (input.imageUrl !== undefined) updates.imageUrl = input.imageUrl;
    if (input.courseModuleId !== undefined) updates.courseModuleId = input.courseModuleId;

    await discussion.update(updates);

    return await this.findDiscussionWithDetails(id, userId);
  };

  public deleteDiscussion = async (
    id: string,
    userId: string,
    role: SystemRoleEnum,
  ): Promise<void> => {
    const discussion = await ForumDiscussion.findByPk(id, {
      attributes: ["id", "authorUserId", "courseId"],
    });
    if (!discussion) {
      throw { status: 404, message: "Diskusi tidak ditemukan" };
    }

    const isAuthor = discussion.authorUserId === userId;
    const isAdmin = role === SystemRoleEnum.ADMIN;
    let isCourseTeacher = false;

    if (!isAuthor && !isAdmin && role === SystemRoleEnum.TEACHER) {
      const teacher = await Teacher.findOne({ where: { userId }, attributes: ["id"] });
      if (teacher) {
        const course = await Course.findByPk(discussion.courseId, {
          attributes: ["teacherId"],
        });
        isCourseTeacher = !!course && course.teacherId === teacher.id;
      }
    }

    if (!isAuthor && !isAdmin && !isCourseTeacher) {
      throw { status: 403, message: "Anda tidak memiliki akses untuk menghapus diskusi ini" };
    }

    await discussion.destroy();
  };

  public toggleDiscussionLike = async (
    discussionId: string,
    userId: string,
    role: SystemRoleEnum,
  ): Promise<ToggleLikeResult> => {
    const discussion = await ForumDiscussion.findByPk(discussionId, {
      attributes: ["id", "courseId"],
    });
    if (!discussion) {
      throw { status: 404, message: "Diskusi tidak ditemukan" };
    }
    await assertCourseMembership(discussion.courseId, userId, role);

    const existing = await ForumLike.findOne({
      where: { userId, discussionId },
    });

    if (existing) {
      await existing.destroy();
    } else {
      await ForumLike.create({ userId, discussionId });
    }

    const totalLikes = await ForumLike.count({ where: { discussionId } });
    return { liked: !existing, totalLikes };
  };

  // ====================================================================
  // COMMENT
  // ====================================================================

  public createComment = async (
    discussionId: string,
    userId: string,
    role: SystemRoleEnum,
    input: CreateCommentInput,
  ) => {
    const discussion = await ForumDiscussion.findByPk(discussionId, {
      attributes: ["id", "courseId", "authorUserId", "content"],
    });
    if (!discussion) {
      throw { status: 404, message: "Diskusi tidak ditemukan" };
    }
    await assertCourseMembership(discussion.courseId, userId, role);

    let parentComment: ForumComment | null = null;
    if (input.parentCommentId) {
      parentComment = await ForumComment.findOne({
        where: { id: input.parentCommentId, discussionId },
      });
      if (!parentComment) {
        throw { status: 400, message: "Komentar induk tidak ditemukan di diskusi ini" };
      }
    }

    const comment = await ForumComment.create({
      discussionId,
      parentCommentId: input.parentCommentId ?? null,
      authorUserId: userId,
      content: input.content.trim(),
    });

    if (parentComment) {
      this.notifyCommentReply(comment, parentComment, discussion).catch(() => {});
    } else {
      this.notifyDiscussionComment(comment, discussion).catch(() => {});
    }

    return await this.findCommentWithDetails(comment.id, userId);
  };

  public listComments = async (
    discussionId: string,
    userId: string,
    role: SystemRoleEnum,
    query: ListCommentsQuery,
  ): Promise<PaginatedCommentsResult> => {
    const discussion = await ForumDiscussion.findByPk(discussionId, {
      attributes: ["id", "courseId"],
    });
    if (!discussion) {
      throw { status: 404, message: "Diskusi tidak ditemukan" };
    }
    await assertCourseMembership(discussion.courseId, userId, role);

    const offset = (query.page - 1) * query.limit;
    const parentFilter =
      query.parentCommentId === undefined
        ? null
        : query.parentCommentId;

    const where: WhereOptions = {
      discussionId,
      parentCommentId: parentFilter,
    };

    const order: any[] =
      query.sortBy === "top"
        ? [
            [sequelize.literal(`"totalLikes"`), "DESC"],
            ["createdAt", "ASC"],
          ]
        : query.sortBy === "oldest"
          ? [["createdAt", "ASC"]]
          : [["createdAt", "DESC"]];

    const { rows, count } = await ForumComment.findAndCountAll({
      where,
      attributes: {
        include: [
          ...commentCountAttributes.include,
          [
            sequelize.literal(
              `(SELECT COUNT(*) > 0 FROM "forumLikes" WHERE "forumLikes"."commentId" = "ForumComment"."id" AND "forumLikes"."userId" = '${userId}')`,
            ),
            "isLiked",
          ],
        ],
      },
      include: authorIncludes,
      limit: query.limit,
      offset,
      order,
      distinct: true,
      subQuery: false,
    });

    return {
      comments: rows,
      pagination: buildPagination(query.page, query.limit, count),
    };
  };

  public updateComment = async (
    commentId: string,
    userId: string,
    role: SystemRoleEnum,
    input: UpdateCommentInput,
  ) => {
    const comment = await ForumComment.findByPk(commentId);
    if (!comment) {
      throw { status: 404, message: "Komentar tidak ditemukan" };
    }
    if (comment.authorUserId !== userId && role !== SystemRoleEnum.ADMIN) {
      throw { status: 403, message: "Anda tidak memiliki akses untuk mengubah komentar ini" };
    }

    await comment.update({
      content: input.content.trim(),
      isEdited: true,
    });

    return await this.findCommentWithDetails(comment.id, userId);
  };

  public deleteComment = async (
    commentId: string,
    userId: string,
    role: SystemRoleEnum,
  ): Promise<void> => {
    const comment = await ForumComment.findByPk(commentId, {
      attributes: ["id", "authorUserId", "discussionId"],
    });
    if (!comment) {
      throw { status: 404, message: "Komentar tidak ditemukan" };
    }

    const isAuthor = comment.authorUserId === userId;
    const isAdmin = role === SystemRoleEnum.ADMIN;
    let isCourseTeacher = false;

    if (!isAuthor && !isAdmin && role === SystemRoleEnum.TEACHER) {
      const discussion = await ForumDiscussion.findByPk(comment.discussionId, {
        attributes: ["courseId"],
      });
      if (discussion) {
        const teacher = await Teacher.findOne({ where: { userId }, attributes: ["id"] });
        if (teacher) {
          const course = await Course.findByPk(discussion.courseId, {
            attributes: ["teacherId"],
          });
          isCourseTeacher = !!course && course.teacherId === teacher.id;
        }
      }
    }

    if (!isAuthor && !isAdmin && !isCourseTeacher) {
      throw { status: 403, message: "Anda tidak memiliki akses untuk menghapus komentar ini" };
    }

    await comment.destroy();
  };

  public toggleCommentLike = async (
    commentId: string,
    userId: string,
    role: SystemRoleEnum,
  ): Promise<ToggleLikeResult> => {
    const comment = await ForumComment.findByPk(commentId, {
      attributes: ["id", "discussionId"],
    });
    if (!comment) {
      throw { status: 404, message: "Komentar tidak ditemukan" };
    }
    const discussion = await ForumDiscussion.findByPk(comment.discussionId, {
      attributes: ["id", "courseId"],
    });
    if (!discussion) {
      throw { status: 404, message: "Diskusi tidak ditemukan" };
    }
    await assertCourseMembership(discussion.courseId, userId, role);

    const existing = await ForumLike.findOne({
      where: { userId, commentId },
    });

    if (existing) {
      await existing.destroy();
    } else {
      await ForumLike.create({ userId, commentId });
    }

    const totalLikes = await ForumLike.count({ where: { commentId } });
    return { liked: !existing, totalLikes };
  };

  // ====================================================================
  // INTERNAL HELPERS
  // ====================================================================

  private findDiscussionWithDetails = async (id: string, userId: string) => {
    const discussion = await ForumDiscussion.findByPk(id, {
      attributes: {
        include: [
          ...discussionCountAttributes.include,
          [
            sequelize.literal(
              `(SELECT COUNT(*) > 0 FROM "forumLikes" WHERE "forumLikes"."discussionId" = "ForumDiscussion"."id" AND "forumLikes"."userId" = '${userId}')`,
            ),
            "isLiked",
          ],
        ],
      },
      include: discussionIncludes,
    });
    if (!discussion) {
      throw { status: 404, message: "Diskusi tidak ditemukan" };
    }
    return discussion;
  };

  private findCommentWithDetails = async (id: string, userId: string) => {
    const comment = await ForumComment.findByPk(id, {
      attributes: {
        include: [
          ...commentCountAttributes.include,
          [
            sequelize.literal(
              `(SELECT COUNT(*) > 0 FROM "forumLikes" WHERE "forumLikes"."commentId" = "ForumComment"."id" AND "forumLikes"."userId" = '${userId}')`,
            ),
            "isLiked",
          ],
        ],
      },
      include: authorIncludes,
    });
    if (!comment) {
      throw { status: 404, message: "Komentar tidak ditemukan" };
    }
    return comment;
  };

  private getCourseMemberUserIds = async (
    courseId: string,
    excludeUserId?: string,
  ): Promise<{ userIds: string[]; courseName: string }> => {
    const course = await Course.findByPk(courseId, {
      attributes: ["id", "courseName"],
      include: [{ model: Teacher, as: "teacher", attributes: ["userId"] }],
    });
    if (!course) return { userIds: [], courseName: "" };

    const enrollments = await CourseEnrollment.findAll({
      where: { courseId, isActive: true },
      include: [{ model: Student, as: "student", attributes: ["userId"] }],
    });

    const userIds = new Set<string>();
    const teacherUserId = (course as any).teacher?.userId;
    if (teacherUserId) userIds.add(teacherUserId);
    for (const e of enrollments) {
      const sid = (e as any).student?.userId;
      if (sid) userIds.add(sid);
    }
    if (excludeUserId) userIds.delete(excludeUserId);

    return { userIds: [...userIds], courseName: course.courseName };
  };

  private resolveDisplayName = async (userId: string): Promise<string> => {
    const [student, teacher] = await Promise.all([
      Student.findOne({ where: { userId }, attributes: ["fullName"] }),
      Teacher.findOne({ where: { userId }, attributes: ["fullName"] }),
    ]);
    return student?.fullName ?? teacher?.fullName ?? "Pengguna";
  };

  private buildDiscussionUrl = (courseId: string, discussionId: string): string => {
    const base = process.env.FRONTEND_URL ?? "";
    return `${base}/courses/${courseId}/forum/${discussionId}`;
  };

  private truncate = (text: string, max = 120): string =>
    text.length > max ? `${text.slice(0, max)}…` : text;

  private notifyNewDiscussion = async (
    discussionId: string,
    courseId: string,
    authorUserId: string,
  ): Promise<void> => {
    const [{ userIds, courseName }, authorName, discussion] = await Promise.all([
      this.getCourseMemberUserIds(courseId, authorUserId),
      this.resolveDisplayName(authorUserId),
      ForumDiscussion.findByPk(discussionId, { attributes: ["content"] }),
    ]);

    if (userIds.length === 0) return;

    const url = this.buildDiscussionUrl(courseId, discussionId);
    const snippet = discussion ? this.truncate(discussion.content) : "";

    const inputs = userIds.map((userId) => ({
      userId,
      type: NotificationTypeEnum.NEW_FORUM_DISCUSSION,
      title: "Diskusi Baru di Forum Kelas",
      description: `${authorName} memulai diskusi di "${courseName}": ${snippet}`,
      url,
      sendEmail: true,
    }));

    await NotificationService.dispatchBulk(inputs);
  };

  private notifyDiscussionComment = async (
    comment: ForumComment,
    discussion: ForumDiscussion,
  ): Promise<void> => {
    if (comment.authorUserId === discussion.authorUserId) return;

    const [authorName, course] = await Promise.all([
      this.resolveDisplayName(comment.authorUserId),
      Course.findByPk(discussion.courseId, { attributes: ["courseName"] }),
    ]);

    await NotificationService.dispatch({
      userId: discussion.authorUserId,
      type: NotificationTypeEnum.FORUM_NEW_COMMENT,
      title: "Komentar Baru di Diskusi Anda",
      description: `${authorName} mengomentari diskusi Anda${course ? ` di "${course.courseName}"` : ""}: ${this.truncate(comment.content)}`,
      url: this.buildDiscussionUrl(discussion.courseId, discussion.id),
      sendEmail: true,
    });
  };

  private notifyCommentReply = async (
    reply: ForumComment,
    parent: ForumComment,
    discussion: ForumDiscussion,
  ): Promise<void> => {
    if (reply.authorUserId === parent.authorUserId) return;

    const [authorName, course] = await Promise.all([
      this.resolveDisplayName(reply.authorUserId),
      Course.findByPk(discussion.courseId, { attributes: ["courseName"] }),
    ]);

    await NotificationService.dispatch({
      userId: parent.authorUserId,
      type: NotificationTypeEnum.FORUM_NEW_REPLY,
      title: "Balasan Baru pada Komentar Anda",
      description: `${authorName} membalas komentar Anda${course ? ` di "${course.courseName}"` : ""}: ${this.truncate(reply.content)}`,
      url: this.buildDiscussionUrl(discussion.courseId, discussion.id),
      sendEmail: true,
    });
  };
}

export default new ForumService();
