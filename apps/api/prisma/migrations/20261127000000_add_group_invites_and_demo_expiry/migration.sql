ALTER TABLE "Group" ADD COLUMN "inviteCodeHash" TEXT,
ADD COLUMN "inviteExpiresAt" TIMESTAMP(3);
CREATE UNIQUE INDEX "Group_inviteCodeHash_key" ON "Group"("inviteCodeHash");

ALTER TABLE "User" ADD COLUMN "demoExpiresAt" TIMESTAMP(3);
CREATE INDEX "User_demoExpiresAt_idx" ON "User"("demoExpiresAt");
