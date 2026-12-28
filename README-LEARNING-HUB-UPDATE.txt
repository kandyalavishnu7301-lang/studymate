StudyMate Dashboard Learning Hub Update
=======================================

This patch adds the topic-first learning workflow:
1. Dashboard accepts a subject/topic.
2. Gemini generates two separate lists: university exam-focused and complete beginner-to-advanced learning topics.
3. The student selects topics.
4. Selected topics are saved to the student's Subject syllabus.
5. Study notes are generated and saved in Notes, with Google, YouTube, NPTEL and MIT OpenCourseWare search links.
6. AI Tutor receives saved subjects/topics as context through the existing student-subject context.
7. Study Planner schedules only topics explicitly selected by the student; it no longer silently invents generic topic names.
8. Quiz topic input offers the student's saved topics as suggestions.

Free-tier behavior:
- AI topic discovery and AI note generation still require available Gemini API quota.
- If Gemini quota is exhausted during note generation, selected topics are still saved and basic topic notes with resource-search links are created.
- If quota is exhausted during topic discovery, the app displays a clear quota message and does not fabricate a topic list.
- External resource links are search links, not claims that individual PDFs or videos were verified.

Files included in this patch:
- server.ts
- server/gemini.ts
- src/api/client.ts
- src/components/views/DashboardView.tsx
- src/components/views/StudyPlannerView.tsx
- src/components/views/QuizView.tsx

Install:
1. Stop the running StudyMate server with Control+C.
2. Back up your current project folder before applying the patch.
3. Extract this ZIP into ~/studymate-project and allow files to be replaced.
4. Run npm run lint, npm run build, then npm run dev.

Do not share your .env file or Gemini API key.
