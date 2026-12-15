# CloudQuiz · Frontend audit
16 December 2026 · Local build and offline practice workspace

## Pinned exam preview

Open `/demo/index.html` and choose **Student → Review & start → Start exam → Turn on camera**. Practice requires an explicit opt-in. Its preview stops when you hide the tab, leave the exam, or submit. The exam layout requests the camera when the attempt starts. A disconnected camera can be retried without reloading the attempt.

The timer and preview share a sticky header. Answer review is now a step within the exam. Select an unanswered or marked question to return to it, or use **Keep working**. Only **Submit exam** confirms a manual submission.

I retested both camera layouts in Edge with a simulated webcam at 1440×860, 1024×760, 820×680, 640×320, 390×844 and 320×568. The same video track was playing and visible before and after scrolling, on review and after returning to questions. I also checked disconnect and retry in the exam layout, practice permission handling, and release at submission. The exam harness used local sample attempts and a stubbed AI service. Real hardware, production monitoring and hosted services were outside the test.

The production build, frontend lint and 23 Node tests passed again. The standalone HTML matched the demo emitted by the production build.

## Findings and changes

| Area | Finding | Change |
| --- | --- | --- |
| Grading | Missing or invalid scores could count as zero or distort averages. | Student, teacher and admin views use the same calculation. A real zero counts. Ungraded records stay out of averages and pass rates. |
| Teacher reports | The flagged list showed totals for all matching attempts. Searching only matched one identity field. | Totals follow the visible list. Search accepts names and email addresses. Refresh preserves the filters. A last-updated time identifies the snapshot. |
| Quiz libraries | Teachers and admins had different filters. A draft with an old deadline could appear closed. | Open, Draft and Closed status labels use the same rules. Source filters remain separate. |
| Student review | A retake could be easier to find than a prior score. Retrying a failed result reloaded the entire practice workspace. | Completed exams link to available reviews. Filters retain question numbers. Retry and Check availability refetch only the chosen attempt. |
| Goals and subjects | A slow or failed read could leave defaults editable or look like an empty collection. | Loading and retry states distinguish an unsuccessful fetch. Saves lock goal inputs until completion. |
| Layout and code | Narrow report controls had irregular widths. The frontend lint pass found 12 errors and 4 warnings. | Aligned report controls, respected reduced motion on the teacher overview, separated React providers, corrected hook usage and cleaned up stale state. |

## Verification after changes

- 23 Node tests passed. Five new tests cover invalid scores, empty reports, skipped answers, deadlines and filters. Other suites cover exam logic, camera cleanup and the existing local admin shortcut.
- ESLint passed on src and demo with zero warnings using the project configuration. The Vite production build completed. The emitted demo matched the tested HTML byte for byte.
- In a disposable Edge session, checked 24 practice routes at 320, 390, 820 and 1440 pixels. No blank main views, horizontal page overflow or uncaught runtime exceptions were observed in those checks. The control-label check was a basic DOM check. A full accessibility evaluation remains outstanding.
- Used a fictional one-question exam to check draft creation, publication, saved answers, submission, delayed review, repeat entry, and a matching 100% teacher report. Also checked generation from a sample bank, approval of eight draft questions, publication, student visibility, score filters, learning targets, announcements, messages and theme switching.
- Simulated video confirmed that preview starts only on request and uses no audio. Tested permission cancellation and denial, retry, mobile preview, manual stop, page hide, role switch, submission and a timed attempt expiring off the exam page.

## Remaining limits

- The demo uses memory-only data. Reload resets it. Live Firebase, hosted APIs, actual AI generation, production email delivery, physical camera hardware and load under simultaneous exams were outside this test. No cloud accounts, production records or deployments changed.
- Vite warned about two JavaScript chunks of approximately 590 kB and 1,099 kB before compression. Measure on the target devices and network before a large exam rollout.

## Repeat the checks

Run `node --test tests/exam.test.mjs tests/camera.test.mjs tests/assessment.test.mjs tests/adminShortcut.test.mjs`. Build with `npm run build -- --configLoader runner`.

Open `/demo/index.html` and switch roles using the links above the workspace. In Teacher → Reports, select Flagged and check that the attempt count equals the displayed list. In Student, submit a partially answered practice quiz and check the Skipped filter. Switch to Admin → Quizzes and compare the Drafts and Open filters with the teacher library.
