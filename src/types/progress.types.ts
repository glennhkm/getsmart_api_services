import { ModuleTypeEnum } from "./enums";

export interface ELKPDProgressItem {
  eLKPDId: string;
  title: string;
  fileUrl: string;
  graded: boolean;
  score: number | null;
  teacherNote: string | null;
  gradedAt: Date | null;
}

export interface DiagnosticAttemptItem {
  attemptId: string;
  attemptNumber: number;
  score: number | null;
  isPassed: boolean;
  startedAt: Date | null;
  completedAt: Date | null;
}

export interface ModuleProgressDetail {
  courseModuleId: string;
  order: number | null;
  type: ModuleTypeEnum | null;
  accessible: boolean;
  completed: boolean;

  // SUBJECT-specific
  subject?: {
    id: string;
    subjectName: string;
    hasVideo: boolean;
  } | null;
  fileReadAt?: Date | null;
  videoWatchedAt?: Date | null;
  eLKPDSubmittedAt?: Date | null;
  completedAt?: Date | null;
  eLKPDs?: ELKPDProgressItem[];

  // DIAGNOSTIC_TEST-specific
  diagnosticTest?: {
    id: string;
    testName: string;
    durationMinutes: number;
    passingScore: number;
  } | null;
  attemptsUsed?: number;
  remainingAttempts?: number;
  hasPassed?: boolean;
  attempts?: DiagnosticAttemptItem[];
}

export interface CourseProgressOverview {
  courseId: string;
  totalModules: number;
  completedModules: number;
  progressPercent: number;
  modules: ModuleProgressDetail[];
}

// ── ELKPD grading (manual oleh guru) ────────────────────────────────────
export interface GradeELKPDInput {
  score: number;
  teacherNote?: string;
}

export interface ELKPDGradeRow {
  studentId: string;
  fullName: string;
  NIS: string | null;
  graded: boolean;
  submissionId: string | null;
  score: number | null;
  teacherNote: string | null;
  gradedAt: Date | null;
}

export interface ELKPDGradesByModuleResult {
  courseModuleId: string;
  subjectId: string;
  eLKPDs: Array<{
    eLKPDId: string;
    title: string;
    fileUrl: string;
    grades: ELKPDGradeRow[];
  }>;
}

// ── Diagnostic test attempts (siswa) ────────────────────────────────────
export interface StartTestAttemptResult {
  attemptId: string;
  attemptNumber: number;
  testQuestionPackageId: string;
  durationMinutes: number;
  startedAt: Date;
  questions: Array<{
    id: string;
    questionNumber: number;
    textQuestion: string | null;
    imageQuestionUrl: string | null;
    options: Array<{
      id: string;
      option: string;
      textAnswer: string | null;
      imageAnswerUrl: string | null;
    }>;
  }>;
}

export interface SubmitTestAttemptInput {
  answers: Array<{
    testQuestionId: string;
    selectedOptionId: string | null;
  }>;
}

export interface SubmitTestAttemptResult {
  attemptId: string;
  attemptNumber: number;
  score: number;
  passingScore: number;
  isPassed: boolean;
  totalQuestions: number;
  correctAnswers: number;
  remainingAttempts: number;
  completedAt: Date;
}
