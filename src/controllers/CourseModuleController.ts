import { Request, Response } from "express";
import { sendSuccess, sendError } from "../utils/response";
import { p, resolveTeacherId } from "../utils/helpers";
import CourseModuleService from "../services/CourseModuleService";
import {
  CreateCourseModulesInput,
  ReorderCourseModulesInput,
  UpdateCourseModuleInput,
} from "../types/courseModule.types";
import { SystemRoleEnum } from "../types/enums";

class CourseModuleController {
  public createCourseModules = async (req: Request, res: Response): Promise<void> => {
    try {
      const { courseId } = req.params as { courseId: string };
      const teacherId = await resolveTeacherId(req, res);
      if (!teacherId) return;

      const input: CreateCourseModulesInput = req.body;      
      const result = await CourseModuleService.createCourseModules(teacherId, courseId, input);
      sendSuccess(res, 201, "Modul berhasil ditambahkan ke kelas", result);
    } catch (error: any) {
      sendError(res, error.status || 500, error.message || "Gagal menambahkan modul ke kelas");
    }
  };

  public getModulesByCourse = async (req: Request, res: Response): Promise<void> => {
    try {
      const courseId = p(req, "courseId");
      const result = await CourseModuleService.getModulesByCourse(
        courseId,
        req.user!.userId,
        req.user!.role,
      );
      sendSuccess(res, 200, "Berhasil mengambil daftar modul", result);
    } catch (error: any) {
      sendError(res, error.status || 500, error.message || "Gagal mengambil daftar modul");
    }
  };

  public getModuleById = async (req: Request, res: Response): Promise<void> => {
    try {
      const id = p(req, "id");
      const result = await CourseModuleService.getModuleById(
        id,
        req.user!.userId,
        req.user!.role,
      );
      sendSuccess(res, 200, "Berhasil mengambil detail modul", result);
    } catch (error: any) {
      sendError(res, error.status || 500, error.message || "Gagal mengambil detail modul");
    }
  };

  public updateCourseModule = async (req: Request, res: Response): Promise<void> => {
    try {
      const id = p(req, "id");
      const isAdmin = req.user!.role === SystemRoleEnum.ADMIN;
      let teacherId = "";
      if (!isAdmin) {
        const resolved = await resolveTeacherId(req, res);
        if (!resolved) return;
        teacherId = resolved;
      }

      const input: UpdateCourseModuleInput = req.body;
      const result = await CourseModuleService.updateCourseModule(id, teacherId, isAdmin, input);
      sendSuccess(res, 200, "Modul berhasil diperbarui", result);
    } catch (error: any) {
      sendError(res, error.status || 500, error.message || "Gagal memperbarui modul");
    }
  };

  public reorderCourseModules = async (req: Request, res: Response): Promise<void> => {
    try {
      const courseId = p(req, "courseId");
      const isAdmin = req.user!.role === SystemRoleEnum.ADMIN;
      let teacherId = "";
      if (!isAdmin) {
        const resolved = await resolveTeacherId(req, res);
        if (!resolved) return;
        teacherId = resolved;
      }

      const input: ReorderCourseModulesInput = req.body;
      const result = await CourseModuleService.reorderCourseModules(courseId, teacherId, isAdmin, input);
      sendSuccess(res, 200, "Urutan modul berhasil diperbarui", result);
    } catch (error: any) {
      sendError(res, error.status || 500, error.message || "Gagal menyusun ulang modul");
    }
  };

  public deleteCourseModule = async (req: Request, res: Response): Promise<void> => {
    try {
      const id = p(req, "id");
      const isAdmin = req.user!.role === SystemRoleEnum.ADMIN;
      let teacherId = "";
      if (!isAdmin) {
        const resolved = await resolveTeacherId(req, res);
        if (!resolved) return;
        teacherId = resolved;
      }

      await CourseModuleService.deleteCourseModule(id, teacherId, isAdmin);
      sendSuccess(res, 200, "Modul berhasil dihapus", null);
    } catch (error: any) {
      sendError(res, error.status || 500, error.message || "Gagal menghapus modul");
    }
  };
}

export default new CourseModuleController();

