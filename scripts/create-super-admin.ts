import readline from "readline/promises";
import { stdin as input, stdout as output } from "process";
import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import { User } from "../models";
import { generateBusinessId } from "../lib/utils";

async function main() {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    console.error("ERROR: MONGODB_URI is not set in environment.");
    process.exit(1);
  }

  const rl = readline.createInterface({ input, output });
  try {
    const name = process.argv[2] || (await rl.question("Super Admin Name: "));
    const email = (process.argv[3] || (await rl.question("Super Admin Email: "))).trim().toLowerCase();
    const password = process.argv[4] || (await rl.question("Super Admin Password (min 8 chars): "));

    if (!name || !email || password.length < 8) {
      console.error("ERROR: Name, valid email, and password (min 8 chars) are required.");
      process.exit(1);
    }

    await mongoose.connect(uri);
    const existing = await User.findOne({ email });
    if (existing) {
      console.error(`ERROR: User with email ${email} already exists.`);
      process.exit(1);
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const user = await User.create({
      businessId: generateBusinessId("SA"),
      name,
      email,
      passwordHash,
      role: "SUPER_ADMIN",
      status: "ACTIVE",
      emailVerified: true,
      permissions: [],
    });

    console.log(`✓ Super Admin created successfully: ${user.email} (${user.businessId})`);
  } finally {
    rl.close();
    await mongoose.disconnect();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
