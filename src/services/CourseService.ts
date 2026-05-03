import { Op, ProjectionAlias } from "sequelize";
import {
  Course,
  CourseEnrollment,
  CourseModule,
  Teacher,
  Student,
} from "../models";
import { sequelize } from "../config/database";
import {
  CreateCourseInput,
  UpdateCourseInput,
  PaginatedCoursesResult,
} from "../types/course.types";
import { buildPagination, generateSlug, generateUniqueCode } from "../utils/helpers";
import NotificationService from "./NotificationService";
import { NotificationTypeEnum, SystemRoleEnum } from "../types/enums";
import { computeCourseProgressPercent } from "../utils/progress";

const courseIncludes = [
  {
    model: Teacher,
    as: "teacher",
    attributes: ["id", "fullName", "NIP", "schoolName"],
  },
];

const courseCountAttributes: { include: ProjectionAlias[] } = {
  include: [
    [
      sequelize.literal(
        `(SELECT COUNT(*) FROM "courseEnrollments" WHERE "courseEnrollments"."courseId" = "Course"."id" AND "courseEnrollments"."isActive" = true)`,
      ),
      "enrolledCount",
    ],
    [
      sequelize.literal(
        `(SELECT COUNT(*) FROM "courseModules" WHERE "courseModules"."courseId" = "Course"."id" AND "courseModules"."type" = 'DIAGNOSTIC_TEST')`,
      ),
      "diagnosticTestCount",
    ],
    [
      sequelize.literal(
        `(SELECT COUNT(*) FROM "courseModules" WHERE "courseModules"."courseId" = "Course"."id" AND "courseModules"."type" = 'SUBJECT')`,
      ),
      "subjectCount",
    ],
  ],
};

class CourseService {
  public getAllCourses = async (
    page: number,
    limit: number,
    search?: string,
  ): Promise<PaginatedCoursesResult> => {
    const offset = (page - 1) * limit;

    const where: any = {};
    if (search) {
      where[Op.or] = [
        { courseName: { [Op.iLike]: `%${search}%` } },
        { courseCode: { [Op.iLike]: `%${search}%` } },
      ];
    }

    const { rows: courses, count } = await Course.findAndCountAll({
      where,
      attributes: courseCountAttributes,
      include: courseIncludes,
      limit,
      offset,
      order: [["createdAt", "DESC"]],
      distinct: true,
    });

    return { courses, pagination: buildPagination(page, limit, count) };
  };

  public getCoursesByTeacher = async (
    teacherId: string,
    page: number,
    limit: number,
    search?: string,
  ): Promise<PaginatedCoursesResult> => {
    const teacher = await Teacher.findByPk(teacherId);
    if (!teacher) throw { status: 404, message: "Guru tidak ditemukan" };

    const offset = (page - 1) * limit;

    const where: any = { teacherId };
    if (search) {
      where[Op.or] = [
        { courseName: { [Op.iLike]: `%${search}%` } },
        { courseCode: { [Op.iLike]: `%${search}%` } },
      ];
    }

    const { rows: courses, count } = await Course.findAndCountAll({
      where,
      attributes: courseCountAttributes,
      include: courseIncludes,
      limit,
      offset,
      order: [["createdAt", "DESC"]],
      distinct: true,
    });

    return { courses, pagination: buildPagination(page, limit, count) };
  };

  private findCourseWithDetails = async (id: string) => {
    const course = await Course.findByPk(id, {
      attributes: courseCountAttributes,
      include: [
        ...courseIncludes,
        { model: CourseModule, as: "modules" },
      ],
    });
    if (!course) throw { status: 404, message: "Kelas tidak ditemukan" };
    return course;
  };

  public getCourseById = async (id: string, userId: string, role: SystemRoleEnum) => {
    const course = await this.findCourseWithDetails(id);

    const forbidden = (): never => {
      throw { status: 403, message: "Anda tidak memiliki akses ke kelas ini" };
    };

    switch (role) {
      case SystemRoleEnum.ADMIN:
        return course;

      case SystemRoleEnum.TEACHER: {
        const teacher = await Teacher.findOne({ where: { userId }, attributes: ["id"] });
        if (!teacher || course.teacherId !== teacher.id) forbidden();
        return course;
      }

      case SystemRoleEnum.STUDENT: {
        const student = await Student.findOne({ where: { userId }, attributes: ["id"] });
        if (!student) forbidden();

        const enrollment = await CourseEnrollment.findOne({
          where: { courseId: id, studentId: student!.id, isActive: true },
        });

        if (!enrollment) forbidden();

        const modules = (course as any).modules as CourseModule[] | undefined;
        const progressPercent = await computeCourseProgressPercent(
          student!.id,
          modules ?? [],
        );

        return { ...course.toJSON(), progressPercent };
      }

      default:
        forbidden();
    }
  };

  public getCourseBySlug = async (slug: string) => {
    const course = await Course.findOne({
      where: { slug },
      attributes: courseCountAttributes,
      include: [
        ...courseIncludes,
        { model: CourseModule, as: "modules" },
      ],
    });
    if (!course) throw { status: 404, message: "Kelas tidak ditemukan" };

    const enrolledCount = await CourseEnrollment.count({ where: { courseId: course.id } });
    return { ...course.toJSON(), enrolledCount };
  };

  public createCourse = async (
    teacherId: string,
    input: CreateCourseInput,
  ) => {
    const teacher = await Teacher.findByPk(teacherId);
    if (!teacher) {
      throw {
        status: 404,
        message: "Data guru tidak ditemukan. Pastikan akun Anda memiliki profil guru.",
      };
    }

    const courseCode = await generateUniqueCode();
    const slug = generateSlug(input.courseName);
    const joinLink = `${process.env.FRONTEND_URL ?? ""}/join/${courseCode}`;

    const transaction = await sequelize.transaction();
    try {
      const course = await Course.create(
        {
          courseName: input.courseName,
          teacherId,
          totalStudentLimit: input.totalStudentLimit,
          schoolYear: input.schoolYear,
          schoolId: teacher.schoolId,
          schoolName: teacher.schoolName,
          isArchived: false,
          slug,
          courseCode,
          joinLink,
        },
        { transaction },
      );

      await transaction.commit();

      return await this.findCourseWithDetails(course.id);
    } catch (error: any) {
      await transaction.rollback();
      if (error.status) throw error;
      throw { status: 500, message: "Gagal membuat kelas" };
    }
  };

  public updateCourse = async (
    id: string,
    teacherId: string,
    input: UpdateCourseInput,
  ) => {
    const course = await Course.findByPk(id);
    if (!course) throw { status: 404, message: "Kelas tidak ditemukan" };
    if (course.teacherId !== teacherId) {
      throw { status: 403, message: "Anda tidak memiliki akses untuk mengubah kelas ini" };
    }

    const updates: Partial<typeof course> | any = {};
    if (input.courseName) {
      updates.courseName = input.courseName;
      updates.slug = generateSlug(input.courseName);
    }

    await course.update(updates);
    return await this.findCourseWithDetails(id);
  };

  public archiveCourse = async (id: string, teacherId: string | null, isAdmin: boolean) => {
    const course = await Course.findByPk(id);
    if (!course) throw { status: 404, message: "Kelas tidak ditemukan" };
    if (!isAdmin && course.teacherId !== teacherId) {
      throw { status: 403, message: "Anda tidak memiliki akses untuk mengarsipkan kelas ini" };
    }
    if (course.isArchived) throw { status: 409, message: "Kelas sudah diarsipkan" };

    const transaction = await sequelize.transaction();
    try {      
      const activeEnrollments = await CourseEnrollment.findAll({
        where: { courseId: id, isActive: true },
        include: [{ model: Student, as: "student", attributes: ["userId"] }],
        transaction,
      });

      await course.update({ isArchived: true }, { transaction });
      await CourseEnrollment.update(
        { isActive: false },
        { where: { courseId: id }, transaction },
      );
      await transaction.commit();
      
      const notifInputs = activeEnrollments
        .map((e: any) => e.student?.userId)
        .filter(Boolean)
        .map((userId: string) => ({
          userId,
          type: NotificationTypeEnum.COURSE_ARCHIVED,
          title: "Kelas Telah Diarsipkan",
          description: `Kelas "${course.courseName}" telah diarsipkan oleh guru.`,
          sendEmail: false,
        }));

      if (notifInputs.length > 0) {
        NotificationService.dispatchBulk(notifInputs).catch(() => { });
      }
    } catch (error: any) {
      await transaction.rollback();
      if (error.status) throw error;
      throw { status: 500, message: "Gagal mengarsipkan kelas" };
    }

    return await this.findCourseWithDetails(id);
  };

  public unarchiveCourse = async (id: string, teacherId: string | null, isAdmin: boolean) => {
    const course = await Course.findByPk(id);
    if (!course) throw { status: 404, message: "Kelas tidak ditemukan" };
    if (!isAdmin && course.teacherId !== teacherId) {
      throw { status: 403, message: "Anda tidak memiliki akses untuk mengaktifkan kelas ini" };
    }
    if (!course.isArchived) throw { status: 409, message: "Kelas tidak sedang diarsipkan" };

    const transaction = await sequelize.transaction();
    try {
      await course.update({ isArchived: false }, { transaction });
      await CourseEnrollment.update(
        { isActive: true },
        { where: { courseId: id }, transaction },
      );
      await transaction.commit();
    } catch (error: any) {
      await transaction.rollback();
      if (error.status) throw error;
      throw { status: 500, message: "Gagal mengaktifkan kelas" };
    }

    return await this.findCourseWithDetails(id);
  };

  public deleteCourse = async (id: string, teacherId: string | null, isAdmin: boolean) => {
    const course = await Course.findByPk(id);
    if (!course) throw { status: 404, message: "Kelas tidak ditemukan" };
    if (!isAdmin && course.teacherId !== teacherId) {
      throw { status: 403, message: "Anda tidak memiliki akses untuk menghapus kelas ini" };
    }

    await course.destroy();
  };

}

export default new CourseService();
