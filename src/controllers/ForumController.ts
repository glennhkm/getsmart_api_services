import { Request, Response } from "express";
import { sendError, sendSuccess } from "../utils/response";
import { p, parsePagination } from "../utils/helpers";
import ForumService from "../services/ForumService";
import {
  CreateCommentInput,
  CreateDiscussionInput,
  DiscussionSortBy,
  CommentSortBy,
  UpdateCommentInput,
  UpdateDiscussionInput,
} from "../types/forum.types";

class ForumController {
  // ── DISCUSSION ────────────────────────────────────────────────────
  public createDiscussion = async (req: Request, res: Response): Promise<void> => {
    try {
      const courseId = p(req, "courseId");
      const input: CreateDiscussionInput = req.body;
      const result = await ForumService.createDiscussion(
        courseId,
        req.user!.userId,
        req.user!.role,
        input,
      );
      sendSuccess(res, 201, "Diskusi berhasil dibuat", result);
    } catch (error: any) {
      sendError(res, error.status || 500, error.message || "Gagal membuat diskusi");
    }
  };

  public listDiscussions = async (req: Request, res: Response): Promise<void> => {
    try {
      const courseId = p(req, "courseId");
      const { page, limit, search } = parsePagination(req);
      const sortBy = (req.query.sortBy as DiscussionSortBy) || "top";
      const courseModuleId = req.query.courseModuleId as string | undefined;

      const result = await ForumService.listDiscussions(
        courseId,
        req.user!.userId,
        req.user!.role,
        { page, limit, search, sortBy, courseModuleId },
      );
      sendSuccess(res, 200, "Berhasil mengambil daftar diskusi", result);
    } catch (error: any) {
      sendError(res, error.status || 500, error.message || "Gagal mengambil daftar diskusi");
    }
  };

  public getDiscussionById = async (req: Request, res: Response): Promise<void> => {
    try {
      const id = p(req, "id");
      const result = await ForumService.getDiscussionById(
        id,
        req.user!.userId,
        req.user!.role,
      );
      sendSuccess(res, 200, "Berhasil mengambil detail diskusi", result);
    } catch (error: any) {
      sendError(res, error.status || 500, error.message || "Gagal mengambil detail diskusi");
    }
  };

  public updateDiscussion = async (req: Request, res: Response): Promise<void> => {
    try {
      const id = p(req, "id");
      const input: UpdateDiscussionInput = req.body;
      const result = await ForumService.updateDiscussion(
        id,
        req.user!.userId,
        req.user!.role,
        input,
      );
      sendSuccess(res, 200, "Diskusi berhasil diperbarui", result);
    } catch (error: any) {
      sendError(res, error.status || 500, error.message || "Gagal memperbarui diskusi");
    }
  };

  public deleteDiscussion = async (req: Request, res: Response): Promise<void> => {
    try {
      const id = p(req, "id");
      await ForumService.deleteDiscussion(id, req.user!.userId, req.user!.role);
      sendSuccess(res, 200, "Diskusi berhasil dihapus", null);
    } catch (error: any) {
      sendError(res, error.status || 500, error.message || "Gagal menghapus diskusi");
    }
  };

  public toggleDiscussionLike = async (req: Request, res: Response): Promise<void> => {
    try {
      const id = p(req, "id");
      const result = await ForumService.toggleDiscussionLike(
        id,
        req.user!.userId,
        req.user!.role,
      );
      sendSuccess(
        res,
        200,
        result.liked ? "Diskusi disukai" : "Suka pada diskusi dibatalkan",
        result,
      );
    } catch (error: any) {
      sendError(res, error.status || 500, error.message || "Gagal memproses like diskusi");
    }
  };

  // ── COMMENT ───────────────────────────────────────────────────────
  public createComment = async (req: Request, res: Response): Promise<void> => {
    try {
      const id = p(req, "id");
      const input: CreateCommentInput = req.body;
      const result = await ForumService.createComment(
        id,
        req.user!.userId,
        req.user!.role,
        input,
      );
      sendSuccess(res, 201, "Komentar berhasil ditambahkan", result);
    } catch (error: any) {
      sendError(res, error.status || 500, error.message || "Gagal menambahkan komentar");
    }
  };

  public listComments = async (req: Request, res: Response): Promise<void> => {
    try {
      const id = p(req, "id");
      const { page, limit } = parsePagination(req);
      const sortBy = (req.query.sortBy as CommentSortBy) || "top";
      const parentCommentId = req.query.parentCommentId as string | undefined;

      const result = await ForumService.listComments(
        id,
        req.user!.userId,
        req.user!.role,
        { page, limit, sortBy, parentCommentId },
      );
      sendSuccess(res, 200, "Berhasil mengambil daftar komentar", result);
    } catch (error: any) {
      sendError(res, error.status || 500, error.message || "Gagal mengambil daftar komentar");
    }
  };

  public updateComment = async (req: Request, res: Response): Promise<void> => {
    try {
      const commentId = p(req, "commentId");
      const input: UpdateCommentInput = req.body;
      const result = await ForumService.updateComment(
        commentId,
        req.user!.userId,
        req.user!.role,
        input,
      );
      sendSuccess(res, 200, "Komentar berhasil diperbarui", result);
    } catch (error: any) {
      sendError(res, error.status || 500, error.message || "Gagal memperbarui komentar");
    }
  };

  public deleteComment = async (req: Request, res: Response): Promise<void> => {
    try {
      const commentId = p(req, "commentId");
      await ForumService.deleteComment(commentId, req.user!.userId, req.user!.role);
      sendSuccess(res, 200, "Komentar berhasil dihapus", null);
    } catch (error: any) {
      sendError(res, error.status || 500, error.message || "Gagal menghapus komentar");
    }
  };

  public toggleCommentLike = async (req: Request, res: Response): Promise<void> => {
    try {
      const commentId = p(req, "commentId");
      const result = await ForumService.toggleCommentLike(
        commentId,
        req.user!.userId,
        req.user!.role,
      );
      sendSuccess(
        res,
        200,
        result.liked ? "Komentar disukai" : "Suka pada komentar dibatalkan",
        result,
      );
    } catch (error: any) {
      sendError(res, error.status || 500, error.message || "Gagal memproses like komentar");
    }
  };
}

export default new ForumController();
