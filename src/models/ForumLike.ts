import { DataTypes, Model, Optional } from "sequelize";
import { sequelize } from "../config/database";

export interface ForumLikeAttributes {
  id: string;
  userId: string;
  discussionId: string | null;
  commentId: string | null;
  createdAt?: Date;
  updatedAt?: Date;
}

interface ForumLikeCreationAttributes
  extends Optional<
    ForumLikeAttributes,
    "id" | "discussionId" | "commentId" | "createdAt" | "updatedAt"
  > {}

class ForumLike
  extends Model<ForumLikeAttributes, ForumLikeCreationAttributes>
  implements ForumLikeAttributes
{
  public id!: string;
  public userId!: string;
  public discussionId!: string | null;
  public commentId!: string | null;

  public readonly createdAt!: Date;
  public readonly updatedAt!: Date;
}

ForumLike.init(
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    userId: {
      type: DataTypes.UUID,
      allowNull: false,
      references: { model: "users", key: "id" },
      onDelete: "CASCADE",
    },
    discussionId: {
      type: DataTypes.UUID,
      allowNull: true,
      references: { model: "forumDiscussions", key: "id" },
      onDelete: "CASCADE",
    },
    commentId: {
      type: DataTypes.UUID,
      allowNull: true,
      references: { model: "forumComments", key: "id" },
      onDelete: "CASCADE",
    },
  },
  {
    sequelize,
    modelName: "ForumLike",
    tableName: "forumLikes",
    timestamps: true,
    indexes: [
      { unique: true, fields: ["userId", "discussionId"] },
      { unique: true, fields: ["userId", "commentId"] },
      { fields: ["discussionId"] },
      { fields: ["commentId"] },
    ],
    validate: {
      eitherDiscussionOrComment(this: ForumLike) {
        const hasDiscussion = !!this.discussionId;
        const hasComment = !!this.commentId;
        if (hasDiscussion === hasComment) {
          throw new Error(
            "ForumLike harus terikat ke salah satu: discussionId ATAU commentId",
          );
        }
      },
    },
  },
);

export default ForumLike;
