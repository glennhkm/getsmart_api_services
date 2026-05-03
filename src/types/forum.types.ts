import { PaginationMeta } from "./pagination.types";

export interface CreateDiscussionInput {
  content: string;
  imageUrl?: string;
  courseModuleId?: string;
}

export interface UpdateDiscussionInput {
  content?: string;
  imageUrl?: string | null;
  courseModuleId?: string | null;
}

export interface CreateCommentInput {
  content: string;
  parentCommentId?: string;
}

export interface UpdateCommentInput {
  content: string;
}

export type DiscussionSortBy = "latest" | "oldest" | "top";
export type CommentSortBy = "latest" | "oldest" | "top";

export interface ListDiscussionsQuery {
  page: number;
  limit: number;
  search?: string;
  courseModuleId?: string;
  sortBy: DiscussionSortBy;
}

export interface ListCommentsQuery {
  page: number;
  limit: number;
  parentCommentId?: string | null;
  sortBy: CommentSortBy;
}

export interface PaginatedDiscussionsResult {
  discussions: any[];
  pagination: PaginationMeta;
}

export interface PaginatedCommentsResult {
  comments: any[];
  pagination: PaginationMeta;
}

export interface ToggleLikeResult {
  liked: boolean;
  totalLikes: number;
}
