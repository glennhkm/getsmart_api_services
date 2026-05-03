import { Op, Transaction } from "sequelize";
import {
  CourseEnrollment,
  CourseModule,
  DiagnosticTest,
  ELKPD,
  Student,
  StudentELKPDSubmission,
  StudentModuleProgress,
  StudentTestAnswer,
  StudentTestAttempt,
  Subject,
  Teacher,
  TestOption,
  TestQuestion,
  TestQuestionPackage,
  User,
} from "../models";
import { sequelize } from "../config/database";
import { ModuleTypeEnum, NotificationTypeEnum, SystemRoleEnum } from "../types/enums";
import {
  CourseProgressOverview,
  ELKPDGradeRow,
  ELKPDGradesByModuleResult,
  GradeELKPDInput,
  ModuleProgressDetail,
  StartTestAttemptResult,
  SubmitTestAttemptInput,
  SubmitTestAttemptResult,
} from "../types/progress.types";
import { computeModuleStatuses, isSubjectModuleFulfilled } from "../utils/progress";
import NotificationService from "./NotificationService";

const MAX_TEST_ATTEMPTS = 3;

class ProgressService {
  // ──────────────────────────────────────────────────────────────────────
  // STUDENT: progress tracking
  // ──────────────────────────────────────────────────────────────────────

  /** Resolve studentId for an authenticated user, validate enrollment to module's course, and return module + student row. */
  private resolveStudentAccessToModule = async (
    courseModuleId: string,
    userId: string,
    options: { transaction?: Transaction; requireAccessible?: boolean } = {},
  ) => {
    const { transaction, requireAccessible = true } = options;

    const student = await Student.findOne({
      where: { userId },
      attributes: ["id"],
      transaction,
    });
    if (!student) {
      throw { status: 403, message: "Profil siswa tidak ditemukan" };
    }

    const courseModule = await CourseModule.findByPk(courseModuleId, {
      include: [
        {
          model: Subject,
          as: "subject",
          include: [{ model: ELKPD, as: "eLKPDs", attributes: ["id"] }],
        },
        { model: DiagnosticTest, as: "diagnosticTest" },
      ],
      transaction,
    });
    if (!courseModule) {
      throw { status: 404, message: "Modul kelas tidak ditemukan" };
    }

    const enrollment = await CourseEnrollment.findOne({
      where: {
        studentId: student.id,
        courseId: courseModule.courseId,
        isActive: true,
      },
      attributes: ["id"],
      transaction,
    });
    if (!enrollment) {
      throw { status: 403, message: "Anda tidak terdaftar di kelas ini" };
    }

    if (requireAccessible) {
      const allModules = await CourseModule.findAll({
        where: { courseId: courseModule.courseId },
        attributes: ["id", "order", "type", "subjectId", "diagnosticTestId"],
        transaction,
      });
      const statuses = await computeModuleStatuses(student.id, allModules);
      const status = statuses.find((s) => s.courseModuleId === courseModuleId);
      if (!status?.accessible) {
        throw {
          status: 403,
          message:
            "Modul ini belum dapat diakses. Selesaikan modul sebelumnya terlebih dahulu.",
        };
      }
    }

    return { studentId: student.id, courseModule };
  };

  /** Recompute SUBJECT-module completion based on the latest progress row + ELKPD grade counts. */
  private recomputeSubjectCompletion = async (
    studentId: string,
    courseModule: CourseModule,
    progress: StudentModuleProgress,
    transaction: Transaction,
  ): Promise<StudentModuleProgress> => {
    if (courseModule.type !== ModuleTypeEnum.SUBJECT || !courseModule.subjectId) {
      return progress;
    }

    const subject = (courseModule as any).subject as
      | (Subject & { eLKPDs?: ELKPD[] })
      | undefined;
    const totalElkpd = subject?.eLKPDs?.length ?? 0;
    const hasVideoUrl = !!subject?.videoUrl;

    const gradedCount =
      totalElkpd === 0
        ? 0
        : await StudentELKPDSubmission.count({
            where: {
              studentId,
              courseModuleId: courseModule.id,
              score: { [Op.not]: null },
            },
            transaction,
          });

    const allElkpdGraded = totalElkpd > 0 && gradedCount >= totalElkpd;

    const fulfilled = isSubjectModuleFulfilled({
      hasVideoUrl,
      totalElkpd,
      fileReadAt: progress.fileReadAt,
      videoWatchedAt: progress.videoWatchedAt,
      gradedElkpdCount: gradedCount,
    });

    const updates: Partial<StudentModuleProgress> | any = {};
    const desiredELKPDSubmittedAt =
      allElkpdGraded ? progress.eLKPDSubmittedAt ?? new Date() : null;
    if (
      (progress.eLKPDSubmittedAt?.getTime() ?? null) !==
      (desiredELKPDSubmittedAt?.getTime() ?? null)
    ) {
      updates.eLKPDSubmittedAt = desiredELKPDSubmittedAt;
    }

    if (fulfilled && !progress.isCompleted) {
      updates.isCompleted = true;
      updates.completedAt = new Date();
    } else if (!fulfilled && progress.isCompleted) {
      updates.isCompleted = false;
      updates.completedAt = null;
    }

    if (Object.keys(updates).length > 0) {
      await progress.update(updates, { transaction });
    }

    return progress;
  };

  /** Find or create the StudentModuleProgress row, locked for update. */
  private getOrCreateProgress = async (
    studentId: string,
    courseModuleId: string,
    transaction: Transaction,
  ): Promise<StudentModuleProgress> => {
    const [progress] = await StudentModuleProgress.findOrCreate({
      where: { studentId, courseModuleId },
      defaults: { studentId, courseModuleId },
      transaction,
    });
    return progress;
  };

  private notifyTeacherIfModuleCompleted = async (
    studentId: string,
    courseModule: CourseModule,
    progress: StudentModuleProgress,
  ): Promise<void> => {
    if (!progress.isCompleted) return;

    const [course, student] = await Promise.all([
      sequelize.models.Course.findByPk(courseModule.courseId, {
        attributes: ["id", "courseName", "teacherId"],
      }) as any,
      Student.findByPk(studentId, { attributes: ["fullName"] }),
    ]);

    if (!course || !student) return;

    const teacher = await Teacher.findByPk(course.teacherId, {
      attributes: ["userId"],
    });
    if (!teacher) return;

    NotificationService.dispatch({
      userId: teacher.userId,
      type: NotificationTypeEnum.STUDENT_FINISHED_COURSE_MODULE,
      title: "Siswa Menyelesaikan Modul",
      description: `${student.fullName} telah menyelesaikan modul di kelas "${course.courseName}".`,
      sendEmail: false,
    }).catch(() => {});
  };

  public markFileRead = async (
    courseModuleId: string,
    userId: string,
  ): Promise<ModuleProgressDetail> => {
    const transaction = await sequelize.transaction();
    try {
      const { studentId, courseModule } = await this.resolveStudentAccessToModule(
        courseModuleId,
        userId,
        { transaction },
      );

      if (courseModule.type !== ModuleTypeEnum.SUBJECT) {
        throw {
          status: 400,
          message: "Modul ini bukan modul materi (SUBJECT)",
        };
      }

      const progress = await this.getOrCreateProgress(
        studentId,
        courseModuleId,
        transaction,
      );

      if (!progress.fileReadAt) {
        await progress.update({ fileReadAt: new Date() }, { transaction });
      }

      await this.recomputeSubjectCompletion(
        studentId,
        courseModule,
        progress,
        transaction,
      );

      await transaction.commit();

      this.notifyTeacherIfModuleCompleted(studentId, courseModule, progress);

      return await this.getModuleProgressDetail(courseModuleId, userId);
    } catch (error: any) {
      await transaction.rollback();
      if (error.status) throw error;
      console.error("markFileRead error:", error);
      throw { status: 500, message: "Gagal menandai file telah dibaca" };
    }
  };

  public markVideoWatched = async (
    courseModuleId: string,
    userId: string,
  ): Promise<ModuleProgressDetail> => {
    const transaction = await sequelize.transaction();
    try {
      const { studentId, courseModule } = await this.resolveStudentAccessToModule(
        courseModuleId,
        userId,
        { transaction },
      );

      if (courseModule.type !== ModuleTypeEnum.SUBJECT) {
        throw { status: 400, message: "Modul ini bukan modul materi (SUBJECT)" };
      }

      const subject = (courseModule as any).subject as Subject | undefined;
      if (!subject?.videoUrl) {
        throw {
          status: 400,
          message: "Materi pada modul ini tidak memiliki video",
        };
      }

      const progress = await this.getOrCreateProgress(
        studentId,
        courseModuleId,
        transaction,
      );

      if (!progress.videoWatchedAt) {
        await progress.update({ videoWatchedAt: new Date() }, { transaction });
      }

      await this.recomputeSubjectCompletion(
        studentId,
        courseModule,
        progress,
        transaction,
      );

      await transaction.commit();

      this.notifyTeacherIfModuleCompleted(studentId, courseModule, progress);

      return await this.getModuleProgressDetail(courseModuleId, userId);
    } catch (error: any) {
      await transaction.rollback();
      if (error.status) throw error;
      console.error("markVideoWatched error:", error);
      throw { status: 500, message: "Gagal menandai video telah ditonton" };
    }
  };

  public getModuleProgressDetail = async (
    courseModuleId: string,
    userId: string,
  ): Promise<ModuleProgressDetail> => {
    const { studentId, courseModule } = await this.resolveStudentAccessToModule(
      courseModuleId,
      userId,
      { requireAccessible: false },
    );

    const allModules = await CourseModule.findAll({
      where: { courseId: courseModule.courseId },
      attributes: ["id", "order", "type", "subjectId", "diagnosticTestId"],
    });
    const statuses = await computeModuleStatuses(studentId, allModules);
    const status = statuses.find((s) => s.courseModuleId === courseModuleId);

    const base: ModuleProgressDetail = {
      courseModuleId,
      order: courseModule.order,
      type: courseModule.type,
      accessible: status?.accessible ?? false,
      completed: status?.completed ?? false,
    };

    if (courseModule.type === ModuleTypeEnum.SUBJECT) {
      const subject = (courseModule as any).subject as
        | (Subject & { eLKPDs?: ELKPD[] })
        | undefined;

      const [progress, elkpdRows, submissions] = await Promise.all([
        StudentModuleProgress.findOne({
          where: { studentId, courseModuleId },
        }),
        subject?.id
          ? ELKPD.findAll({
              where: { subjectId: subject.id },
              attributes: ["id", "title", "fileUrl"],
              order: [["createdAt", "ASC"]],
            })
          : Promise.resolve([]),
        StudentELKPDSubmission.findAll({
          where: { studentId, courseModuleId },
        }),
      ]);

      const submissionByElkpdId = new Map<string, StudentELKPDSubmission>();
      for (const s of submissions) submissionByElkpdId.set(s.eLKPDId, s);

      base.subject = subject
        ? {
            id: subject.id,
            subjectName: subject.subjectName,
            hasVideo: !!subject.videoUrl,
          }
        : null;
      base.fileReadAt = progress?.fileReadAt ?? null;
      base.videoWatchedAt = progress?.videoWatchedAt ?? null;
      base.eLKPDSubmittedAt = progress?.eLKPDSubmittedAt ?? null;
      base.completedAt = progress?.completedAt ?? null;
      base.eLKPDs = elkpdRows.map((e) => {
        const sub = submissionByElkpdId.get(e.id);
        return {
          eLKPDId: e.id,
          title: e.title,
          fileUrl: e.fileUrl,
          graded: !!sub && sub.score !== null,
          score: sub?.score != null ? Number(sub.score) : null,
          teacherNote: sub?.teacherNote ?? null,
          gradedAt: sub?.gradedAt ?? null,
        };
      });
    } else if (courseModule.type === ModuleTypeEnum.DIAGNOSTIC_TEST) {
      const test = (courseModule as any).diagnosticTest as
        | DiagnosticTest
        | undefined;

      const attempts = await StudentTestAttempt.findAll({
        where: { studentId, courseModuleId },
        order: [["attemptNumber", "ASC"]],
      });
      const used = attempts.length;
      const hasPassed = attempts.some((a) => a.isPassed);

      base.diagnosticTest = test
        ? {
            id: test.id,
            testName: test.testName,
            durationMinutes: test.durationMinutes,
            passingScore: Number(test.passingScore),
          }
        : null;
      base.attemptsUsed = used;
      base.remainingAttempts = hasPassed ? 0 : Math.max(0, MAX_TEST_ATTEMPTS - used);
      base.hasPassed = hasPassed;
      base.attempts = attempts.map((a) => ({
        attemptId: a.id,
        attemptNumber: a.attemptNumber,
        score: a.score != null ? Number(a.score) : null,
        isPassed: a.isPassed,
        startedAt: a.startedAt,
        completedAt: a.completedAt,
      }));
    }

    return base;
  };

  public getCourseProgressOverview = async (
    courseId: string,
    userId: string,
  ): Promise<CourseProgressOverview> => {
    const student = await Student.findOne({
      where: { userId },
      attributes: ["id"],
    });
    if (!student) throw { status: 403, message: "Profil siswa tidak ditemukan" };

    const enrollment = await CourseEnrollment.findOne({
      where: { studentId: student.id, courseId, isActive: true },
      attributes: ["id"],
    });
    if (!enrollment) throw { status: 403, message: "Anda tidak terdaftar di kelas ini" };

    const modules = await CourseModule.findAll({
      where: { courseId },
      attributes: ["id", "order", "type", "subjectId", "diagnosticTestId"],
      order: [["order", "ASC"]],
    });

    if (modules.length === 0) {
      return {
        courseId,
        totalModules: 0,
        completedModules: 0,
        progressPercent: 0,
        modules: [],
      };
    }

    const statuses = await computeModuleStatuses(student.id, modules);
    const completed = statuses.filter((s) => s.completed).length;

    const details: ModuleProgressDetail[] = statuses.map((s) => ({
      courseModuleId: s.courseModuleId,
      order: s.order,
      type: s.type,
      accessible: s.accessible,
      completed: s.completed,
    }));

    return {
      courseId,
      totalModules: modules.length,
      completedModules: completed,
      progressPercent: Math.round((completed / modules.length) * 100),
      modules: details,
    };
  };

  // ──────────────────────────────────────────────────────────────────────
  // TEACHER: ELKPD grading
  // ──────────────────────────────────────────────────────────────────────

  private resolveTeacherSubjectModule = async (
    courseModuleId: string,
    teacherUserId: string,
    transaction?: Transaction,
  ) => {
    const teacher = await Teacher.findOne({
      where: { userId: teacherUserId },
      attributes: ["id"],
      transaction,
    });
    if (!teacher) throw { status: 403, message: "Profil guru tidak ditemukan" };

    const courseModule = await CourseModule.findByPk(courseModuleId, {
      include: [
        {
          model: Subject,
          as: "subject",
          include: [{ model: ELKPD, as: "eLKPDs" }],
        },
      ],
      transaction,
    });
    if (!courseModule) throw { status: 404, message: "Modul kelas tidak ditemukan" };
    if (courseModule.type !== ModuleTypeEnum.SUBJECT) {
      throw { status: 400, message: "Modul ini bukan modul materi (SUBJECT)" };
    }

    const course = await sequelize.models.Course.findByPk(courseModule.courseId, {
      attributes: ["id", "teacherId", "courseName"],
      transaction,
    }) as any;
    if (!course) throw { status: 404, message: "Kelas tidak ditemukan" };
    if (course.teacherId !== teacher.id) {
      throw { status: 403, message: "Anda bukan pengajar kelas ini" };
    }

    return { teacherId: teacher.id, courseModule, course };
  };

  public getELKPDGradesByModule = async (
    courseModuleId: string,
    teacherUserId: string,
  ): Promise<ELKPDGradesByModuleResult> => {
    const { courseModule } = await this.resolveTeacherSubjectModule(
      courseModuleId,
      teacherUserId,
    );

    const subject = (courseModule as any).subject as
      | (Subject & { eLKPDs?: ELKPD[] })
      | undefined;
    if (!subject) throw { status: 400, message: "Modul ini tidak memiliki materi" };

    const elkpds = subject.eLKPDs ?? [];

    const [enrollments, submissions] = await Promise.all([
      CourseEnrollment.findAll({
        where: { courseId: courseModule.courseId, isActive: true },
        include: [
          {
            model: Student,
            as: "student",
            attributes: ["id", "fullName", "NIS"],
          },
        ],
      }),
      elkpds.length === 0
        ? Promise.resolve([])
        : StudentELKPDSubmission.findAll({
            where: {
              courseModuleId,
              eLKPDId: { [Op.in]: elkpds.map((e) => e.id) },
            },
          }),
    ]);

    const submissionMap = new Map<string, StudentELKPDSubmission>();
    for (const s of submissions as StudentELKPDSubmission[]) {
      submissionMap.set(`${s.eLKPDId}:${s.studentId}`, s);
    }

    return {
      courseModuleId,
      subjectId: subject.id,
      eLKPDs: elkpds.map((e) => ({
        eLKPDId: e.id,
        title: e.title,
        fileUrl: e.fileUrl,
        grades: enrollments.map((en: any): ELKPDGradeRow => {
          const stu = en.student;
          const sub = submissionMap.get(`${e.id}:${stu.id}`);
          return {
            studentId: stu.id,
            fullName: stu.fullName,
            NIS: stu.NIS ?? null,
            graded: !!sub && sub.score !== null,
            submissionId: sub?.id ?? null,
            score: sub?.score != null ? Number(sub.score) : null,
            teacherNote: sub?.teacherNote ?? null,
            gradedAt: sub?.gradedAt ?? null,
          };
        }),
      })),
    };
  };

  public gradeELKPD = async (
    courseModuleId: string,
    eLKPDId: string,
    studentId: string,
    teacherUserId: string,
    input: GradeELKPDInput,
  ): Promise<StudentELKPDSubmission> => {
    const transaction = await sequelize.transaction();
    try {
      const { teacherId, courseModule } = await this.resolveTeacherSubjectModule(
        courseModuleId,
        teacherUserId,
        transaction,
      );

      const subject = (courseModule as any).subject as
        | (Subject & { eLKPDs?: ELKPD[] })
        | undefined;
      if (!subject) throw { status: 400, message: "Modul ini tidak memiliki materi" };
      const elkpdValid = (subject.eLKPDs ?? []).some((e) => e.id === eLKPDId);
      if (!elkpdValid) {
        throw {
          status: 400,
          message: "E-LKPD tidak terdaftar pada materi modul ini",
        };
      }

      const enrollment = await CourseEnrollment.findOne({
        where: { courseId: courseModule.courseId, studentId, isActive: true },
        attributes: ["id"],
        transaction,
      });
      if (!enrollment) {
        throw {
          status: 404,
          message: "Siswa tidak terdaftar di kelas ini",
        };
      }

      const [submission] = await StudentELKPDSubmission.findOrCreate({
        where: { studentId, eLKPDId, courseModuleId },
        defaults: {
          studentId,
          eLKPDId,
          courseModuleId,
          submissionFileUrl: null,
          submittedAt: new Date(),
        },
        transaction,
      });

      await submission.update(
        {
          score: input.score,
          teacherNote: input.teacherNote ?? null,
          gradedAt: new Date(),
          gradedBy: teacherId,
        },
        { transaction },
      );

      const progress = await this.getOrCreateProgress(
        studentId,
        courseModuleId,
        transaction,
      );

      await this.recomputeSubjectCompletion(
        studentId,
        courseModule,
        progress,
        transaction,
      );

      await transaction.commit();

      this.notifyStudentOnGraded(studentId, courseModule, submission, input.score);
      this.notifyTeacherIfModuleCompleted(studentId, courseModule, progress);

      return submission;
    } catch (error: any) {
      await transaction.rollback();
      if (error.status) throw error;
      console.error("gradeELKPD error:", error);
      throw { status: 500, message: "Gagal memberikan nilai E-LKPD" };
    }
  };

  public resetELKPDGrade = async (
    courseModuleId: string,
    eLKPDId: string,
    studentId: string,
    teacherUserId: string,
  ): Promise<void> => {
    const transaction = await sequelize.transaction();
    try {
      const { courseModule } = await this.resolveTeacherSubjectModule(
        courseModuleId,
        teacherUserId,
        transaction,
      );

      const submission = await StudentELKPDSubmission.findOne({
        where: { studentId, eLKPDId, courseModuleId },
        transaction,
      });
      if (!submission) {
        throw { status: 404, message: "Nilai E-LKPD belum pernah diberikan" };
      }

      await submission.update(
        {
          score: null,
          teacherNote: null,
          gradedAt: null,
          gradedBy: null,
        },
        { transaction },
      );

      const progress = await this.getOrCreateProgress(
        studentId,
        courseModuleId,
        transaction,
      );
      await this.recomputeSubjectCompletion(
        studentId,
        courseModule,
        progress,
        transaction,
      );

      await transaction.commit();
    } catch (error: any) {
      await transaction.rollback();
      if (error.status) throw error;
      console.error("resetELKPDGrade error:", error);
      throw { status: 500, message: "Gagal mereset nilai E-LKPD" };
    }
  };

  private notifyStudentOnGraded = async (
    studentId: string,
    courseModule: CourseModule,
    submission: StudentELKPDSubmission,
    score: number,
  ): Promise<void> => {
    const student = await Student.findByPk(studentId, {
      attributes: ["userId", "fullName"],
    });
    if (!student) return;
    NotificationService.dispatch({
      userId: student.userId,
      type: NotificationTypeEnum.ELKPD_GRADED,
      title: "Nilai E-LKPD Diberikan",
      description: `Guru telah menilai E-LKPD Anda dengan skor ${score}.`,
      sendEmail: false,
    }).catch(() => {});
  };

  // ──────────────────────────────────────────────────────────────────────
  // STUDENT: diagnostic test attempts (with remedial)
  // ──────────────────────────────────────────────────────────────────────

  public startTestAttempt = async (
    courseModuleId: string,
    userId: string,
  ): Promise<StartTestAttemptResult> => {
    const transaction = await sequelize.transaction();
    try {
      const { studentId, courseModule } = await this.resolveStudentAccessToModule(
        courseModuleId,
        userId,
        { transaction },
      );

      if (courseModule.type !== ModuleTypeEnum.DIAGNOSTIC_TEST || !courseModule.diagnosticTestId) {
        throw {
          status: 400,
          message: "Modul ini bukan modul Diagnostic Test",
        };
      }

      const existing = await StudentTestAttempt.findAll({
        where: { studentId, courseModuleId },
        order: [["attemptNumber", "ASC"]],
        transaction,
      });

      const hasPassed = existing.some((a) => a.isPassed);
      if (hasPassed) {
        throw {
          status: 409,
          message: "Anda sudah lulus tes ini, tidak perlu remedial.",
        };
      }

      const incomplete = existing.find((a) => !a.completedAt);
      if (incomplete) {
        throw {
          status: 409,
          message:
            "Anda masih memiliki percobaan tes yang belum diselesaikan. Selesaikan terlebih dahulu.",
        };
      }

      if (existing.length >= MAX_TEST_ATTEMPTS) {
        throw {
          status: 409,
          message: "Anda telah menggunakan seluruh kesempatan tes (3 percobaan).",
        };
      }

      const usedPackageIds = new Set(existing.map((a) => a.testQuestionPackageId));
      const allPackages = await TestQuestionPackage.findAll({
        where: { diagnosticTestId: courseModule.diagnosticTestId },
        attributes: ["id"],
        order: [["packageName", "ASC"]],
        transaction,
      });
      if (allPackages.length === 0) {
        throw {
          status: 400,
          message: "Tes diagnostik ini belum memiliki paket soal",
        };
      }

      const candidatePackages = allPackages.filter((p) => !usedPackageIds.has(p.id));
      const chosenPackageId =
        candidatePackages.length > 0
          ? candidatePackages[
              Math.floor(Math.random() * candidatePackages.length)
            ].id
          : allPackages[Math.floor(Math.random() * allPackages.length)].id;

      const attemptNumber = existing.length + 1;
      const startedAt = new Date();

      const attempt = await StudentTestAttempt.create(
        {
          studentId,
          diagnosticTestId: courseModule.diagnosticTestId,
          testQuestionPackageId: chosenPackageId,
          courseModuleId,
          attemptNumber,
          startedAt,
        },
        { transaction },
      );

      const questions = await TestQuestion.findAll({
        where: { testPackageId: chosenPackageId },
        attributes: ["id", "questionNumber", "textQuestion", "imageQuestionUrl"],
        include: [
          {
            model: TestOption,
            as: "options",
            attributes: ["id", "option", "textAnswer", "imageAnswerUrl"],
            separate: true,
            order: [["option", "ASC"]],
          },
        ],
        order: [["questionNumber", "ASC"]],
        transaction,
      });

      const test = await DiagnosticTest.findByPk(courseModule.diagnosticTestId, {
        attributes: ["durationMinutes"],
        transaction,
      });

      await transaction.commit();

      return {
        attemptId: attempt.id,
        attemptNumber: attempt.attemptNumber,
        testQuestionPackageId: chosenPackageId,
        durationMinutes: test?.durationMinutes ?? 0,
        startedAt,
        questions: questions.map((q) => ({
          id: q.id,
          questionNumber: q.questionNumber,
          textQuestion: q.textQuestion,
          imageQuestionUrl: q.imageQuestionUrl,
          options: ((q as any).options as TestOption[]).map((o) => ({
            id: o.id,
            option: o.option,
            textAnswer: o.textAnswer,
            imageAnswerUrl: o.imageAnswerUrl,
          })),
        })),
      };
    } catch (error: any) {
      await transaction.rollback();
      if (error.status) throw error;
      console.error("startTestAttempt error:", error);
      throw { status: 500, message: "Gagal memulai percobaan tes" };
    }
  };

  public submitTestAttempt = async (
    courseModuleId: string,
    attemptId: string,
    userId: string,
    input: SubmitTestAttemptInput,
  ): Promise<SubmitTestAttemptResult> => {
    const transaction = await sequelize.transaction();
    try {
      const { studentId, courseModule } = await this.resolveStudentAccessToModule(
        courseModuleId,
        userId,
        { transaction, requireAccessible: false },
      );

      if (courseModule.type !== ModuleTypeEnum.DIAGNOSTIC_TEST || !courseModule.diagnosticTestId) {
        throw { status: 400, message: "Modul ini bukan modul Diagnostic Test" };
      }

      const attempt = await StudentTestAttempt.findOne({
        where: { id: attemptId, studentId, courseModuleId },
        transaction,
      });
      if (!attempt) {
        throw { status: 404, message: "Percobaan tes tidak ditemukan" };
      }
      if (attempt.completedAt) {
        throw { status: 409, message: "Percobaan tes ini sudah diselesaikan" };
      }

      const questions = await TestQuestion.findAll({
        where: { testPackageId: attempt.testQuestionPackageId },
        attributes: ["id"],
        include: [
          {
            model: TestOption,
            as: "options",
            attributes: ["id", "isCorrect"],
          },
        ],
        transaction,
      });

      const correctOptionByQuestionId = new Map<string, string>();
      const validOptionByQuestionId = new Map<string, Set<string>>();
      for (const q of questions) {
        const opts = (q as any).options as TestOption[];
        const correct = opts.find((o) => o.isCorrect);
        if (correct) correctOptionByQuestionId.set(q.id, correct.id);
        validOptionByQuestionId.set(q.id, new Set(opts.map((o) => o.id)));
      }

      const validQuestionIds = new Set(questions.map((q) => q.id));
      for (const ans of input.answers) {
        if (!validQuestionIds.has(ans.testQuestionId)) {
          throw {
            status: 400,
            message:
              "Salah satu testQuestionId tidak termasuk dalam paket soal percobaan ini",
          };
        }
        if (
          ans.selectedOptionId &&
          !validOptionByQuestionId
            .get(ans.testQuestionId)!
            .has(ans.selectedOptionId)
        ) {
          throw {
            status: 400,
            message:
              "Salah satu selectedOptionId bukan opsi dari pertanyaan terkait",
          };
        }
      }

      const totalQuestions = questions.length;
      let correctAnswers = 0;
      const answerRows: Array<{
        attemptId: string;
        testQuestionId: string;
        selectedOptionId: string | null;
        isCorrect: boolean;
      }> = [];

      const answeredQIds = new Set(input.answers.map((a) => a.testQuestionId));
      for (const ans of input.answers) {
        const correctOpt = correctOptionByQuestionId.get(ans.testQuestionId);
        const isCorrect =
          ans.selectedOptionId !== null && correctOpt === ans.selectedOptionId;
        if (isCorrect) correctAnswers++;
        answerRows.push({
          attemptId: attempt.id,
          testQuestionId: ans.testQuestionId,
          selectedOptionId: ans.selectedOptionId,
          isCorrect,
        });
      }
      for (const q of questions) {
        if (!answeredQIds.has(q.id)) {
          answerRows.push({
            attemptId: attempt.id,
            testQuestionId: q.id,
            selectedOptionId: null,
            isCorrect: false,
          });
        }
      }

      await StudentTestAnswer.destroy({
        where: { attemptId: attempt.id },
        transaction,
      });
      if (answerRows.length > 0) {
        await StudentTestAnswer.bulkCreate(answerRows, { transaction });
      }

      const test = await DiagnosticTest.findByPk(courseModule.diagnosticTestId, {
        attributes: ["passingScore"],
        transaction,
      });
      const passingScore = Number(test?.passingScore ?? 0);
      const score =
        totalQuestions === 0
          ? 0
          : Math.round((correctAnswers / totalQuestions) * 100 * 100) / 100;
      const isPassed = score >= passingScore;
      const completedAt = new Date();

      await attempt.update({ score, isPassed, completedAt }, { transaction });

      const allAttempts = await StudentTestAttempt.count({
        where: { studentId, courseModuleId },
        transaction,
      });

      await transaction.commit();

      return {
        attemptId: attempt.id,
        attemptNumber: attempt.attemptNumber,
        score,
        passingScore,
        isPassed,
        totalQuestions,
        correctAnswers,
        remainingAttempts: isPassed ? 0 : Math.max(0, MAX_TEST_ATTEMPTS - allAttempts),
        completedAt,
      };
    } catch (error: any) {
      await transaction.rollback();
      if (error.status) throw error;
      console.error("submitTestAttempt error:", error);
      throw { status: 500, message: "Gagal mengirimkan jawaban tes" };
    }
  };

  public getMyAttempts = async (
    courseModuleId: string,
    userId: string,
  ): Promise<ModuleProgressDetail> => {
    return this.getModuleProgressDetail(courseModuleId, userId);
  };
}

export default new ProgressService();
