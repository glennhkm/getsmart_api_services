import { DataTypes, Model, Optional } from "sequelize";
import { sequelize } from "../config/database";

export interface ForumDiscussionAttributes {
  id: string;
  courseId: string;
  authorUserId: string;
  courseModuleId: string | null;
  content: string;
  imageUrl: string | null;
  isEdited: boolean;
  createdAt?: Date;
  updatedAt?: Date;
}

interface ForumDiscussionCreationAttributes
  extends Optional<
    ForumDiscussionAttributes,
    "id" | "courseModuleId" | "imageUrl" | "isEdited" | "createdAt" | "updatedAt"
  > {}

class ForumDiscussion
  extends Model<ForumDiscussionAttributes, ForumDiscussionCreationAttributes>
  implements ForumDiscussionAttributes
{
  public id!: string;
  public courseId!: string;
  public authorUserId!: string;
  public courseModuleId!: string | null;
  public content!: string;
  public imageUrl!: string | null;
  public isEdited!: boolean;

  public readonly createdAt!: Date;
  public readonly updatedAt!: Date;
}

ForumDiscussion.init(
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    courseId: {
      type: DataTypes.UUID,
      allowNull: false,
      references: { model: "courses", key: "id" },
      onDelete: "CASCADE",
    },
    authorUserId: {
      type: DataTypes.UUID,
      allowNull: false,
      references: { model: "users", key: "id" },
      onDelete: "CASCADE",
    },
    courseModuleId: {
      type: DataTypes.UUID,
      allowNull: true,
      references: { model: "courseModules", key: "id" },
      onDelete: "SET NULL",
    },
    content: {
      type: DataTypes.TEXT,
      allowNull: false,
    },
    imageUrl: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    isEdited: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    },
  },
  {
    sequelize,
    modelName: "ForumDiscussion",
    tableName: "forumDiscussions",
    timestamps: true,
    indexes: [
      { fields: ["courseId", "createdAt"] },
      { fields: ["courseModuleId"] },
      { fields: ["authorUserId"] },
    ],
  },
);

export default ForumDiscussion;
