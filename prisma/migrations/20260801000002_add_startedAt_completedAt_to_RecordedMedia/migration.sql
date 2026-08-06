-- Created from prisma/schema.prisma via prisma migrate dev --create-only

-- AlterTable
PRAGMA foreign_keys=off;
CREATE TABLE "RecordedMedia_new" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "channelId" TEXT NOT NULL,
    "scheduleId" TEXT,
    "title" TEXT NOT NULL,
    "filePath" TEXT NOT NULL,
    "fileSize" BIGINT,
    "duration" INTEGER,
    "status" TEXT NOT NULL,
    "encoderUsed" TEXT,
    "error" TEXT,
    "startedAt" DATETIME,
    "completedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "RecordedMedia_scheduleId_fkey" FOREIGN KEY ("scheduleId") REFERENCES "RecordingSchedule" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "RecordedMedia_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "RecordedMedia_new" ("id", "userId", "channelId", "scheduleId", "title", "filePath", "fileSize", "duration", "status", "encoderUsed", "error", "createdAt", "updatedAt") SELECT "id", "userId", "channelId", "scheduleId", "title", "filePath", "fileSize", "duration", "status", "encoderUsed", "error", "createdAt", "updatedAt" FROM "RecordedMedia";
DROP TABLE "RecordedMedia";
ALTER TABLE "RecordedMedia_new" RENAME TO "RecordedMedia";
PRAGMA foreign_keys=on;