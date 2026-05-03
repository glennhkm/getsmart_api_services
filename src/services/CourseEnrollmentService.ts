import { Op } from "sequelize";
import { Course, CourseEnrollment, Student, Teacher } from "../models";
import {
  EnrollCourseInput,
  PaginatedEnrollmentsResult,
} from "../types/courseEnrollment.types";
import { buildPagination } from "../utils/helpers";
import NotificationService from "./NotificationService";
import { NotificationTypeEnum, SystemRoleEnum } from "../types/enums";
import { computeCourseProgressMap } from "../utils/progress";

class CourseEnrollmentService {

  private notifyTeacherOnEnroll = async (course: Course, student: Student) => {
    const teacher = await Teacher.findByPk(course.teacherId, { attributes: ["userId"] });
    if (!teacher) return;
    await NotificationService.dispatch({
      userId: teacher.userId,
      type: NotificationTypeEnum.STUDENT_ENROLLED,
      title: "Siswa Baru Bergabung",
      description: `${student.fullName} telah bergabung ke kelas "${course.courseName}".`,
      sendEmail: false,
    });
  };

  public enrollCourse = async (studentId: string, input: EnrollCourseInput) => {
    const student = await Student.findByPk(studentId);
    if (!student) {
      throw {
        status: 404,
        message:
          "Data siswa tidak ditemukan. Pastikan akun Anda memiliki profil siswa.",
      };
    }

    const course = await Course.findOne({ where: { courseCode: input.courseCode } });
    if (!course) throw { status: 404, message: "Kelas tidak ditemukan" };
    if (course.isArchived) {
      throw {
        status: 403,
        message: "Kelas ini sudah diarsipkan dan tidak menerima anggota baru",
      };
    }

    const existing = await CourseEnrollment.findOne({
      where: { studentId, courseId: course.id },
    });

    if (existing) {
      if (existing.isActive) {
        throw { status: 409, message: "Anda sudah terdaftar di kelas ini" };
      }
      await existing.update({ isActive: true });

      this.notifyTeacherOnEnroll(course, student).catch(() => { });

      return existing;
    }

    const enrollment = await CourseEnrollment.create({
      studentId,
      courseId: course.id,
    });

    this.notifyTeacherOnEnroll(course, student).catch(() => { });

    return enrollment;
  };  

  public unenrollCourse = async (studentId: string, courseId: string) => {
    const enrollment = await CourseEnrollment.findOne({
      where: { studentId, courseId, isActive: true },
    });
    if (!enrollment) {
      throw { status: 404, message: "Anda tidak terdaftar di kelas ini" };
    }

    await enrollment.update({ isActive: false });
  };

  public getEnrollmentsByStudent = async (
    studentId: string,
    page: number,
    limit: number,
    search?: string,
  ): Promise<PaginatedEnrollmentsResult> => {
    const student = await Student.findByPk(studentId);
    if (!student) {
      throw { status: 404, message: "Data siswa tidak ditemukan." };
    }
    const offset = (page - 1) * limit;

    const courseWhere: any = {};
    if (search) {
      courseWhere[Op.or] = [
        { courseName: { [Op.iLike]: `%${search}%` } },
        { courseCode: { [Op.iLike]: `%${search}%` } },
      ];
    }

    const { rows: enrollments, count } = await CourseEnrollment.findAndCountAll(
      {
        where: { studentId, isActive: true },
        include: [
          {
            model: Course,
            as: "course",
            attributes: [
              "id",
              "courseName",
              "courseCode",
              "joinLink",
              "slug",
              "isArchived",
              "schoolName",
            ],
            where: Object.keys(courseWhere).length ? courseWhere : undefined,
            include: [
              {
                model: Teacher,
                as: "teacher",
                attributes: ["id", "fullName", "NIP", "schoolName"],
              },
            ],
          },
        ],
        limit,
        offset,
        order: [["enrolledAt", "DESC"]],
        distinct: true,
      },
    );

    const courseIds = enrollments
      .map((e: any) => e.course?.id)
      .filter(Boolean) as string[];
    const progressMap = await computeCourseProgressMap(studentId, courseIds);

    const enriched = enrollments.map((e: any) => {
      const json = e.toJSON();
      json.progressPercent = progressMap.get(json.course?.id) ?? 0;
      return json;
    });

    return { enrollments: enriched, pagination: buildPagination(page, limit, count) };
  };

  public getEnrollmentsByCourse = async (
    courseId: string,
    requesterId: string,
    isAdmin: boolean,
    page: number,
    limit: number,
    search?: string,
  ): Promise<PaginatedEnrollmentsResult> => {
    const course = await Course.findByPk(courseId);
    if (!course) throw { status: 404, message: "Kelas tidak ditemukan" };

    if (!isAdmin && course.teacherId !== requesterId) {
      throw {
        status: 403,
        message:
          "Anda tidak memiliki akses untuk melihat data enrollment kelas ini",
      };
    }
    const offset = (page - 1) * limit;

    const studentWhere: any = {};
    if (search) {
      studentWhere[Op.or] = [
        { fullName: { [Op.iLike]: `%${search}%` } },
        { NIS: { [Op.iLike]: `%${search}%` } },
      ];
    }

    const { rows: enrollments, count } = await CourseEnrollment.findAndCountAll(
      {
        where: { courseId, isActive: true },
        include: [
          {
            model: Student,
            as: "student",
            attributes: ["id", "fullName", "NIS", "schoolName", "city"],
            where: Object.keys(studentWhere).length ? studentWhere : undefined,
          },
        ],
        limit: limit,
        offset,
        order: [["enrolledAt", "DESC"]],
        distinct: true,
      },
    );

    return {
      enrollments,
      pagination: buildPagination(page, limit, count),
    };
  };

  public kickStudent = async (
    courseId: string,
    studentId: string,
    requesterId: string,
    isAdmin: boolean,
  ): Promise<void> => {
    const enrollment = await CourseEnrollment.findOne({
      where: { courseId, studentId, isActive: true },
    });
    if (!enrollment) {
      throw { status: 404, message: "Siswa tidak terdaftar di kelas ini" };
    }

    if (!isAdmin) {
      const course = await Course.findByPk(courseId, { attributes: ["teacherId"] });
      if (!course || course.teacherId !== requesterId) {
        throw {
          status: 403,
          message: "Anda tidak memiliki akses untuk mengeluarkan siswa dari kelas ini",
        };
      }
    }

    await enrollment.destroy();
  };
}

export default new CourseEnrollmentService();
