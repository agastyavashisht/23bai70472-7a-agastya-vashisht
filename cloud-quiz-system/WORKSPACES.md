# EdCue | Free workspaces

Everyone can use the app for free. There is no checkout, subscription or paid feature gate. Firebase, hosting and AI providers may charge the operator. Usage safeguards and provider quotas still apply.

## Explore a college without signing in

Choose **Try now** in the top right of the sign-in page. The preview opens Westbridge College with fictional teachers, students and exam results. Search the directory by class or teacher, filter by department, and export the filtered report. Open **Manage** to see who can join each class. Select **Activity** to search or export up to 30 recent events.

The account menu above the workspace lets you see the same classes as a teacher or student. The sample lives in the current tab and resets on reload.

| Sample account | What to check |
| --- | --- |
| Institute admin · Dr. Kavya Rao | Use **Manage** for any of the three classes. Use **Teach class** on Network systems · 5B to open Dr. Rao’s teaching dashboard. **Back to institution** returns to the college. |
| Teacher · Dr. Mehra | Open Computer networks · 7A or Internet protocols · 7B to teach, publish and review submissions. The owner's class is separate. |
| Student · Ananya Patel | Open any enrolled class, take a published quiz and view your own result. |
| Invited teacher | Copy the pending invitation code under **Teachers** as the owner. Switch to the invited account, then select **Join a class** and accept. The owner can now assign a class to that teacher. |
| Platform admin | Review institutional requests. A separate administrator must review your own institution. Use **Original admin dashboard** for the older sample workspace. |

Transferring a class moves its teaching tools to the new lead and keeps existing results. Removing teaching rights preserves any separate student enrollment in that institution. A teacher or owner cannot add their own email to the student list. Classroom assignments and the platform administrator role remain separate.

## Try a class from scratch in the offline preview

1. Open EdCue-Preview.html in a fresh tab and choose **Sign in** with the prefilled sample details for Dr. Mehra. Do not enter a real password. Select **Teach independently**, name the workspace and select **New class**.
2. Note the class code. Open the class, create a short practice quiz and publish it. Use **Workspaces** to return.
3. Choose Ananya Patel from the sample account menu. Select **Join a class**, check the code and confirm the destination. Open the class and take the quiz.
4. Return to Workspaces. Switch back to Dr. Mehra. Choose **Manage** to allow graded exams or import a list of students. Use **Reports** to export class totals.
5. To test an institute, select Institute admin and request verification. Select Platform admin to review the request. Switch back to the owner to invite teacher@example.edu. Switch to Dr. Mehra to accept the code.

The preview uses fictional identities and sample AI output in one tab. Switch accounts with the sample menu. On the website, choose **Try now** to start a new tour. Both **Sign out** and **Exit preview** return to the regular EdCue sign-in page and discard the sample session. Only the downloaded HTML file shows the prefilled sample login after signing out. Real Google sign-in and email verification are available only in the connected app.

## Returning to EdCue

The original login screen comes first. After sign-in, use **Home** to return to the last class you opened on this device or select a different workspace. If the class is no longer accessible, the shortcut disappears. A pending invitation opens first so you can check the destination before joining.

From **Home**, use **Classes** or **Exams** beside a workspace. To accept another invitation, expand **Join a class or create a workspace**.

| Role | Quickest way to start |
| --- | --- |
| Student | Select your workspace. **My exams** opens when you have classes. Choose **To take** for unfinished or unattempted exams, or **My results** to review previous attempts. **All exams** includes practice retakes. |
| Teacher | Choose **Create quiz**, select a class you teach and choose **Write questions** or **Generate from syllabus**. Under **Reports**, use **Review flagged** to see flagged attempts in your own class. |
| Institute admin | Select **Invite teacher** beside the institution name. Under **Classes**, the invited count shows who has yet to join. Only classes you teach appear in your quiz picker. Find **Delete workspace** under **Workspace settings** below the class list. |
| Platform admin | Choose **Awaiting review** to focus on pending institutions. Search by name or owner email. The oldest requests appear first. Another admin must review an institution you own. |

## Preview and practice

Teachers can add an optional explanation when writing a question. Save the question, then choose **Preview quiz** in the editor. Check answers and explanations without creating an attempt. The editor points out repeated choices and duplicate questions. Fix incomplete questions before publishing.

During an exam, use **Unanswered** or **Marked** to filter the question numbers. **Next unanswered** jumps to the next blank question and wraps to the beginning. The timer keeps running.

After answer review opens, choose **Practice missed questions** on a result to revisit incorrect or skipped answers. Check each answer for feedback and repeat any remaining misses. Practice is untimed and disappears when you close it. It does not use an attempt or affect your grade.

## Check exams across classes

Open a workspace and select **Exams**. Use the class and status filters or search by exam, department or class. Times use your device’s time zone. Select **Refresh exams** for new submissions, results and changes made by other accounts. Staff counts show the last refresh.

- Students see published exams for their own classes. **Review & start** shows the rules before the clock starts. In-progress attempts appear first. **Resume exam** uses the existing timer. **View result** opens the latest personal result.
- Lead teachers can open a report or edit an unpublished draft. Owners see submission and in-progress counts for published quizzes in classes they oversee and can select **Manage class**. Drafts appear only for the lead teacher.
- Under **Classes** select **Manage** to filter students by exam access, practice access or pending enrollment. **Export CSV** includes only the filtered rows. Treat the export as confidential. Importing emails into the student list grants graded access, so check the list before importing. Invalid entries show their original line numbers. The preview skips addresses already on the student list.

## Delete and restore

- As the owner, open the workspace and select **Delete workspace** next to **Join with code**. This also works for pending or declined requests. Suspended institutions remain under platform review.
- As the owner or assigned teacher, open the class management page and select **Delete class** below the student list. Students cannot delete classes. Platform review rights alone do not grant deletion rights.
- Type the exact name and select **Move to Trash**. Wait for any ongoing exams to finish first. The item disappears from active lists and members lose access. The owner can review the action in Activity after restoration.
- Open **Trash** in the workspace sidebar to restore an item. Restore its parent workspace first. Classes deleted separately stay in Trash. Workspace approval status, staff, rosters, materials and results are preserved. Issue fresh class codes with **Generate new code** and send new teacher invitations.
- Trash retains records until restoration. There is no permanent purge or automatic expiry. The offline preview resets when you reload the page.

## Run a pilot

- Independent teachers can start with a verified email or Google sign-in. One account can belong to several workspaces and have different roles in different classes.
- An institution representative requests a workspace. A separate approved platform admin checks their authority outside the app before activating it. A matching email domain alone grants no rights.
- Institute owners invite teachers in **Teachers**. Platform admins use **Invite teacher** for the original teacher dashboard. Links match one verified email, work once and expire after seven days. Resend replaces the previous invitation from that sender. If sending fails, use **Copy link** and share it privately.
- For branded emails set RESEND_API_KEY, INVITE_FROM (a verified sender) and INVITE_ORIGIN (the HTTPS EdCue origin allowed by FRONTEND_URL) on the backend. Keep keys off the frontend. With both sender settings absent, enable Email link (passwordless sign-in) under Firebase Authentication → Email/Password and authorize your frontend domain. This fallback uses Firebase sign-in emails and their sending quota. Preview mode never sends mail.
- Use **Add students** from Workspaces or a teacher dashboard. Pick a class you manage, paste email addresses or upload a CSV with an Email column. When enrollment is open, the form offers to email each waiting student a private message with the class link. Use **Email link** to retry or copy the link yourself. Students who already joined get exam access without a new message. A provider accepting a request does not confirm inbox delivery. Platform admin access alone does not grant access to an institute’s student list.
- Each classroom has one lead teacher and an optional department label. Create and publish inside that classroom. Students join with a code or link. Codes expire in 30 days. Rotating or closing a code preserves current enrollments.
- Request institute verification with the institute name and, optionally, the official website and address. The platform admin sees those details during review.
- Choose **Who can join?** when creating a class. Anyone with the code can join for practice in an open class. In an invitation-only class, use **Add students** to send a link or share the class code privately. The student's verified email must match. Institute admins and assigned teachers can change this setting under **Manage**. Existing classes inherit their previous choice until changed. Current students keep access.
- **Allow student to take exams** approves one student. **Add students** also approves the students you add. Use one verified email per row, up to 150 addresses per import. Check the preview before saving.
- For a graded exam choose one attempt, set a deadline and confirm who can take it before publishing. **All approved students** includes students approved later. **Selected students** lets you search and pick individual approved students. Changing the selection affects new starts. Existing attempts and results are preserved.
- Removing graded access affects future starts. Wait for active exams to finish before removing students, suspending an institution or reassigning a class. Reassign classes before removing a teacher. Transfers with 490 or more combined quiz and subject documents need separate migration work.
- Owner reports give class totals. Lead teachers open their class for detailed reports. Account, enrollment and class-management changes appear in the activity log. The interface shows the most recent 30 events.
- Existing approved accounts retain access to the original dashboard. Original records stay in place. New classroom memberships do not confer access to old shared records. No automatic conversion of old cohorts is included.

## Build and test

Use a recent Node.js release with npm and Java 21 for the emulator. Run these commands from the extracted cloud-quiz-system folder.

```sh
npm ci
npm ci --prefix backend
npm test
npm run lint
npm run build
```

With the Firebase CLI installed, run the database and API checks locally.

```sh
firebase emulators:exec --only firestore --project demo-cloudquiz "npm run test:emulator"
```

The test uses loopback port 8912, a demo project and simulated identity verification. Expected permission denials appear for negative tests. The emulator test also verifies a successful transaction, a rejected stale save, protected results and class access removal.

## Configure a separate staging environment

1. Create a staging Firebase project with email/password and Google sign-in enabled, a Firestore database and authorized frontend domains. Configure an approved platform administrator for a verified project account in the trusted administration environment. Use that account's Firebase UID in the root users collection with role admin and approved true.
2. Copy .env.example to .env.local. Set VITE_FIREBASE_CONFIG to the complete staging Firebase web configuration as a one-line JSON object. Without this override the existing public web configuration is used. Set VITE_BACKEND_URL to the matching API origin.
3. Configure backend/.env from backend/.env.example with matching Firebase Admin credentials and FRONTEND_URL. Use comma-separated exact origins when needed. Add GROQ_API_KEY for live AI. Keep server credentials out of the client bundle and source control.
4. Apply the supplied Firestore rules and indexes to staging. Preserve unrelated indexes in an existing project. Wait for the activeExams collection group index to finish building.
5. Run `npm run dev --prefix backend` and `npm run dev` in separate terminals. Check the API health endpoint, then exercise Google and email verification, class links and exam submission with two unrelated institutes.

## Release sequence

Back up existing data and test restoration first. Preserve the prior release, rules and index definitions. Schedule the change outside active exams. Apply reviewed indexes and rules, deploy the API and then deploy the frontend with its route rewrites. The Render blueprint assumes the cloud-quiz-system directory is inside a repository. The Vercel project root is cloud-quiz-system. Ensure the API host runs the expiry sweeper and monitor failed writes and service errors.

Before admitting real students, run concurrent starts, reconnects, autosaves and submissions at the expected class size. Test representative cameras, browser permissions and interruption recovery. Agree on monitoring notices, data retention, deletion requests, appeal handling and support with each institute. Review flags with a person. If an incident occurs, stop new starts, preserve acknowledged submissions, reconcile active work and restore compatible versions together.

The source package does not provision enterprise identity providers, LMS connections, custom domains or automatic legacy data migration. No production rollout is implied by the local checks.
