# CloudQuiz integration update

The main application uses Firebase and the exam API. The Vite build also produces a standalone practice workspace at `dist/demo/index.html`.

## Try the integrated demo

Choose a demo from the sign-in page or open `/demo/index.html`. Use the links at the top to switch roles within a single tab. Reloading resets all changes. Use fictional inputs only. Firebase, email delivery, uploads and live AI are disabled. The generator uses a sample question bank.

In Student, choose **Review & start** and **Start exam**. Choose **Turn on camera** for an optional, mirrored preview. The browser may ask for permission. Practice uses video only, with no recording, uploads, face analysis or grading based on camera use. You can continue if access is denied. Turn it off at any time. Hiding the tab, leaving the exam, or submitting stops the preview. If your browser blocks camera access for local files, use the demo on localhost or HTTPS.

Switch roles and return to Student to resume a practice exam. Answers save in memory and the original timer keeps running. When time runs out the demo grades saved answers even if you are viewing another role. Keep the tab open. Use **Teacher** to review results.

1. In Teacher, choose Create quiz. Enter a title and topic. Choose Practice for retakes or Exam for a single submission with a required deadline.
2. Create the draft. Add a question, select the correct answer and save. Publish the quiz. Drafts stay out of student lists.
3. Switch to Student. Open the exam, select an answer and wait for Saved. Leave, return and submit. The same timer continues on return.
4. Open Teacher, then Reports. Compare the recorded score. Use Student → Ask a teacher and Teacher → Messages to test replies.
5. Open Admin → Announcements, review and post a sample update, then check both overview pages. Demo role links remain available regardless of sample approval changes.

## Live behavior

- The API verifies the Firebase identity, email verification, profile approval and role. Admin approval updates reach open dashboards. Teacher provisioning uses an isolated sign-in and sends email verification.
- Quiz creation starts in draft. AI questions are reviewed and added before the separate publication step. Legacy quizzes with no status remain available as practice quizzes. Review existing content before launch. Draft metadata remains readable to approved users. Answer keys and active sessions are private.
- Practice mode permits retakes with immediate explanations. Exam mode returns the existing result on a repeat start. The answer review opens at the deadline captured on entry. If a teacher edits a live quiz, existing sessions keep their original questions and deadline. Use a new quiz for another sitting. Prior attempts from before the upgrade do not count toward the one-attempt limit.
- The API grades using its stored key. Only answers saved by the server before the deadline count. Reopening a quiz resumes the session. An API worker checks for expired sessions on startup and every minute in groups of 50. If the host sleeps, finalization waits for the next wake-up or student request. Use an always-on backend for scheduled exams.
- Activity and camera signals come from the client. Treat flags as prompts for human review. Permission denial alone does not disqualify a student. Study group messages are visible to all approved students. Direct messages are restricted to participants.
- Earlier scores remain available. Detailed answer reviews are only available for new attempts.

## Staging and release

1. Back up Firestore and the current rules. Use a separate staging Firebase project, API and frontend. Ensure an independent administrator has a verified Firebase email and a matching users/{uid} document with role admin and approved true. Confirm recovery access before changing rules.
2. Retire the three legacy shared demo identities in Firebase Authentication, revoke their sessions and review any changes made through them. Check existing teacher and admin approvals. Public demos now run separately. Remove any shared credential instructions from onboarding materials.
3. In the app folder run `npm ci`, `node --test tests/exam.test.mjs` and `npm run build`. In a Windows sandbox where the Vite config bundler cannot read parent folders use `npm run build -- --configLoader runner`. Check that dist/demo/index.html exists. Preserve the Vercel SPA rewrite and test direct links to /demo/index.html, /quiz and /result with real IDs.
4. Install backend dependencies in backend/ and deploy the updated Render service with its private Firebase Admin credentials and AI provider key. Keep service credentials off the frontend. Set VITE_BACKEND_URL to the public API origin on Vercel and rebuild. Confirm both applications point to the same Firebase project. Check /health and authenticated exam operations separately.
5. Deploy firestore.rules to the matching Firebase project using the Firebase console or the project's CLI configuration. Deploy the API first, then coordinate the rules and frontend switch outside any running exam. The older frontend relies on client grading and will fail under the new rules. A Git push alone does not apply Firestore rules.
6. Test with distinct real staging accounts. Verify email delivery and recovery, pending approval and revocation, drafts, syllabus import, AI review, quiz publication, resume after refresh, offline and timeout behavior, double submission, private results, announcements, reports and messages. Confirm students cannot directly read question keys, change roles or write grades. Test simultaneous starts and expected classroom load before production. Browser checks with sample data and the included in-memory test double cannot validate production permissions, concurrency or provider availability.
7. Schedule rollout while no exams are active. Keep the previous app, API and rules available for a coordinated rollback. Preserve newly recorded attempts and private reviews.

