import express from "express";
import { authenticate, authorize } from "../middleware/auth";
import { validate } from "../middleware/validate";
import { SystemRoleEnum } from "../types/enums";
import ProgressController from "../controllers/ProgressController";
import {
  courseIdParamSchema,
  courseModuleIdParamSchema,
  elkpdGradeListSchema,
  gradeELKPDSchema,
  resetELKPDGradeSchema,
  startTestAttemptSchema,
  submitTestAttemptSchema,
} from "../validation/progress";

class ProgressRouter {
  public progressRouter: express.Router;

  constructor() {
    this.progressRouter = express.Router();
    this.routes();
  }

  private routes() {
    // ── STUDENT: progress tracking ───────────────────────────────────────
    this.progressRouter.post(
      "/modules/:courseModuleId/mark-file-read",
      authenticate,
      authorize(SystemRoleEnum.STUDENT),
      validate(courseModuleIdParamSchema),
      ProgressController.markFileRead,
    );

    this.progressRouter.post(
      "/modules/:courseModuleId/mark-video-watched",
      authenticate,
      authorize(SystemRoleEnum.STUDENT),
      validate(courseModuleIdParamSchema),
      ProgressController.markVideoWatched,
    );

    this.progressRouter.get(
      "/modules/:courseModuleId/me",
      authenticate,
      authorize(SystemRoleEnum.STUDENT),
      validate(courseModuleIdParamSchema),
      ProgressController.getModuleProgressDetail,
    );

    this.progressRouter.get(
      "/courses/:courseId/overview",
      authenticate,
      authorize(SystemRoleEnum.STUDENT),
      validate(courseIdParamSchema),
      ProgressController.getCourseProgressOverview,
    );

    // ── TEACHER: ELKPD grading ───────────────────────────────────────────
    this.progressRouter.get(
      "/modules/:courseModuleId/elkpd-grades",
      authenticate,
      authorize(SystemRoleEnum.TEACHER),
      validate(elkpdGradeListSchema),
      ProgressController.getELKPDGradesByModule,
    );

    this.progressRouter.put(
      "/modules/:courseModuleId/elkpd/:eLKPDId/student/:studentId/grade",
      authenticate,
      authorize(SystemRoleEnum.TEACHER),
      validate(gradeELKPDSchema),
      ProgressController.gradeELKPD,
    );

    this.progressRouter.delete(
      "/modules/:courseModuleId/elkpd/:eLKPDId/student/:studentId/grade",
      authenticate,
      authorize(SystemRoleEnum.TEACHER),
      validate(resetELKPDGradeSchema),
      ProgressController.resetELKPDGrade,
    );

    // ── STUDENT: diagnostic test attempts ────────────────────────────────
    this.progressRouter.post(
      "/modules/:courseModuleId/test-attempts/start",
      authenticate,
      authorize(SystemRoleEnum.STUDENT),
      validate(startTestAttemptSchema),
      ProgressController.startTestAttempt,
    );

    this.progressRouter.post(
      "/modules/:courseModuleId/test-attempts/:attemptId/submit",
      authenticate,
      authorize(SystemRoleEnum.STUDENT),
      validate(submitTestAttemptSchema),
      ProgressController.submitTestAttempt,
    );

    this.progressRouter.get(
      "/modules/:courseModuleId/test-attempts/me",
      authenticate,
      authorize(SystemRoleEnum.STUDENT),
      validate(courseModuleIdParamSchema),
      ProgressController.getMyAttempts,
    );
  }
}

export default new ProgressRouter().progressRouter;
