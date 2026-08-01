import { db } from '@/lib/db';

const REMINDER_WINDOW_MS = 10 * 60 * 1000; // 10 minutes

export async function checkReminders() {
  try {
    const now = new Date();
    const cutoffTime = new Date(now.getTime() + REMINDER_WINDOW_MS);

    const pendingReminders = await db.reminder.findMany({
      where: {
        startTime: { lte: cutoffTime },
        notifiedAt: null,
      },
    });

    for (const reminder of pendingReminders) {
      await db.reminder.update({
        where: { id: reminder.id },
        data: { notifiedAt: now },
      });
      console.log(`[Reminder Check] Notified for: ${reminder.programTitle} at ${reminder.channelName}`);
    }
  } catch (err) {
    console.error('[Reminder Check] Error:', err);
  }
}
