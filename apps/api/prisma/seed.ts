import "dotenv/config";
import { prisma } from "../src/prisma.js";
import { seedDemoWorkspace } from "../src/demo.js";

try {
  await prisma.$transaction(async (tx) => {
    const owner = await tx.user.upsert({
      where: { email: "demo-template@tablio.local" },
      create: { email: "demo-template@tablio.local", name: "Demo explorer" },
      update: {},
    });
    await seedDemoWorkspace(tx, owner);
  }, { timeout: 20_000 });
  console.log("Demo fixtures are ready.");
} finally {
  await prisma.$disconnect();
}
