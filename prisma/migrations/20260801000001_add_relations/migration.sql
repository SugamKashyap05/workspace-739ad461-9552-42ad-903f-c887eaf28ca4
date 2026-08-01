-- Created from prisma/schema.prisma via prisma migrate dev --create-only

-- AlterTable
PRAGMA foreign_keys=off;
CREATE TABLE "RecordingSchedule_new" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "channelId" TEXT NOT NULL,
    "channelUrl" TEXT NOT NULL,
    "programId" TEXT,
    "title" TEXT NOT NULL,
    "start" DATETIME NOT NULL,
    "end" DATETIME NOT NULL,
    "concurrencyPolicy" TEXT NOT NULL DEFAULT 'prioritize_recording',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    CONSTRAINT "RecordingSchedule_programId_fkey" FOREIGN KEY ("programId") REFERENCES "EpgProgram" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "RecordingSchedule_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "RecordingSchedule_new" SELECT * FROM "RecordingSchedule";
DROP TABLE "RecordingSchedule";
ALTER TABLE "RecordingSchedule_new" RENAME TO "RecordingSchedule";
PRAGMA foreign_keys=on;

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
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "RecordedMedia_scheduleId_fkey" FOREIGN KEY ("scheduleId") REFERENCES "RecordingSchedule" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "RecordedMedia_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "RecordedMedia_new" SELECT * FROM "RecordedMedia";
DROP TABLE "RecordedMedia";
ALTER TABLE "RecordedMedia_new" RENAME TO "RecordedMedia";
PRAGMA foreign_keys=on;
