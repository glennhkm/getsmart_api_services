import express from "express";
import { authenticate, authorize } from "../middleware/auth";
import { validate } from "../middleware/validate";
import { SystemRoleEnum } from "../types/enums";
import CourseModuleController from "../controllers/CourseModuleController";
import {
  courseModuleIdSchema,
  courseModulesByCourseSchema,
  createCourseModulesSchema,
  reorderCourseModulesSchema,
  updateCourseModuleSchema,
} from "../validation/courseModule";

class CourseModuleRouter {
  public courseModuleRouter: express.Router;

  constructor() {
    this.courseModuleRouter = express.Router();
    this.routes();
  }

  private routes() {
    this.courseModuleRouter.post(
      "/:courseId",
      authenticate,
      authorize(SystemRoleEnum.TEACHER, SystemRoleEnum.ADMIN),
      validate(createCourseModulesSchema),
      CourseModuleController.createCourseModules,
    );

    this.courseModuleRouter.get(
      "/course/:courseId",
      authenticate,
      validate(courseModulesByCourseSchema),
      CourseModuleController.getModulesByCourse,
    );
    
    this.courseModuleRouter.patch(
      "/course/:courseId/reorder",
      authenticate,
      authorize(SystemRoleEnum.TEACHER, SystemRoleEnum.ADMIN),
      validate(reorderCourseModulesSchema),
      CourseModuleController.reorderCourseModules,
    );
    
    this.courseModuleRouter.get(
      "/:id",
      authenticate,
      validate(courseModuleIdSchema),
      CourseModuleController.getModuleById,
    );
    
    this.courseModuleRouter.patch(
      "/:id",
      authenticate,
      authorize(SystemRoleEnum.TEACHER, SystemRoleEnum.ADMIN),
      validate(updateCourseModuleSchema),
      CourseModuleController.updateCourseModule,
    );
    
    this.courseModuleRouter.delete(
      "/:id",
      authenticate,
      authorize(SystemRoleEnum.TEACHER, SystemRoleEnum.ADMIN),
      validate(courseModuleIdSchema),
      CourseModuleController.deleteCourseModule,
    );
  }
}

export default new CourseModuleRouter().courseModuleRouter;
