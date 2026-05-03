import {
  Course,
  CourseEnrollment,
  CourseModule,
  DiagnosticTest,
  Student,
  Subject,
  Teacher,
} from "../models";
import { sequelize } from "../config/database";
import {
  CreateCourseModulesInput,
  ReorderCourseModulesInput,
  UpdateCourseModuleInput,
} from "../types/courseModule.types";
import { SystemRoleEnum, NotificationTypeEnum } from "../types/enums";
import NotificationService from "./NotificationService";

const moduleIncludes = [
  {
    model: Subject,
    as: "subject",
    attributes: ["id", "subjectName", "description", "subjectFileUrl", "videoUrl"],
    required: false,
  },
  {
    model: DiagnosticTest,
    as: "diagnosticTest",
    attributes: ["id", "testName", "description", "durationMinutes", "passingScore"],
    required: false,
  },
];

class CourseModuleService {
  private assertCourseReadAccess = async (
    courseId: string,
    userId: string,
    role: SystemRoleEnum,
  ): Promise<void> => {
    const course = await Course.findByPk(courseId, { attributes: ["id", "teacherId"] });
    if (!course) throw { status: 404, message: "Kelas tidak ditemukan" };

    if (role === SystemRoleEnum.ADMIN) return;

    if (role === SystemRoleEnum.TEACHER) {
      const teacher = await Teacher.findOne({ where: { userId }, attributes: ["id"] });
      if (!teacher || course.teacherId !== teacher.id) {
        throw { status: 403, message: "Anda tidak memiliki akses ke kelas ini" };
      }
      return;
    }

    if (role === SystemRoleEnum.STUDENT) {
      const student = await Student.findOne({ where: { userId }, attributes: ["id"] });
      if (!student) throw { status: 403, message: "Profil siswa tidak ditemukan" };
      const enrollment = await CourseEnrollment.findOne({
        where: { studentId: student.id, courseId, isActive: true },
        attributes: ["id"],
      });
      if (!enrollment) throw { status: 403, message: "Anda tidak terdaftar di kelas ini" };
      return;
    }

    throw { status: 403, message: "Akses ditolak" };
  };

  private assertTeacherOwnsCourse = async (
    courseId: string,
    teacherId: string,
    isAdmin: boolean,
  ): Promise<void> => {
    const course = await Course.findByPk(courseId, { attributes: ["id", "teacherId"] });
    if (!course) throw { status: 404, message: "Kelas tidak ditemukan" };
    if (!isAdmin && course.teacherId !== teacherId) {
      throw { status: 403, message: "Anda tidak memiliki akses ke kelas ini" };
    }
  };

  public createCourseModules = async (
    teacherId: string,
    courseId: string,
    input: CreateCourseModulesInput,
  ) => {

    await this.assertTeacherOwnsCourse(courseId, teacherId, false);

    if (input.subjectId) {
      const isSubjectBelongsToTeacherId = await Subject.findOne({ where: { id: input.subjectId, teacherId } });
      if (!isSubjectBelongsToTeacherId) throw { status: 403, message: "Subject tidak ditemukan atau bukan milik Anda" };
    }

    if (input.diagnosticTestId) {
      const isDiagnosticTestBelongsToTeacherId = await DiagnosticTest.findOne({ where: { id: input.diagnosticTestId, teacherId } });
      if (!isDiagnosticTestBelongsToTeacherId) throw { status: 403, message: "Test Diagnostic tidak ditemukan atau bukan milik Anda" };
    }

    const isOrderTaken = await CourseModule.findOne({ where: { courseId, order: input.order } });
    if (isOrderTaken) throw { status: 400, message: "Order sudah ada sebelumnya" };

    const payload = {
      courseId,
      order: input.order,
      type: input.type,
      subjectId: input.subjectId ?? null,
      diagnosticTestId: input.diagnosticTestId ?? null,
      deadline: input.deadline ? new Date(input.deadline) : null,
    };

    try {
      const createdCourseModule = await CourseModule.create(payload);
      this.notifyStudentsNewModule(courseId, createdCourseModule.id).catch(() => {});

      return createdCourseModule;
    } catch (error: any) {
      if (error.status) throw error;
      throw { status: 500, message: "Gagal menambahkan modul ke kelas" };
    }
  };

  private notifyStudentsNewModule = async (courseId: string, moduleId: string) => {
    const course = await Course.findByPk(courseId, { attributes: ["courseName"] });
    if (!course) return;

    const enrollments = await CourseEnrollment.findAll({
      where: { courseId, isActive: true },
      include: [{ model: Student, as: "student", attributes: ["userId"] }],
    });

    const inputs = enrollments
      .map((e: any) => e.student?.userId)
      .filter(Boolean)
      .map((userId: string) => ({
        userId,
        type: NotificationTypeEnum.NEW_LEARNING_MODULE,
        title: "Modul Belajar Baru",
        description: `Modul baru telah ditambahkan di kelas "${course.courseName}".`,
        sendEmail: false,
      }));

    if (inputs.length > 0) {
      await NotificationService.dispatchBulk(inputs);
    }
  };

  public getModulesByCourse = async (
    courseId: string,
    userId: string,
    role: SystemRoleEnum,
  ) => {
    await this.assertCourseReadAccess(courseId, userId, role);

    return await CourseModule.findAll({
      where: { courseId },
      include: moduleIncludes,
      order: [["order", "ASC"]],
    });
  };

  public getModuleById = async (id: string, userId: string, role: SystemRoleEnum) => {
    const module = await CourseModule.findByPk(id, { include: moduleIncludes });
    if (!module) throw { status: 404, message: "Modul tidak ditemukan" };

    await this.assertCourseReadAccess(module.courseId, userId, role);
    return module;
  };

  public updateCourseModule = async (
    id: string,
    teacherId: string,
    isAdmin: boolean,
    input: UpdateCourseModuleInput,
  ) => {
    const module = await CourseModule.findByPk(id, { attributes: ["id", "courseId"] });
    if (!module) throw { status: 404, message: "Modul tidak ditemukan" };

    await this.assertTeacherOwnsCourse(module.courseId, teacherId, isAdmin);

    const updates: Partial<{ order: number; deadline: Date | null }> = {};
    if (input.order !== undefined) updates.order = input.order;
    if (input.deadline !== undefined) {
      updates.deadline = input.deadline ? new Date(input.deadline) : null;
    }

    await module.update(updates);
    return await CourseModule.findByPk(id, { include: moduleIncludes });
  };

  public reorderCourseModules = async (
    courseId: string,
    teacherId: string,
    isAdmin: boolean,
    input: ReorderCourseModulesInput,
  ) => {
    await this.assertTeacherOwnsCourse(courseId, teacherId, isAdmin);

    const existingModules = await CourseModule.findAll({
      where: { courseId },
      attributes: ["id"],
    });
    const existingIds = new Set(existingModules.map((m) => m.id));
    for (const m of input.modules) {
      if (!existingIds.has(m.id)) {
        throw { status: 400, message: `Modul dengan ID ${m.id} tidak ditemukan di kelas ini` };
      }
    }

    const caseStatements = input.modules
      .map((_, i) => `WHEN id = :id${i} THEN :order${i}`)
      .join(" ");

    const replacements: Record<string, string | number> = { courseId };
    input.modules.forEach((m, i) => {
      replacements[`id${i}`] = m.id;
      replacements[`order${i}`] = m.order;
    });

    try {
      await sequelize.query(
        `UPDATE "courseModules"
         SET "order" = CASE ${caseStatements} END
         WHERE id IN (${input.modules.map((_, i) => `:id${i}`).join(", ")})
           AND "courseId" = :courseId`,
        { replacements },
      );
    } catch {
      throw { status: 500, message: "Gagal menyusun ulang modul" };
    }

    return await CourseModule.findAll({
      where: { courseId },
      include: moduleIncludes,
      order: [["order", "ASC"]],
    });
  };

  public deleteCourseModule = async (
    id: string,
    teacherId: string,
    isAdmin: boolean,
  ) => {
    const module = await CourseModule.findByPk(id, { attributes: ["id", "courseId"] });
    if (!module) throw { status: 404, message: "Modul tidak ditemukan" };

    await this.assertTeacherOwnsCourse(module.courseId, teacherId, isAdmin);
    await module.destroy();
  };
}

export default new CourseModuleService();
