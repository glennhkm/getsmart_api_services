import { configDotenv } from "dotenv";
configDotenv();

import bcrypt from "bcryptjs";
import { sequelize } from "../config/database";
import "../models";
import User from "../models/User";
import SystemRole from "../models/SystemRole";
import SystemUserRole from "../models/SystemUserRole";
import { AuthProviderEnum, SystemRoleEnum } from "../types/enums";

const ADMIN_EMAIL = process.env.ADMIN_EMAIL ?? "admin@getsmart.com";
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD ?? "Admin@123";

const seedAdmin = async (): Promise<void> => {
  try {
    console.log("Connecting to database...");
    await sequelize.authenticate();
    console.log("Connection established.");

    // 1. Ensure ADMIN role exists
    const [adminRole] = await SystemRole.findOrCreate({
      where: { name: SystemRoleEnum.ADMIN },
      defaults: { name: SystemRoleEnum.ADMIN },
    });
    console.log(`SystemRole '${SystemRoleEnum.ADMIN}' ready (id: ${adminRole.id})`);

    // 2. Check if admin user already exists
    const existing = await User.findOne({ where: { email: ADMIN_EMAIL } });
    if (existing) {
      console.log(`Admin user '${ADMIN_EMAIL}' already exists. Skipping.`);
      return;
    }

    // 3. Create admin user
    const hashedPassword = await bcrypt.hash(ADMIN_PASSWORD, 12);

    const adminUser = await User.create({
      email: ADMIN_EMAIL,
      password: hashedPassword,
      isActive: true,
      authProvider: AuthProviderEnum.LOCAL,
      googleId: null,
    });
    console.log(`Admin user created (id: ${adminUser.id}, email: ${adminUser.email})`);

    // 4. Assign ADMIN system role to the user
    await SystemUserRole.create({
      userId: adminUser.id,
      systemRoleId: adminRole.id,
    });
    console.log(`SystemUserRole assigned: user '${adminUser.email}' → role '${SystemRoleEnum.ADMIN}'`);

    console.log("\n✅ Admin seeder completed successfully.");
    console.log(`   Email    : ${ADMIN_EMAIL}`);
    console.log(`   Password : ${ADMIN_PASSWORD}`);
  } catch (error) {
    console.error("❌ Admin seeder failed:", error);
    process.exit(1);
  } finally {
    await sequelize.close();
  }
};

seedAdmin();
