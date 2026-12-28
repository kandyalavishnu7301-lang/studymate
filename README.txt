StudyMate Study Planner fixes

Copy these four updated source files into the matching paths inside your existing ~/studymate-project folder.

The changes fix:
- Local calendar dates (prevents UTC date shifts in the Today filter and new tasks).
- AI plan dates for today and tomorrow (the old backend saved every generated session as today's date).
- Validation so only topics actually selected for a subject are scheduled.
- Duplicate prevention when generating a plan again.
- Existing manual tasks are preserved and returned to the UI after generation.
- Daily study-time limit and overlapping time-slot checks for AI-generated tasks.
- Fallback timetable adapts session length and spreads sessions across both dates.
- Planner shows the AI strategy summary and visible errors for load/save/complete/delete actions.
- Manual task validation for title, topic, duration, and end time.

Before applying, create timestamped backups of all four existing files.
Do not delete or reset data/studymate.json. No database files are included in this patch.
