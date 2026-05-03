import { ModuleTypeEnum } from "./enums";

export interface CourseModuleItem {
  order: number;
  type: ModuleTypeEnum;
  subjectId?: string;
  diagnosticTestId?: string;
  deadline?: string;
}

export interface CreateCourseModulesInput {
  order: number;
  type: ModuleTypeEnum;
  subjectId?: string;  
  diagnosticTestId?: string; 
  deadline?: string; 
}

export interface UpdateCourseModuleInput {
  order?: number;
  deadline?: string | null;
}

export interface ReorderModuleItem {
  id: string;
  order: number;
}

export interface ReorderCourseModulesInput {
  modules: ReorderModuleItem[];
}
