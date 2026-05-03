import express from "express";
import { authenticate } from "../middleware/auth";
import { validate } from "../middleware/validate";
import ForumController from "../controllers/ForumController";
import {
  commentIdSchema,
  createCommentSchema,
  createDiscussionSchema,
  discussionIdSchema,
  listCommentsSchema,
  listDiscussionsSchema,
  updateCommentSchema,
  updateDiscussionSchema,
} from "../validation/forum";

class ForumRouter {
  public forumRouter: express.Router;

  constructor() {
    this.forumRouter = express.Router();
    this.routes();
  }

  private routes() {
    // ── DISCUSSION ──────────────────────────────────────────────────
    this.forumRouter.post(
      "/course/:courseId/discussions",
      authenticate,
      validate(createDiscussionSchema),
      ForumController.createDiscussion,
    );

    this.forumRouter.get(
      "/course/:courseId/discussions",
      authenticate,
      validate(listDiscussionsSchema),
      ForumController.listDiscussions,
    );

    this.forumRouter.get(
      "/discussions/:id",
      authenticate,
      validate(discussionIdSchema),
      ForumController.getDiscussionById,
    );

    this.forumRouter.patch(
      "/discussions/:id",
      authenticate,
      validate(updateDiscussionSchema),
      ForumController.updateDiscussion,
    );

    this.forumRouter.delete(
      "/discussions/:id",
      authenticate,
      validate(discussionIdSchema),
      ForumController.deleteDiscussion,
    );

    this.forumRouter.post(
      "/discussions/:id/like",
      authenticate,
      validate(discussionIdSchema),
      ForumController.toggleDiscussionLike,
    );

    // ── COMMENT ─────────────────────────────────────────────────────
    this.forumRouter.post(
      "/discussions/:id/comments",
      authenticate,
      validate(createCommentSchema),
      ForumController.createComment,
    );

    this.forumRouter.get(
      "/discussions/:id/comments",
      authenticate,
      validate(listCommentsSchema),
      ForumController.listComments,
    );

    this.forumRouter.patch(
      "/comments/:commentId",
      authenticate,
      validate(updateCommentSchema),
      ForumController.updateComment,
    );

    this.forumRouter.delete(
      "/comments/:commentId",
      authenticate,
      validate(commentIdSchema),
      ForumController.deleteComment,
    );

    this.forumRouter.post(
      "/comments/:commentId/like",
      authenticate,
      validate(commentIdSchema),
      ForumController.toggleCommentLike,
    );
  }
}

export default new ForumRouter().forumRouter;
