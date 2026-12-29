import { classActions } from "../../utils/quickAccess";
import {
  CollegeClasses,
  ClassFilters,
  Activity,
} from "./Institution";
import { createElement, useCallback, useEffect, useState, useRef } from "react";
import { Link } from "react-router-dom";
import {
  FiPlus,
  FiArrowRight,
  FiCopy,
  FiBookOpen,
  FiUsers,
  FiLayers,
  FiHome,
  FiSun,
  FiMoon,
  FiLogOut,
  FiCheck,
  FiRefreshCw,
  FiDownload,
  FiTrash2,
  FiRotateCcw,
  FiX,
} from "react-icons/fi";
import { inspectRoster, rosterView, rosterExport, exportCSV } from "./roster";
import { useStudentTheme } from "../Student/workspaceTools";
import "../../styles/hub.css";
import { recentClass, rememberClass } from "./recentClass";
import { initialWorkspace, leadName } from "./directory.js";
import { landingTab, teachingRooms } from "./tasks";
import { QuizStart, ReviewQueue, HomeSpaces } from "./QuickTasks";
import ExamOverview from "./ExamOverview";
import EdCue from "../../components/EdCue";
import { invitationMessage, studentMessage, teacherCode } from "../../utils/teacherInvitation";

const totalLabel = (n, noun, plural = noun + "s") =>
  n + " " + (n === 1 ? noun : plural);
const date = (n) =>
  new Date(n).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
const link = (code) =>
  import.meta.env.MODE === "demo"
    ? code
    : location.origin + (teacherCode(code) ? "/invite#" : "/workspaces#") + code;
function Copy({
  value,
  label = import.meta.env.MODE === "demo" ? "Copy code" : "Copy link",
}) {
  const [copied, set] = useState(false),
    [fallback, show] = useState(false);
  return (
    <>
      {fallback && (
        <input
          aria-label="Invitation link"
          readOnly
          onFocus={(e) => e.target.select()}
          value={value}
        />
      )}
      <button
        type="button"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(value);
            set(true);
            setTimeout(() => set(false), 1800);
          } catch {
            show(true);
          }
        }}
      >
        {copied ? <FiCheck /> : <FiCopy />}
        {copied ? "Copied" : label}
      </button>
    </>
  );
}

export default function WorkspaceHub({
  request,
  accountId,
  recentStorage,
  email,
  leave,
  open: enterRoom,
  invitation = "",
  studentClass = "",
  onJoined,
  legacy,
  preview = false,
  sampleDashboard,
}) {
  const [dark, toggle] = useStudentTheme();
  const [teacherFirst, preferTeaching] = useState(false);
  const [data, set] = useState(null),
    [busy, wait] = useState(false),
    [error, fail] = useState(""),
    [status, say] = useState("");
  const [selected, pick] = useState(""),
    [cid, choose] = useState(""),
    [chosenTab, view] = useState("");
  const [code, enter] = useState(invitation),
    [invite, confirmInvite] = useState(null);
  const [panel, show] = useState(invitation ? "join" : "");
  const [initialAccess, setInitialAccess] = useState("");
  function manageRoom(id, access = "") {
    setInitialAccess(access);
    choose(id);
  }
  const lock = useRef(false);
  const dialog = useRef(null);
  const space = data?.spaces.find((s) => s.id === selected);
  const tab = chosenTab || landingTab(space);
  const canCreateQuiz = space && teachingRooms(space).length > 0;
  const recent = recentClass(data?.spaces, accountId, recentStorage);
  function open(room, path) {
    try {
      enterRoom(room, path);
      rememberClass(accountId, room.id, recentStorage);
    } catch (e) {
      fail(e.message);
    }
  }
  const room = space?.rooms.find((r) => r.id === cid);
  const owner = space?.role === "owner",
    teach = owner || space?.role === "teacher";
  const staff = space?.staff || [];
  const platform = selected === "platform";
  const [confirmation, ask] = useState(null);
  const [typedName, typeName] = useState("");
  const trash = data?.trash || [];
  const inTrash = selected === "trash";
  const select = useCallback((id, roomId = "", nextTab = "") => {
    pick(id);
    setInitialAccess("");
    choose(roomId);
    view(roomId ? "classes" : nextTab);
    show("");
    fail("");
    say("");
  }, []);
  function addStudents(id, wid = space.id) {
    select(wid, id);
    show("roster");
  }
  function close() {
    show("");
    confirmInvite(null);
    fail("");
    ask(null);
  }
  function clearInvite() {
    enter("");
    onJoined?.();
  }
  useEffect(() => {
    let mounted = true;
    request({ action: "home" })
      .then((result) => {
        if (!mounted) return;
        set(result);
        pick(
          initialWorkspace(
            result,
            recentClass(result.spaces, accountId, recentStorage),
            invitation,
          ),
        );
        if (studentClass === "choose" && !invitation) {
          pick("");
          show("chooseClass");
        } else if (studentClass && !invitation) {
          const managed = result.spaces.find((s) =>
            s.rooms.some((c) => c.id === studentClass && c.people && c.roster),
          );
          if (managed) {
            select(managed.id, studentClass);
            show("roster");
          } else {
            fail("This class is unavailable. Ask the institute admin or the assigned teacher to add students.");
          }
        }
        if (!invitation && !result.spaces.length && !preview) {
          try {
            const key = "cq:intent:" + accountId;
            preferTeaching(sessionStorage.getItem(key) === "teacher");
            sessionStorage.removeItem(key);
          } catch {
            // The choices also work in browsers without storage.
          }
        }
      })
      .catch((e) => {
        if (mounted) fail(e.message);
      });
    return () => {
      mounted = false;
    };
  }, [request, invitation, preview, accountId, recentStorage, studentClass, select]);
  useEffect(() => {
    if (panel) dialog.current?.showModal();
    else dialog.current?.close();
  }, [panel]);
  async function act(action, extra = {}, message = "Changes saved") {
    if (lock.current) return;
    lock.current = true;
    wait(true);
    fail("");
    say("");
    try {
      const out = await request({
        action,
        wid: space?.id,
        cid: room?.id,
        ...extra,
      });
      if (action === "preview") {
        confirmInvite(out);
        return;
      }
      if (action === "join") {
        clearInvite();
        if (out.platformTeacher) {
          window.location.replace("/teacher");
          return;
        }
      }
      close();
      const refreshed =
        action === "home" ? out : await request({ action: "home" });
      set(refreshed);
      if (action === "deleteWorkspace" || action === "deleteClass")
        select("trash");
      else if (action === "invite") select(space.id, "", "staff");
      else if (action === "createClass" && extra.joining === "invited" &&
        refreshed.spaces.find((s) => s.id === out.wid)?.rooms.some((c) => c.id === out.cid && c.roster))
        addStudents(out.cid, out.wid);
      else if (out.wid) select(out.wid, out.cid);
      else if (space && !refreshed.spaces.some((s) => s.id === space.id))
        select("");
      else if (
        room &&
        !refreshed.spaces
          .find((s) => s.id === space.id)
          ?.rooms.some((r) => r.id === room.id)
      )
        select(space.id);
      if (!preview && (action === "studentReminder" || (action === "roster" && extra.notify)))
        say(studentMessage(out.mail));
      else say(action === "invite" && !preview ? invitationMessage(out) : message);
    } catch (e) {
      fail(e.message);
    } finally {
      wait(false);
      lock.current = false;
    }
  }
  function confirm(title, detail, action, args, name) {
    typeName("");
    fail("");
    ask({ title, detail, action, args, name });
    show("confirm");
  }
  const title = {
    quiz: "Create a quiz",
    personal: "Create a teaching workspace",
    institute: "Create your institute",
    join: "Join with an invitation",
    class: "Create a class",
    invite: "Invite a teacher",
    chooseClass: "Add students",
    roster: "Add students to " + (room?.name || "class"),
    transfer: "Reassign class",
    notice: "Class announcement",
    confirm: confirmation?.title,
  }[panel];
  function submit(e) {
    e.preventDefault();
    const form = Object.fromEntries(new FormData(e.currentTarget));
    if (panel === "confirm") {
      const { action, args, name } = confirmation;
      if (name && typedName !== name) return;
      return act(
        action,
        name ? { ...args, confirmName: typedName } : args,
        {
          deleteWorkspace: "Workspace moved to Trash",
          deleteClass: "Class moved to Trash",
          restoreWorkspace:
            "Workspace restored. Previous invitations remain closed.",
          restoreClass: "Class restored. Use Generate new code to reopen enrollment.",
        }[action],
      );
    }
    if (panel === "join")
      return act(invite ? "join" : "preview", { code }, "Invitation accepted");
    if (["personal", "institute"].includes(panel))
      return act(
        "create",
        { ...form, kind: panel },
        panel === "personal"
          ? "Your workspace is ready"
          : "Request submitted for verification",
      );
    return act(
      panel === "class" ? "createClass" : panel,
      form,
      {
        invite: preview
          ? "Invitation ready. Copy the private code below."
          : "Invitation ready. Copy the private link below.",
        class: "Class created",
        notice: "Announcement posted",
      }[panel],
    );
  }
  const joinButton = (
    <button type="button" onClick={() => show("join")}>
      <FiPlus />
      Join with code
    </button>
  );
  const warning = error && (
    <div role="alert" className="hubError">
      {error}
    </div>
  );
  const managedClasses = data?.spaces.flatMap((s) =>
    s.rooms.filter((c) => c.people && c.roster).map((c) => ({ space: s, room: c })),
  ) || [];
  const ownerTools = owner && space.kind === "institute";
  return (
    <div className={"hub" + (dark ? " dim" : "")}>
      <header>
        <div>
          <button
            className="brand"
            aria-label="EdCue home"
            onClick={() => select("")}
          >
            <EdCue withName />
          </button>
          <div className="actions">
            <span className="who" title={email}>{email}</span>
            <button
              title="Refresh"
              aria-label="Refresh"
              onClick={() => act("home", {}, "Up to date")}
            >
              <FiRefreshCw />
            </button>
            <button
              aria-label={dark ? "Light mode" : "Dark mode"}
              onClick={toggle}
            >
              {dark ? <FiSun /> : <FiMoon />}
            </button>
            <button onClick={leave}>
              <FiLogOut />
              Sign out
            </button>
          </div>
        </div>
      </header>
      <div className="hubGrid">
        <nav aria-label="Workspaces">
          <button
            className={!selected ? "selected" : ""}
            onClick={() => select("")}
          >
            <FiHome />
            {data?.spaces.length ? "Home" : "Get started"}
          </button>
          {managedClasses.length > 0 && (
            <button onClick={() => show("chooseClass")}><FiUsers /> Add students</button>
          )}
          <small>Workspaces</small>
          {data?.spaces.map((s) => (
            <button
              key={s.id}
              className={selected === s.id ? "selected" : ""}
              onClick={() => select(s.id)}
            >
              <span className="monogram">{s.name[0].toUpperCase()}</span>
              {s.name}
            </button>
          ))}
          {(inTrash ||
            trash.length > 0 ||
            data?.spaces.some((s) =>
              ["owner", "teacher"].includes(s.role),
            )) && (
            <button
              className={inTrash ? "selected" : ""}
              onClick={() => select("trash")}
            >
              <FiTrash2 /> Trash{trash.length > 0 ? " · " + trash.length : ""}
            </button>
          )}
          {data?.platform && (
            <button
              className={platform ? "selected" : ""}
              onClick={() => select("platform")}
            >
              <FiLayers />
              Platform admin
            </button>
          )}
          {(data?.legacy || legacy) && !preview && (
            <a href={"/" + (data?.legacy || legacy)}>
              <FiBookOpen />
              Original dashboard
            </a>
          )}
          {preview &&
            sampleDashboard &&
            data &&
            (sampleDashboard === "admin" || !data.spaces.length) && (
              <Link to={"/" + sampleDashboard}>
                <FiBookOpen />
                Original {sampleDashboard} dashboard
              </Link>
            )}
        </nav>
        <main aria-busy={busy}>
          {status && (
            <div className="hubStatus" role="status">
              {status}
              <button onClick={() => say("")} aria-label="Dismiss">
                <FiX />
              </button>
            </div>
          )}
          {!panel && warning}
          {!data && (
            <p>
              {error ? "Refresh to try again." : "Loading your workspaces…"}
            </p>
          )}
          {data && !selected && (
            <>
              <h1>
                {recent || data.legacy || data.spaces.length || data.platform
                  ? "Welcome back"
                  : "Where would you like to start?"}
              </h1>
              {recent && (
                <section className="hubResume">
                  <div>
                    <small>Last opened · {recent.space.name}</small>
                    <h2>{recent.room.name}</h2>
                    <p>
                      {recent.room.role === "teacher" ? "Teacher" : "Student"}
                    </p>
                  </div>
                  <div className="resumeActions">
                    <button className="mainAction" onClick={() => open(recent.room)}>
                      Continue to class <FiArrowRight />
                    </button>
                    {!preview && classActions(recent.room.role).map(([label, path]) => (
                      <button key={path} onClick={() => open(recent.room, path)}>{label}</button>
                    ))}
                  </div>
                </section>
              )}
              {!recent && data.legacy && !preview && (
                <a className="mainAction" href={"/" + data.legacy}>
                  Open {data.legacy} dashboard <FiArrowRight />
                </a>
              )}
              <HomeSpaces data={data} select={select} />
              <details
                className="setupChoices"
                open={!data.spaces.length && !data.platform}
              >
                <summary>Join a class or create a workspace</summary>
                <div className="hubList choices">
                  {[
                    [
                      "join",
                      FiBookOpen,
                      "Join a class",
                      "Enter a class code or accept a teacher invitation.",
                    ],
                    [
                      "personal",
                      FiPlus,
                      "Teach independently",
                      "Create a private workspace and invite your first class.",
                    ],
                    [
                      "institute",
                      FiLayers,
                      "Create your institute",
                      "Manage teachers, departments and students.",
                    ],
                  ]
                    .sort(([a], [b]) =>
                      teacherFirst
                        ? Number(b === "personal") - Number(a === "personal")
                        : 0,
                    )
                    .map(([key, Icon, name, text]) => (
                      <button key={key} onClick={() => show(key)}>
                        <i>{createElement(Icon)}</i>
                        <span>
                          <b>{name}</b>
                          <p>{text}</p>
                        </span>
                        <FiArrowRight />
                      </button>
                    ))}
                </div>
              </details>
            </>
          )}
          {inTrash && (
            <Trash
              items={trash}
              confirm={confirm}
              select={select}
              busy={busy}
            />
          )}
          {platform && data?.platform && (
            <>
              <small>Platform admin</small>
              <h1>Workspace overview</h1>
              <div className="actions">
                <Link to="/admin?tab=create"><FiPlus /> Invite teacher</Link>
                <button onClick={() => show("chooseClass")}><FiUsers /> Add students</button>
              </div>
              <p>
                Verify each representative independently before activating their
                workspace. Individual teachers can start without approval.
              </p>
              <div className="hubStats">
                <span>
                  <b>{data.platform.length}</b>Workspaces
                </span>
                <span>
                  <b>
                    {data.platform.filter((s) => s.state === "pending").length}
                  </b>
                  Awaiting review
                </span>
                <span>
                  <b>
                    {data.platform.filter((s) => s.kind === "personal").length}
                  </b>
                  Personal
                </span>
              </div>
              <ReviewQueue entries={data.platform}>
                {(s) => (
                  <div className="hubRow" key={s.id}>
                    <span>
                      <b>{s.name}</b>
                      <p>
                        {s.email} · {s.state}
                        {s.createdAt ? " · " + date(s.createdAt) : ""}
                      </p>
                      {s.website && <p>{s.website}</p>}
                      {s.address && <p>{s.address}</p>}
                    </span>
                    <div className="actions">
                      {s.canReview === false && (
                        <p>
                          A different platform admin must review your
                          institution.
                        </p>
                      )}
                      {s.canReview !== false && s.state !== "active" && (
                        <button
                          onClick={() =>
                            confirm(
                              "Activate institution?",
                              s.email +
                                " will manage " +
                                s.name +
                                ". Confirm you verified their authority.",
                              "review",
                              { wid: s.id, state: "active" },
                            )
                          }
                        >
                          Activate
                        </button>
                      )}
                      {s.canReview !== false &&
                        ["active", "pending"].includes(s.state) && (
                          <button
                            onClick={() =>
                              confirm(
                                s.state === "active"
                                  ? "Suspend institution?"
                                  : "Decline request?",
                                s.name +
                                  " will be unavailable to all its members. Check for ongoing exams first.",
                                "review",
                                {
                                  wid: s.id,
                                  state:
                                    s.state === "active"
                                      ? "suspended"
                                      : "declined",
                                },
                              )
                            }
                          >
                            {s.state === "active" ? "Suspend" : "Decline"}
                          </button>
                        )}
                    </div>
                  </div>
                )}
              </ReviewQueue>
            </>
          )}
          {space && (
            <>
              <div className="hubRow heading">
                <span>
                  <small>
                    {space.role === "owner" && space.kind === "institute"
                      ? "Institute admin"
                      : (space.kind === "personal"
                          ? "Personal workspace"
                          : "Institution") +
                        " · " +
                        space.role}
                  </small>
                  <h1>{space.name}</h1>
                </span>
                <div className="actions">
                  {ownerTools &&
                    !room &&
                    space.state === "active" &&
                    tab === "classes" && (
                      <button onClick={() => show("invite")}>
                        <FiUsers /> Invite teacher
                      </button>
                    )}
                  {(!teach || !space.rooms.length) && joinButton}
                  {teach && space.state === "active" && (
                    <button
                      className={
                        canCreateQuiz && !ownerTools ? "" : "mainAction"
                      }
                      onClick={() => show("class")}
                    >
                      <FiPlus />
                      New class
                    </button>
                  )}
                  {canCreateQuiz && (!room || room.role === "teacher") && (
                    <button
                      className={ownerTools ? "" : "mainAction"}
                      onClick={() => show("quiz")}
                    >
                      <FiPlus /> Create quiz
                    </button>
                  )}
                </div>
              </div>
              {space.state !== "active" ? (
                <section>
                  <h2>
                    {space.state === "pending"
                      ? "Verification pending"
                      : "Workspace " + space.state}
                  </h2>
                  <p>
                    {space.state === "pending"
                      ? "Your request is with the platform administrator. You can teach in a personal workspace while you wait."
                      : "Contact the platform administrator for help."}
                  </p>
                  <button onClick={() => select("")}>Get started</button>
                </section>
              ) : (
                <>
                  <div className="hubTabs">
                    {[
                      ["classes", "Classes"],
                      ["exams", "Exams"],
                      ...(ownerTools
                        ? [
                            [
                              "staff",
                              space.invites.length
                                ? "Teachers · " +
                                  space.invites.length +
                                  " invited"
                                : "Teachers",
                            ],
                          ]
                        : []),
                      ...(teach ? [["reports", "Reports"]] : []),
                      ...(owner ? [["events", "Activity"]] : []),
                    ].map(([key, text]) => (
                      <button
                        key={key}
                        aria-pressed={tab === key}
                        onClick={() => {
                          view(key);
                          choose("");
                        }}
                      >
                        {text}
                      </button>
                    ))}
                  </div>
                  {tab === "exams" && (
                    <ExamOverview
                      key={space.id}
                      space={space}
                      request={request}
                      open={open}
                      manage={(id) => select(space.id, id)}
                      preview={preview}
                    />
                  )}
                  {tab === "classes" && !room && (
                    <>
                      {!space.rooms.length && (
                        <section className="zero">
                          <FiBookOpen />
                          <h2>
                            {teach
                              ? "Create your first class"
                              : "No classes yet"}
                          </h2>
                          <p>
                            {teach
                              ? "Each class has its own quizzes, messages and gradebook."
                              : "Ask your teacher for a class code."}
                          </p>
                          {teach ? (
                            <button
                              className="mainAction"
                              onClick={() => show("class")}
                            >
                              Create class
                            </button>
                          ) : (
                            joinButton
                          )}
                        </section>
                      )}
                      {ownerTools && space.rooms.length > 0 ? (
                        <CollegeClasses
                          key={space.id}
                          space={space}
                          manage={manageRoom}
                          addStudents={addStudents}
                          open={open}
                        />
                      ) : (
                        space.rooms.length > 0 && (
                          <ClassFilters key={space.id} rooms={space.rooms}>
                            {(visible) => (
                              <div className="hubList">
                                {visible.map((c) => (
                                  <div className="hubRow" key={c.id}>
                                    <span>
                                      <b>{c.name}</b>
                                      <p>
                                        {c.department && c.department + " · "}
                                        {c.role === "student"
                                          ? c.eligible
                                            ? "Approved for exams"
                                            : "Practice access"
                                          : totalLabel(
                                              c.people.filter(
                                                (p) => p.role === "student",
                                              ).length,
                                              "student",
                                            ) +
                                            " · " +
                                            totalLabel(
                                              c.quizzes,
                                              "quiz",
                                              "quizzes",
                                            )}
                                      </p>
                                    </span>
                                    <div className="actions">
                                      {c.roster && (
                                        <button onClick={() => addStudents(c.id)}>Add students</button>
                                      )}
                                      {c.people && (
                                        <button
                                          onClick={() => manageRoom(c.id)}
                                        >
                                          Manage
                                        </button>
                                      )}
                                      {c.role && (
                                        <button
                                          className="mainAction"
                                          onClick={() => open(c)}
                                        >
                                          Open class <FiArrowRight />
                                        </button>
                                      )}
                                    </div>
                                  </div>
                                ))}
                              </div>
                            )}
                          </ClassFilters>
                        )
                      )}
                    </>
                  )}
                  {tab === "classes" && room && (
                    <>
                      <button className="textButton" onClick={() => choose("")}>
                        ← All classes
                      </button>
                      <div className="hubRow">
                        <span>
                          <h2>{room.name}</h2>
                          <p>
                            {[
                              room.department,
                              room.people && "Lead teacher · " + leadName(room),
                            ]
                              .filter(Boolean)
                              .join(" · ")}
                          </p>
                        </span>
                        {room.role && (
                          <button
                            className="mainAction"
                            onClick={() => open(room)}
                          >
                            {ownerTools && room.role === "teacher"
                              ? "Teach class"
                              : "Open class"}{" "}
                            <FiArrowRight />
                          </button>
                        )}
                      </div>
                      {ownerTools && !room.role && (
                        <p>
                          You manage students and reports for this class.{" "}
                          {leadName(room)} teaches it. Reassign the class to
                          change who can edit quizzes.
                        </p>
                      )}
                      {room.role === "student" && !room.people ? (
                        <p>
                          {room.eligible
                            ? "You are approved for exams."
                            : "You can join practice quizzes now. Ask your teacher about graded exam access."}
                        </p>
                      ) : (
                        <ClassManager
                          key={room.id}
                          initialAccess={initialAccess}
                          rosterOnly={room.rosterOnly ?? space.rosterOnly}
                          {...{ room, act, show, ownerTools, confirm, busy }}
                        />
                      )}
                    </>
                  )}
                  {tab === "staff" && ownerTools && (
                    <>
                      <div className="hubRow">
                        <h2>Teaching team</h2>
                        <button
                          className="mainAction"
                          onClick={() => show("invite")}
                        >
                          <FiPlus />
                          Invite teacher
                        </button>
                      </div>
                      <div className="hubList">
                        {staff.map((t) => (
                          <div className="hubRow" key={t.id}>
                            <span>
                              <b>{t.name}</b>
                              <p>
                                {t.email} · {t.role}
                              </p>
                            </span>
                            {t.role === "teacher" && (
                              <button
                                onClick={() =>
                                  confirm(
                                    "Remove teaching rights?",
                                    t.email +
                                      " will lose permission to create classes here.",
                                    "removeStaff",
                                    { uid: t.id },
                                  )
                                }
                              >
                                Remove
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                      {space.invites.length > 0 && (
                        <>
                          <h2>Pending invitations</h2>
                          {space.invites.map((i) => (
                            <div key={i.id} className="hubRow">
                              <span>
                                {i.email}
                                <p>Expires {date(i.expires)}</p>
                              </span>
                              <div className="actions">
                                <Copy value={link(i.id)} />
                                {!preview && (
                                  <button disabled={busy} onClick={() => confirm(
                                    "Resend invitation?",
                                    "Send a new link to " + i.email + " and disable the previous link.",
                                    "invite", { email: i.email },
                                  )}>Resend</button>
                                )}
                                <button
                                  onClick={() =>
                                    act(
                                      "revoke",
                                      { code: i.id },
                                      "Invitation withdrawn",
                                    )
                                  }
                                >
                                  Cancel invitation
                                </button>
                              </div>
                            </div>
                          ))}
                        </>
                      )}
                    </>
                  )}
                  {tab === "reports" && teach && (
                    <ClassFilters
                      key={space.id}
                      rooms={space.rooms.filter((c) => c.people)}
                    >
                      {(filtered) => (
                        <Reports
                          rooms={filtered}
                          open={open}
                          manage={(id) => select(space.id, id)}
                        />
                      )}
                    </ClassFilters>
                  )}
                  {tab === "events" && owner && (
                    <Activity key={space.id} events={space.events} />
                  )}
                </>
              )}
              {owner &&
                !room &&
                tab === "classes" &&
                space.state !== "suspended" && (
                  <details className="workspaceSettings">
                    <summary>Workspace settings</summary>
                    <p>
                      Move this workspace and its classes to Trash. You can
                      restore them later.
                    </p>
                    <button
                      className="danger"
                      disabled={busy}
                      onClick={() =>
                        confirm(
                          "Delete workspace?",
                          "Members will lose access to this workspace and all its classes. You can restore it from Trash with student lists and results intact. All current invitations and class codes will stop working.",
                          "deleteWorkspace",
                          { wid: space.id },
                          space.name,
                        )
                      }
                    >
                      <FiTrash2 /> Delete workspace
                    </button>
                  </details>
                )}
            </>
          )}
        </main>
      </div>
      <dialog
        ref={dialog}
        onCancel={(e) => {
          e.preventDefault();
          if (!busy) {
            if (panel === "join") clearInvite();
            close();
          }
        }}
        aria-labelledby="hub-title"
      >
        <div className="hubRow">
          <h2 id="hub-title">{title}</h2>
          <button
            disabled={busy}
            onClick={() => {
              if (panel === "join") clearInvite();
              close();
            }}
            aria-label="Close"
          >
            <FiX />
          </button>
        </div>
        {panel && warning}
        {panel === "chooseClass" ? (
          <div className="classPicker">
            {managedClasses.length ? (
              <>
                <p>Choose a class to add student emails and approve exam access.</p>
                {managedClasses.map(({ space: s, room: c }) => (
                  <button className="hubRow" key={c.id} onClick={() => addStudents(c.id, s.id)}>
                    <span>{c.name} · {s.name}</span>
                    <FiArrowRight />
                  </button>
                ))}
              </>
            ) : (
              <>
                <p>Only institute owners and assigned teachers can add students to a class.
                  Create a class in your own workspace or ask an institute owner to assign you one.</p>
                {data?.spaces.filter((s) =>
                  s.state === "active" && ["owner", "teacher"].includes(s.role)
                ).map((s) => (
                  <button key={s.id} onClick={() => { select(s.id); show("class"); }}>
                    Create class in {s.name}
                  </button>
                ))}
                <button className="mainAction" onClick={() => select("")}>Open workspaces</button>
              </>
            )}
          </div>
        ) : panel === "quiz" && space ? (
          <QuizStart space={space} current={room} open={open} close={close} />
        ) : panel === "roster" && room?.roster ? (
          <Roster
            existing={room.roster}
            busy={busy}
            canEmail={!!room.code && !preview}
            upload={(emails, notify) => act("roster", { emails, notify },
              "Student list updated. " + (room.code
                ? "Share the class code or link with your students."
                : "Generate a class code and share it with your students."),
            )}
          />
        ) : (
          <form key={panel} onSubmit={submit}>
            {panel === "confirm" && <p>{confirmation?.detail}</p>}
            {panel === "confirm" && confirmation?.name && (
              <label>
                Type <b className="confirmName">{confirmation.name}</b> to
                confirm
                <input
                  autoComplete="off"
                  spellCheck={false}
                  required
                  value={typedName}
                  onChange={(e) => typeName(e.target.value)}
                />
              </label>
            )}
            {["class", "personal", "institute"].includes(panel) && (
              <label>
                {panel === "class"
                  ? "Class name"
                  : panel === "personal"
                    ? "Workspace name"
                    : "Institute name"}
                <input
                  name="name"
                  maxLength={80}
                  placeholder={
                    panel === "class"
                      ? "Network fundamentals · 7A"
                      : panel === "personal"
                        ? "My classes"
                        : "College or training centre"
                  }
                  required
                />
              </label>
            )}
            {panel === "institute" && (
              <>
                <label>
                  Official website (optional)
                  <input name="website" type="url" placeholder="https://school.edu" maxLength={254} />
                </label>
                <label>
                  Institute address (optional)
                  <input name="address" maxLength={250} placeholder="Street, city and country" />
                </label>
                <p>A platform admin will review your request using {email}.</p>
              </>
            )}
            {panel === "class" && (
              <>
                <label>
                  Department or subject (optional)
                  <input name="department" maxLength={80} />
                </label>
                <fieldset className="joiningOptions">
                  <legend>Who can join?</legend>
                  <label>
                    <input type="radio" name="joining" value="open" defaultChecked={!space.rosterOnly} required />
                    <span>Anyone with the class code
                      <p>Students can join and practise right away.</p>
                    </span>
                  </label>
                  <label>
                    <input type="radio" name="joining" value="invited" defaultChecked={space.rosterOnly} />
                    <span>Only invited students
                      <p>Add their emails after creating the class, then share the code.</p>
                    </span>
                  </label>
                </fieldset>
              </>
            )}
            {((panel === "class" && ownerTools) || panel === "transfer") && (
              <label>
                Class teacher
                <select
                  name={panel === "transfer" ? "uid" : "teacher"}
                  required
                  defaultValue={
                    panel === "class"
                      ? staff.find((t) => t.role === "owner")?.id || ""
                      : ""
                  }
                >
                  <option value="" disabled>
                    Choose a teacher
                  </option>
                  {staff
                    .filter((t) => panel === "class" || t.id !== room?.teacher)
                    .map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name} · {t.email}
                        {t.role === "owner" ? " (you)" : ""}
                      </option>
                    ))}
                </select>
              </label>
            )}
            {panel === "transfer" && (
              <p>
                The new teacher receives the class materials and reports. The
                previous teacher loses class access.
              </p>
            )}
            {panel === "invite" && (
              <>
                <label>
                  Teacher email
                  <input name="email" type="email" required />
                </label>
                <p>
                  {preview
                    ? "No email is sent in preview. Use instructor@example.edu and switch to Invited teacher."
                    : "We’ll email a link to create an account or sign in. It works once for this address and expires in seven days."}
                </p>
              </>
            )}
            {panel === "notice" && (
              <>
                <label>
                  Title
                  <input name="title" maxLength={80} required />
                </label>
                <label>
                  Announcement
                  <textarea name="message" maxLength={1000} required />
                </label>
              </>
            )}
            {panel === "join" &&
              (!invite ? (
                <label>
                  Class or invitation code
                  <input
                    required
                    value={code}
                    onChange={(e) =>
                      enter(e.target.value.trim().split("#").pop())
                    }
                    placeholder="Paste a link or code"
                  />
                </label>
              ) : (
                <p>
                  Join <b>{invite.room || invite.workspace}</b> as a{" "}
                  {invite.role}
                  {invite.room ? " in " + invite.workspace : ""} with {email}?
                </p>
              ))}
            {panel === "confirm" && (
              <button type="button" disabled={busy} onClick={close}>
                Cancel
              </button>
            )}
            <button
              className={
                confirmation?.name ? "mainAction danger" : "mainAction"
              }
              disabled={
                busy ||
                (!!confirmation?.name && typedName !== confirmation.name)
              }
            >
              {busy
                ? "Working…"
                : panel === "join"
                  ? invite
                    ? "Accept invitation"
                    : "Check invitation"
                  : {
                      confirm: confirmation?.name
                        ? "Move to Trash"
                        : confirmation?.action?.startsWith("restore")
                          ? "Restore"
                          : "Confirm",
                      class: "Create class",
                      institute: "Request verification",
                      personal: "Create workspace",
                      notice: "Post announcement",
                      invite: preview ? "Create invitation" : "Send invitation",
                      transfer: "Reassign class",
                    }[panel]}{" "}
              <FiArrowRight />
            </button>
          </form>
        )}
      </dialog>
    </div>
  );
}

export function Trash({ items, confirm, select, busy }) {
  return (
    <>
      <small>Workspaces</small>
      <h1>Trash</h1>
      <p>
        Restoring an item brings back its members, materials and results. Old
        invitations and class codes stay disabled.
      </p>
      {!items.length && (
        <section className="zero">
          <FiTrash2 />
          <h2>Trash is empty</h2>
          <p>
            Deleted workspaces and classes you can restore will appear here.
          </p>
        </section>
      )}
      <div className="hubList">
        {items.map((item) => {
          const {
            wid,
            cid,
            name,
            workspace,
            department,
            deletedAt,
            state,
            kind,
          } = item;
          const type = cid ? "class" : "workspace";
          return (
            <div className="hubRow" key={type + (cid || wid)}>
              <span>
                <small>
                  {cid
                    ? "Class"
                    : kind === "institute"
                      ? "Institution"
                      : "Personal workspace"}
                </small>
                <h2>{name}</h2>
                <p>
                  {[
                    workspace,
                    department,
                    "Deleted " + date(deletedAt),
                    state && state !== "active" && state,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              </span>
              <div className="actions">
                {cid && (
                  <button onClick={() => select(wid)}>View workspace</button>
                )}
                <button
                  disabled={busy}
                  aria-label={"Restore " + type + " " + name}
                  onClick={() =>
                    confirm(
                      "Restore " + type + "?",
                      cid
                        ? name +
                            " will be available to its existing members in " +
                            workspace +
                            ". Create a new code for new students."
                        : name +
                            " will return to its previous status (" +
                            state +
                            "). Classes deleted separately will stay in Trash.",
                      cid ? "restoreClass" : "restoreWorkspace",
                      { wid, cid },
                    )
                  }
                >
                  <FiRotateCcw /> Restore
                </button>
              </div>
            </div>
          );
        })}
      </div>
      <button onClick={() => select("")}>Back to home</button>
    </>
  );
}

function ClassManager({
  room,
  busy,
  act,
  show,
  ownerTools,
  confirm,
  rosterOnly,
  initialAccess,
}) {
  const [search, filter] = useState("");
  const [access, chooseAccess] = useState(initialAccess);
  const { students, pending, eligible, visible, waiting } = rosterView(
    room,
    search,
    access,
  );
  return (
    <>
      <section>
        <div className="hubRow">
          <span>
            <small>Class code</small>
            <h2>{room.code || "Enrollment closed"}</h2>
            {room.code && <p>Expires {date(room.codeExpires)}</p>}
          </span>
          <div className="actions">
            {room.code && <Copy key={room.code} value={link(room.code)} />}
            <button
              onClick={() =>
                confirm(
                  "Generate a new code?",
                  "The previous link will stop working.",
                  "rotate",
                  {},
                )
              }
            >
              Generate new code
            </button>
            {room.code && (
              <button
                onClick={() =>
                  confirm(
                    "Close enrollment?",
                    "Current students will keep access.",
                    "close",
                    {},
                  )
                }
              >
                Close enrollment
              </button>
            )}
          </div>
        </div>
        <div className="hubRow joiningSummary">
          <div>
            <small>Who can join?</small>
            <p>{rosterOnly ? "Only invited students" : "Anyone with the class code"}</p>
            {rosterOnly && <p>Add students by email. They must use that address to join with the link or code.</p>}
          </div>
          <button onClick={() => confirm(
            rosterOnly ? "Let anyone with the code join?" : "Allow only invited students?",
            (rosterOnly
              ? "Anyone with a valid code can join for practice."
              : "New students will need the code and an email on your student list.") +
              " This applies to existing links. Current students keep their access.",
            "classJoining",
            { joining: rosterOnly ? "open" : "invited" },
          )}>Change</button>
        </div>
      </section>
      <div className="hubRow">
        <h2>Students · {students.length}</h2>
        <div className="actions">
          <button onClick={() => show("notice")}>Post notice</button>
          <button onClick={() => show("roster")} className="mainAction">
            <FiUsers />
            Add students
          </button>
        </div>
      </div>
      {!rosterOnly && !students.length && !pending.length && (
        <p>Share the code for practice. Approve students here for graded exams.</p>
      )}
      {(students.length + pending.length > 0 || search || access) && (
        <div className="deptFilters scheduleFilters">
          <div>
            <FiUsers aria-hidden="true" />
            <input
              type="search"
              aria-label="Search students"
              value={search}
              placeholder="Student name or email"
              onChange={(e) => filter(e.target.value)}
            />
          </div>
          <select
            aria-label="Filter students by access"
            value={access}
            onChange={(e) => chooseAccess(e.target.value)}
          >
            <option value="">
              All students ({students.length + pending.length})
            </option>
            <option value="exam">Approved for exams ({eligible})</option>
            <option value="practice">
              Practice only ({students.length - eligible})
            </option>
            <option value="pending">Waiting to join ({pending.length})</option>
          </select>
          <button
            disabled={!visible.length && !waiting.length}
            onClick={() =>
              exportCSV("class-roster", rosterExport(visible, waiting))
            }
          >
            <FiDownload />
            Export CSV
          </button>
        </div>
      )}
      {(search || access) && !visible.length && !waiting.length && (
        <div className="hubRow">
          <p>No matching students.</p>
          <button
            onClick={() => {
              filter("");
              chooseAccess("");
            }}
          >
            Clear filters
          </button>
        </div>
      )}
      <div className="hubList">
        {visible.map((p) => (
          <div key={p.id} className="hubRow">
            <span>
              <b>{p.name}</b>
              <p>
                {p.email} · {p.eligible ? "Approved for exams" : "Practice only"}
              </p>
            </span>
            <div className="actions">
              {p.eligible ? (
                <button
                  onClick={() =>
                    confirm(
                      "Remove exam access?",
                      p.email + " will keep practice access.",
                      "restrict",
                      { email: p.email },
                    )
                  }
                >
                  Practice only
                </button>
              ) : (
                <button
                  onClick={() =>
                    act(
                      "roster",
                      { emails: [p.email] },
                      "Student approved for exams",
                    )
                  }
                >
                  Allow student to take exams
                </button>
              )}
              <button
                onClick={() =>
                  confirm(
                    "Remove student?",
                    p.email +
                      " will lose class access. Existing results will be retained.",
                    "remove",
                    { email: p.email },
                  )
                }
              >
                Remove
              </button>
            </div>
          </div>
        ))}
        {waiting.map((email) => (
          <div key={email} className="hubRow">
            <span>
              {email}
              <p>Waiting to join</p>
            </span>
            {room.code && import.meta.env.MODE !== "demo" && (
              <button disabled={busy} onClick={() => confirm(
                "Email the class link?", "Send the current class invitation to " + email + ".",
                "studentReminder", { emails: [email] },
              )}>Email link</button>
            )}
            <button
              onClick={() =>
                confirm(
                  "Remove this email from the student list?",
                  email + " will need to be added again for graded exams.",
                  "restrict",
                  { email },
                )
              }
            >
              Remove
            </button>
          </div>
        ))}
      </div>
      <div className="actions classManagement">
        {ownerTools && (
          <button onClick={() => show("transfer")}>Reassign class</button>
        )}
        <button
          className="danger"
          onClick={() =>
            confirm(
              "Delete class?",
              "Students will lose access and the class code will stop working. The student list, quizzes and results will stay in Trash until you restore the class.",
              "deleteClass",
              { cid: room.id },
              room.name,
            )
          }
        >
          <FiTrash2 /> Delete class
        </button>
      </div>
    </>
  );
}

function Roster({ upload, busy, existing, canEmail }) {
  const [notify, setNotify] = useState(canEmail);
  const [text, set] = useState(""),
    [error, fail] = useState("");
  const parsed = inspectRoster(text);
  const enrolled = new Set(existing);
  const additions = parsed.emails.filter((email) => !enrolled.has(email));
  const blocked =
    busy ||
    !!error ||
    !additions.length ||
    parsed.invalid > 0 ||
    additions.length > 150;
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!blocked) upload(additions, !!canEmail && notify);
      }}
    >
      <p>
        Paste student emails separated by commas or line breaks, or upload a CSV with an Email column. This approves
        students for graded exams and restores access for removed students.
      </p>
      {canEmail ? (
        <label className="notifyStudents">
          <input type="checkbox" checked={notify} onChange={(e) => setNotify(e.target.checked)} />
          Email a class link to students who haven’t joined
        </label>
      ) : (
        <p>{import.meta.env.MODE === "demo" ? "Preview only. Share the code to practise joining."
          : "Enrollment is closed. Generate a new code before emailing class links."}</p>
      )}
      <input
        aria-label="Import CSV"
        type="file"
        accept=".csv,text/csv"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          if (!file) return;
          e.target.value = "";
          try {
            if (file.size > 200000) throw Error();
            const contents = await file.text();
            if (inspectRoster(contents).needsHeader) {
              set("");
              fail("For a file with several columns, label the student email column Email.");
              return;
            }
            set(contents);
            fail("");
          } catch {
            fail("Choose a readable CSV under 200 KB.");
          }
        }}
      />
      <textarea
        rows="5"
        aria-label="Student emails"
        value={text}
        onChange={(e) => {
          set(e.target.value);
          fail("");
        }}
        placeholder="student@example.edu"
      />
      <p>
        {additions.length} new · {parsed.emails.length - additions.length}{" "}
        already added · {parsed.duplicates} duplicates · {parsed.invalid}{" "}
        invalid
      </p>
      {parsed.invalid > 0 && (
        <p role="alert">
          Check email addresses on lines{" "}
          {parsed.invalidRows.slice(0, 10).join(", ")}
          {parsed.invalid > 10 ? " and " + (parsed.invalid - 10) + " more" : ""}
          .
        </p>
      )}
      {additions.length > 0 && (
        <details>
          <summary>Preview new addresses</summary>
          {additions.slice(0, 150).map((m) => (
            <p key={m}>{m}</p>
          ))}
        </details>
      )}
      {error && <p role="alert">{error}</p>}
      <button className="mainAction" disabled={blocked}>
        {canEmail && notify ? "Add and invite students" : "Add students"}
      </button>
      <p role={additions.length > 150 ? "alert" : undefined}>
        {additions.length > 150 ? "Split your list into batches of 150 or fewer." : "Up to 150 addresses per import."}
      </p>
    </form>
  );
}

function Reports({ rooms, open, manage }) {
  const rows = rooms.map((r) => [
    r.name,
    r.department,
    r.people.filter((p) => p.role === "student").length,
    r.quizzes,
    r.attempts,
    r.flagged,
  ]);
  const columns = [
    "Class",
    "Department",
    "Students",
    "Quizzes",
    "Attempts",
    "Flagged",
  ];
  return (
    <>
      <div className="hubRow">
        <h2>Class reports</h2>
        <button
          disabled={!rows.length}
          onClick={() => exportCSV("class-reports", [columns, ...rows])}
        >
          <FiDownload />
          Export CSV
        </button>
      </div>
      <div className="hubStats">
        {[3, 4, 5].map((i) => (
          <span key={i}>
            <b>{rows.reduce((n, r) => n + r[i], 0)}</b>
            {columns[i]}
          </span>
        ))}
      </div>
      <div className="hubList">
        {rows.map((r, i) => (
          <div className="hubRow" key={rooms[i].id}>
            <span>
              <b>{r[0]}</b>
              <p>
                {r[1]} {totalLabel(r[2], "student")}
              </p>
            </span>
            <span>
              {totalLabel(r[3], "quiz", "quizzes")} ·{" "}
              {totalLabel(r[4], "attempt")} · {r[5]} flagged
            </span>
            <div className="actions">
              {rooms[i].role === "teacher" ? (
                <>
                  {r[5] > 0 && (
                    <button
                      onClick={() =>
                        open(rooms[i], "teacher/reports?flagged=1")
                      }
                    >
                      Review flagged
                    </button>
                  )}
                  <button onClick={() => open(rooms[i], "teacher/reports")}>
                    View report
                  </button>
                </>
              ) : (
                <button onClick={() => manage(rooms[i].id)}>
                  Manage class
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </>
  );
}
