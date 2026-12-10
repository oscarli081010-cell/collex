-- A committee is saved about once a second while it is running, so the clean-up of old copies runs on this table every
-- minute. When that clean-up gives emptied space at the end of the table back to the disk it locks the whole table, and
-- every console and display waits. On 10 Dec 2026 those waits ran to seconds and helped start a pile-up. The table is
-- tiny, so the space is kept instead and the lock is never taken.
alter table public.chambers set (vacuum_truncate = false, toast.vacuum_truncate = false);
