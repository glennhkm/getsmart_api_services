import { Request, Response } from "express";
import ProgressService from "../services/ProgressService";
import { sendError, sendSuccess } from "../utils/response";
import { p } from "../utils/helpers";
import {
  GradeELKPDInput,
  SubmitTestAttemptInput,
} from "../types/progress.types";

class ProgressController {
  // ── STUDENT: progress tracking ─────────────────────────────────────────
  public markFileRead = async (req: Request, res: Response): Promise<void> => {
    try {
      const result = await ProgressService.markFileRead(
        p(req, "courseModuleId"),
        req.user!.userId,
      );
      sendSuccess(res, 200, "File berhasil ditandai telah dibaca", result);
    } catch (error: any) {
      sendError(
        res,
        error.status || 500,
        error.message || "Gagal menandai file",
      );
    }
  };

  public markVideoWatched = async (req: Request, res: Response): Promise<void> => {
    try {
      const result = await ProgressService.markVideoWatched(
        p(req, "courseModuleId"),
        req.user!.userId,
      );
      sendSuccess(res, 200, "Video berhasil ditandai telah ditonton", result);
    } catch (error: any) {
      sendError(
        res,
        error.status || 500,
        error.message || "Gagal menandai video",
      );
    }
  };

  public getModuleProgressDetail = async (req: Request, res: Response): Promise<void> => {
    try {
      const result = await ProgressService.getModuleProgressDetail(
        p(req, "courseModuleId"),
        req.user!.userId,
      );
      sendSuccess(res, 200, "Detail progres modul berhasil didapatkan", result);
    } catch (error: any) {
      sendError(
        res,
        error.status || 500,
        error.message || "Gagal mendapatkan progres modul",
      );
    }
  };

  public getCourseProgressOverview = async (req: Request, res: Response): Promise<void> => {
    try {
      const result = await ProgressService.getCourseProgressOverview(
        p(req, "courseId"),
        req.user!.userId,
      );
      sendSuccess(res, 200, "Progres kelas berhasil didapatkan", result);
    } catch (error: any) {
      sendError(
        res,
        error.status || 500,
        error.message || "Gagal mendapatkan progres kelas",
      );
    }
  };

  // ── TEACHER: ELKPD grading ─────────────────────────────────────────────
  public getELKPDGradesByModule = async (req: Request, res: Response): Promise<void> => {
    try {
      const result = await ProgressService.getELKPDGradesByModule(
        p(req, "courseModuleId"),
        req.user!.userId,
      );
      sendSuccess(res, 200, "Daftar nilai E-LKPD berhasil didapatkan", result);
    } catch (error: any) {
      sendError(
        res,
        error.status || 500,
        error.message || "Gagal mendapatkan daftar nilai E-LKPD",
      );
    }
  };

  public gradeELKPD = async (req: Request, res: Response): Promise<void> => {
    try {
      const result = await ProgressService.gradeELKPD(
        p(req, "courseModuleId"),
        p(req, "eLKPDId"),
        p(req, "studentId"),
        req.user!.userId,
        req.body as GradeELKPDInput,
      );
      sendSuccess(res, 200, "Nilai E-LKPD berhasil diberikan", result);
    } catch (error: any) {
      sendError(
        res,
        error.status || 500,
        error.message || "Gagal memberikan nilai E-LKPD",
      );
    }
  };

  public resetELKPDGrade = async (req: Request, res: Response): Promise<void> => {
    try {
      await ProgressService.resetELKPDGrade(
        p(req, "courseModuleId"),
        p(req, "eLKPDId"),
        p(req, "studentId"),
        req.user!.userId,
      );
      sendSuccess(res, 200, "Nilai E-LKPD berhasil dihapus", null);
    } catch (error: any) {
      sendError(
        res,
        error.status || 500,
        error.message || "Gagal menghapus nilai E-LKPD",
      );
    }
  };

  // ── STUDENT: diagnostic test attempts ──────────────────────────────────
  public startTestAttempt = async (req: Request, res: Response): Promise<void> => {
    try {
      const result = await ProgressService.startTestAttempt(
        p(req, "courseModuleId"),
        req.user!.userId,
      );
      sendSuccess(res, 201, "Percobaan tes berhasil dimulai", result);
    } catch (error: any) {
      sendError(
        res,
        error.status || 500,
        error.message || "Gagal memulai percobaan tes",
      );
    }
  };

  public submitTestAttempt = async (req: Request, res: Response): Promise<void> => {
    try {
      const result = await ProgressService.submitTestAttempt(
        p(req, "courseModuleId"),
        p(req, "attemptId"),
        req.user!.userId,
        req.body as SubmitTestAttemptInput,
      );
      sendSuccess(res, 200, "Jawaban tes berhasil dikirim", result);
    } catch (error: any) {
      sendError(
        res,
        error.status || 500,
        error.message || "Gagal mengirim jawaban tes",
      );
    }
  };

  public getMyAttempts = async (req: Request, res: Response): Promise<void> => {
    try {
      const result = await ProgressService.getMyAttempts(
        p(req, "courseModuleId"),
        req.user!.userId,
      );
      sendSuccess(res, 200, "Daftar percobaan tes berhasil didapatkan", result);
    } catch (error: any) {
      sendError(
        res,
        error.status || 500,
        error.message || "Gagal mendapatkan daftar percobaan tes",
      );
    }
  };
}

export default new ProgressController();
