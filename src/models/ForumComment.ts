import { DataTypes, Model, Optional } from "sequelize";
import { sequelize } from "../config/database";

export interface ForumCommentAttributes {
  id: string;
  discussionId: string;
  parentCommentId: string | null;
  authorUserId: string;
  content: string;
  isEdited: boolean;
  createdAt?: Date;
  updatedAt?: Date;
}

interface ForumCommentCreationAttributes
  extends Optional<
    ForumCommentAttributes,
    "id" | "parentCommentId" | "isEdited" | "createdAt" | "updatedAt"
  > {}

class ForumComment
  extends Model<ForumCommentAttributes, ForumCommentCreationAttributes>
  implements ForumCommentAttributes
{
  public id!: string;
  public discussionId!: string;
  public parentCommentId!: string | null;
  public authorUserId!: string;
  public content!: string;
  public isEdited!: boolean;

  public readonly createdAt!: Date;
  public readonly updatedAt!: Date;
}

ForumComment.init(
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    discussionId: {
      type: DataTypes.UUID,
      allowNull: false,
      references: { model: "forumDiscussions", key: "id" },
      onDelete: "CASCADE",
    },
    parentCommentId: {
      type: DataTypes.UUID,
      allowNull: true,
      references: { model: "forumComments", key: "id" },
      onDelete: "CASCADE",
    },
    authorUserId: {
      type: DataTypes.UUID,
      allowNull: false,
      references: { model: "users", key: "id" },
      onDelete: "CASCADE",
    },
    content: {
      type: DataTypes.TEXT,
      allowNull: false,
    },
    isEdited: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    },
  },
  {
    sequelize,
    modelName: "ForumComment",
    tableName: "forumComments",
    timestamps: true,
    indexes: [
      { fields: ["discussionId", "parentCommentId"] },
      { fields: ["parentCommentId"] },
      { fields: ["authorUserId"] },
    ],
  },
);

export default ForumComment;
