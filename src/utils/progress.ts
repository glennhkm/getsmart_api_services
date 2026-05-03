import { Op } from "sequelize";
import {
  CourseModule,
  ELKPD,
  StudentELKPDSubmission,
  StudentModuleProgress,
  StudentTestAttempt,
  Subject,
} from "../models";
import { ModuleTypeEnum } from "../types/enums";

/**
 * Status penyelesaian satu courseModule untuk satu siswa.
 * - `accessible`: apakah siswa boleh mengakses modul (semua modul `order` lebih kecil sudah completed).
 * - `completed`: apakah modul sudah selesai (kriteria sesuai type).
 */
export interface ModuleCompletionStatus {
  courseModuleId: string;
  order: number | null;
  type: ModuleTypeEnum | null;
  accessible: boolean;
  completed: boolean;
}

/**
 * Prefetched data untuk perhitungan progres beberapa modul sekaligus.
 * Mencegah N+1 query saat menghitung progres siswa di seluruh modul kelas.
 */
interface ModuleCompletionContext {
  progressByModuleId: Map<string, StudentModuleProgress>;
  attemptPassedByModuleId: Set<string>;
  elkpdCountBySubjectId: Map<string, number>;
  gradedElkpdCountByModuleAndStudent: Map<string, number>;
}

const buildContext = async (
  studentId: string,
  modules: Array<Pick<CourseModule, "id" | "type" | "subjectId" | "diagnosticTestId">>,
): Promise<ModuleCompletionContext> => {
  const moduleIds = modules.map((m) => m.id);
  const subjectIds = modules
    .filter((m) => m.type === ModuleTypeEnum.SUBJECT && m.subjectId)
    .map((m) => m.subjectId as string);

  const [progressRows, attemptRows, elkpdRows, gradedRows] = await Promise.all([
    moduleIds.length === 0
      ? Promise.resolve([])
      : StudentModuleProgress.findAll({
          where: { studentId, courseModuleId: { [Op.in]: moduleIds } },
        }),
    moduleIds.length === 0
      ? Promise.resolve([])
      : StudentTestAttempt.findAll({
          where: {
            studentId,
            courseModuleId: { [Op.in]: moduleIds },
            isPassed: true,
          },
          attributes: ["courseModuleId"],
        }),
    subjectIds.length === 0
      ? Promise.resolve([])
      : ELKPD.findAll({
          where: { subjectId: { [Op.in]: subjectIds } },
          attributes: ["id", "subjectId"],
        }),
    moduleIds.length === 0
      ? Promise.resolve([])
      : StudentELKPDSubmission.findAll({
          where: {
            studentId,
            courseModuleId: { [Op.in]: moduleIds },
            score: { [Op.not]: null },
          },
          attributes: ["courseModuleId"],
        }),
  ]);

  const progressByModuleId = new Map<string, StudentModuleProgress>();
  for (const p of progressRows as StudentModuleProgress[]) {
    progressByModuleId.set(p.courseModuleId, p);
  }

  const attemptPassedByModuleId = new Set<string>();
  for (const a of attemptRows as StudentTestAttempt[]) {
    attemptPassedByModuleId.add(a.courseModuleId);
  }

  const elkpdCountBySubjectId = new Map<string, number>();
  for (const e of elkpdRows as ELKPD[]) {
    elkpdCountBySubjectId.set(
      e.subjectId,
      (elkpdCountBySubjectId.get(e.subjectId) ?? 0) + 1,
    );
  }

  const gradedElkpdCountByModuleAndStudent = new Map<string, number>();
  for (const s of gradedRows as StudentELKPDSubmission[]) {
    gradedElkpdCountByModuleAndStudent.set(
      s.courseModuleId,
      (gradedElkpdCountByModuleAndStudent.get(s.courseModuleId) ?? 0) + 1,
    );
  }

  return {
    progressByModuleId,
    attemptPassedByModuleId,
    elkpdCountBySubjectId,
    gradedElkpdCountByModuleAndStudent,
  };
};

const isModuleCompleted = (
  module: Pick<CourseModule, "id" | "type" | "subjectId">,
  ctx: ModuleCompletionContext,
): boolean => {
  if (module.type === ModuleTypeEnum.DIAGNOSTIC_TEST) {
    return ctx.attemptPassedByModuleId.has(module.id);
  }

  if (module.type === ModuleTypeEnum.SUBJECT) {
    const progress = ctx.progressByModuleId.get(module.id);
    if (progress?.isCompleted) return true;
    return false;
  }

  return false;
};

/**
 * Hitung status (accessible + completed) tiap modul untuk satu siswa.
 * Return urut sesuai input modules.
 */
export const computeModuleStatuses = async (
  studentId: string,
  modules: CourseModule[],
): Promise<ModuleCompletionStatus[]> => {
  const sorted = [...modules].sort((a, b) => {
    const ao = a.order ?? Number.MAX_SAFE_INTEGER;
    const bo = b.order ?? Number.MAX_SAFE_INTEGER;
    return ao - bo;
  });

  const ctx = await buildContext(studentId, sorted);

  const result: ModuleCompletionStatus[] = [];
  let allPreviousCompleted = true;

  for (const m of sorted) {
    const completed = isModuleCompleted(m, ctx);
    const accessible = allPreviousCompleted;
    result.push({
      courseModuleId: m.id,
      order: m.order,
      type: m.type,
      accessible,
      completed,
    });
    if (!completed) allPreviousCompleted = false;
  }

  return result;
};

/**
 * Hitung progres kelas (0–100) untuk satu siswa berdasarkan modul yang completed.
 * Accept modules yang sudah di-load dari kelas.
 */
export const computeCourseProgressPercent = async (
  studentId: string,
  modules: CourseModule[],
): Promise<number> => {
  if (modules.length === 0) return 0;
  const statuses = await computeModuleStatuses(studentId, modules);
  const completed = statuses.filter((s) => s.completed).length;
  return Math.round((completed / modules.length) * 100);
};

/**
 * Versi multi-course: untuk satu siswa, hitung progress percent untuk banyak kelas
 * dalam batch. Mencegah N+1 saat list enrollments.
 */
export const computeCourseProgressMap = async (
  studentId: string,
  courseIds: string[],
): Promise<Map<string, number>> => {
  if (courseIds.length === 0) return new Map();

  const allModules = await CourseModule.findAll({
    where: { courseId: { [Op.in]: courseIds } },
    attributes: ["id", "courseId", "order", "type", "subjectId", "diagnosticTestId"],
  });

  if (allModules.length === 0) {
    return new Map(courseIds.map((id) => [id, 0]));
  }

  const ctx = await buildContext(studentId, allModules);

  const grouped = new Map<string, CourseModule[]>();
  for (const m of allModules) {
    const arr = grouped.get(m.courseId) ?? [];
    arr.push(m);
    grouped.set(m.courseId, arr);
  }

  const result = new Map<string, number>();
  for (const courseId of courseIds) {
    const modules = grouped.get(courseId) ?? [];
    if (modules.length === 0) {
      result.set(courseId, 0);
      continue;
    }
    let completed = 0;
    for (const m of modules) {
      if (isModuleCompleted(m, ctx)) completed++;
    }
    result.set(courseId, Math.round((completed / modules.length) * 100));
  }

  return result;
};

/**
 * Helper untuk menentukan apakah Subject SUBJECT lengkap (untuk dipakai
 * oleh ProgressService saat re-evaluasi progress setelah aksi siswa/guru).
 */
export const isSubjectModuleFulfilled = (params: {
  hasVideoUrl: boolean;
  totalElkpd: number;
  fileReadAt: Date | null;
  videoWatchedAt: Date | null;
  gradedElkpdCount: number;
}): boolean => {
  const { hasVideoUrl, totalElkpd, fileReadAt, videoWatchedAt, gradedElkpdCount } = params;
  const fileOk = !!fileReadAt;
  const videoOk = !hasVideoUrl || !!videoWatchedAt;
  const elkpdOk = totalElkpd === 0 || gradedElkpdCount >= totalElkpd;
  return fileOk && videoOk && elkpdOk;
};
