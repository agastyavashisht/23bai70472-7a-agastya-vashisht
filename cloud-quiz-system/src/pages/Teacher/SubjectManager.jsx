import { useRef, useState, useEffect, useContext } from "react";
import { useNavigate } from "react-router-dom";
import {
  createSubject,
  getTeacherSubjects,
  deleteSubject,
  addUnit,
  getUnits,
  updateUnit,
  deleteUnit,
} from "../../services/subjectService";
import { AuthContext } from "../../context/AuthContext";
import { ToastContext } from "../../context/ToastContext";
import SyllabusUploader from "../../components/SyllabusUploader";

import { Field } from "./Desk";
import { FiFolder, FiArrowRight, FiArrowLeft, FiPlus } from "react-icons/fi";
const colors = ["#32665b", "#9e6937", "#446690", "#946183", "#8b614f", "#605c91"];
export default function SubjectManager() {
  const [importing, setImporting] = useState(false);
  const { currentUser } = useContext(AuthContext);
  const { success, error, warning } = useContext(ToastContext);
  const navigate = useNavigate();

  const [subjects, setSubjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedSubject, setSelectedSubject] = useState(null);
  const [units, setUnits] = useState([]);

  // Create subject form
  const [showCreateSubject, setShowCreateSubject] = useState(false);
  const [subjectName, setSubjectName] = useState("");
  const [subjectDesc, setSubjectDesc] = useState("");
  const [subjectColor, setSubjectColor] = useState(0);
  const [fullSyllabus, setFullSyllabus] = useState("");
  const [parsedUnitsPreview, setParsedUnitsPreview] = useState(null); // units from AI parse

  const [creatingSubject, setCreatingSubject] = useState(false);

  // Add unit form
  const [showAddUnit, setShowAddUnit] = useState(false);
  const [unitName, setUnitName] = useState("");
  const [unitContent, setUnitContent] = useState("");
  const [unitOrder, setUnitOrder] = useState(1);
  const [addingUnit, setAddingUnit] = useState(false);

  // Edit unit
  const [editingUnit, setEditingUnit] = useState(null);

  const [revision, reload] = useState(0);
  const [failed, setFailed] = useState(false);
  function loadSubjects() {
    setLoading(true);
    reload((n) => n + 1);
  }
  useEffect(() => {
    let live = true;
    getTeacherSubjects(currentUser.uid)
      .then((list) => {
        if (!live) return;
        setSubjects(list);
        setFailed(false);
      })
      .catch(() => {
        if (live) setFailed(true);
      })
      .finally(() => {
        if (live) setLoading(false);
      });
    return () => {
      live = false;
    };
  }, [currentUser.uid, revision]);

  const request = useRef(0);
  const loadUnits = async (subjectId) => {
    const token = ++request.current;
    const data = await getUnits(subjectId).catch((e) => {
      error(e.message);
      return [];
    });
    if (token !== request.current) return;
    setUnits(data);
    setUnitOrder(data.length + 1);
  };

  const handleSelectSubject = (subject) => {
    setUnits([]);
    setEditingUnit(null);
    setUnitName("");
    setUnitContent("");
    setSelectedSubject(subject);
    loadUnits(subject.id);
    setShowAddUnit(false);
  };

  const handleCreateSubject = async (e) => {
    e.preventDefault();
    if (!subjectName.trim()) return;
    setCreatingSubject(true);
    try {
      await createSubject({
        name: subjectName,
        description: subjectDesc,
        colorIndex: subjectColor,
        fullSyllabus,
        createdBy: currentUser.uid,
        units: parsedUnitsPreview || [],
      });

      if (parsedUnitsPreview?.length) {
        success(
          `Subject "${subjectName}" created with ${parsedUnitsPreview.length} AI-organised units!`,
          4000,
        );
      } else {
        success(`Subject "${subjectName}" created!`, 3000);
      }

      setSubjectName("");
      setSubjectDesc("");
      setFullSyllabus("");
      setParsedUnitsPreview(null);
      setShowCreateSubject(false);
      loadSubjects();
    } catch (err) {
      error(err.message, 4000);
    } finally {
      setCreatingSubject(false);
    }
  };

  const handleDeleteSubject = async (subjectId, name) => {
    if (!window.confirm(`Delete subject "${name}"? This will delete all units.`)) return;
    try {
      await deleteSubject(subjectId);
      if (selectedSubject?.id === subjectId) setSelectedSubject(null);
      success("Subject deleted.", 2000);
      loadSubjects();
    } catch (err) {
      error(err.message, 4000);
    }
  };

  const handleAddUnit = async (e) => {
    e.preventDefault();
    if (!unitName.trim() || !unitContent.trim()) {
      warning("Fill in unit name and content.", 3000);
      return;
    }
    setAddingUnit(true);
    try {
      await addUnit(selectedSubject.id, { name: unitName, content: unitContent, order: unitOrder });
      success(`Unit "${unitName}" added!`, 2000);
      setUnitName("");
      setUnitContent("");
      setUnitOrder(units.length + 2);
      setShowAddUnit(false);
      loadUnits(selectedSubject.id);
    } catch (err) {
      error(err.message, 4000);
    } finally {
      setAddingUnit(false);
    }
  };

  const handleDeleteUnit = async (unitId, name) => {
    if (!window.confirm(`Delete unit "${name}"?`)) return;
    try {
      await deleteUnit(selectedSubject.id, unitId);
      success("Unit deleted.", 2000);
      loadUnits(selectedSubject.id);
    } catch (err) {
      error(err.message, 4000);
    }
  };

  const handleSaveEditUnit = async () => {
    try {
      await updateUnit(selectedSubject.id, editingUnit.id, {
        name: editingUnit.name,
        content: editingUnit.content,
      });
      success("Unit updated!", 2000);
      setEditingUnit(null);
      loadUnits(selectedSubject.id);
    } catch (err) {
      error(err.message, 4000);
    }
  };

  const goToGenerator = (mode, unit = null) => {
    navigate("/teacher/ai-generator", {
      state: {
        subjectId: selectedSubject.id,
        subjectName: selectedSubject.name,
        fullSyllabus: selectedSubject.fullSyllabus,
        units,
        generateFrom: mode,
        selectedUnit: unit,
      },
    });
  };

  if (loading) return <p role="status">Loading subjects…</p>;
  if (failed)
    return (
      <p role="alert">
        Couldn’t load subjects. <button onClick={loadSubjects}>Try again</button>
      </p>
    );
  if (showCreateSubject)
    return (
      <form onSubmit={handleCreateSubject} className="columns">
        <section className="paper stack">
          <h2>New subject</h2>
          <Field
            label="Subject name"
            change={setSubjectName}
            value={subjectName}
            required
            placeholder="Computer networks"
          />
          <Field
            label="Description"
            as="textarea"
            rows={3}
            change={setSubjectDesc}
            value={subjectDesc}
          />
          <p>Folder color</p>
          <div className="switches">
            {colors.map((color, i) => (
              <button
                key={color}
                aria-label={"Color " + (i + 1)}
                aria-pressed={subjectColor === i}
                type="button"
                onClick={() => setSubjectColor(i)}
              >
                <FiFolder style={{ color }} />
              </button>
            ))}
          </div>
          <div className="row">
            <button disabled={creatingSubject || importing} className="solid">
              Create subject
            </button>
            <button
              disabled={creatingSubject || importing}
              type="button"
              onClick={() => setShowCreateSubject(false)}
            >
              Cancel
            </button>
          </div>
        </section>
        <section className="paper stack">
          <h2>Course material</h2>
          <SyllabusUploader
            onBusyChange={setImporting}
            subjectName={subjectName}
            value={fullSyllabus}
            onChange={(v) => {
              setFullSyllabus(v);
              setParsedUnitsPreview(null);
            }}
            onParsed={(r) => setParsedUnitsPreview(r.units || [])}
          />
          {parsedUnitsPreview?.map((u, i) => (
            <details key={i}>
              <summary>{u.name}</summary>
              <p>{u.content}</p>
            </details>
          ))}
        </section>
      </form>
    );
  if (!selectedSubject)
    return (
      <>
        <div className="spread">
          <p>Manage syllabi and build quizzes from individual units.</p>
          <button className="solid" onClick={() => setShowCreateSubject(true)}>
            <FiPlus />
            New subject
          </button>
        </div>
        <div className="tiles">
          {subjects.map((s) => (
            <button key={s.id} className="paper subject" onClick={() => handleSelectSubject(s)}>
              <span className="initial">
                <FiFolder style={{ color: colors[s.colorIndex] }} />
              </span>
              <div className="grow">
                <h2>{s.name}</h2>
                <p>{s.description || "View syllabus and units"}</p>
              </div>
              <FiArrowRight />
            </button>
          ))}
        </div>
        {!subjects.length && (
          <p className="paper empty">Create your first subject to organize teaching materials.</p>
        )}
      </>
    );
  return (
    <>
      <div className="spread">
        <button onClick={() => setSelectedSubject(null)}>
          <FiArrowLeft />
          All subjects
        </button>
        <button className="solid" onClick={() => goToGenerator("syllabus")}>
          Generate quiz from syllabus
        </button>
      </div>
      <section className="paper">
        <h2>{selectedSubject.name}</h2>
        <p>{selectedSubject.description}</p>
        {selectedSubject.fullSyllabus && (
          <details>
            <summary>Full syllabus</summary>
            <p className="reading">{selectedSubject.fullSyllabus}</p>
          </details>
        )}
      </section>
      <div className="spread">
        <h2>Units · {units.length}</h2>
        <button className="outline" onClick={() => setShowAddUnit(!showAddUnit)}>
          {showAddUnit ? "Cancel" : "Add unit"}
        </button>
      </div>
      {showAddUnit && (
        <form className="paper stack" onSubmit={handleAddUnit}>
          <div className="pair">
            <Field label="Unit title" value={unitName} change={setUnitName} required />
            <Field
              label="Unit number"
              type="number"
              min="1"
              value={unitOrder}
              change={(v) => setUnitOrder(Number(v))}
              required
            />
          </div>
          <SyllabusUploader
            onBusyChange={setImporting}
            label="Unit content"
            value={unitContent}
            onChange={setUnitContent}
            subjectName={selectedSubject.name}
            onParsed={(r) => {
              if (!unitName) setUnitName(r.units?.[0]?.name || "");
            }}
            required
          />
          <button className="solid" disabled={addingUnit || importing}>
            Save unit
          </button>
        </form>
      )}
      {units.map((u, i) => (
        <section className="paper" key={u.id}>
          {editingUnit?.id === u.id ? (
            <form
              className="stack"
              onSubmit={(e) => {
                e.preventDefault();
                handleSaveEditUnit();
              }}
            >
              <Field
                label="Unit title"
                required
                value={editingUnit.name}
                change={(name) => setEditingUnit({ ...editingUnit, name })}
              />
              <Field
                as="textarea"
                required
                rows={6}
                label="Content"
                value={editingUnit.content}
                change={(content) => setEditingUnit({ ...editingUnit, content })}
              />
              <div className="row">
                <button className="solid">Save changes</button>
                <button type="button" onClick={() => setEditingUnit(null)}>
                  Cancel
                </button>
              </div>
            </form>
          ) : (
            <>
              <div className="spread">
                <h2>
                  {u.order || i + 1}. {u.name}
                </h2>
                <div className="row">
                  <button onClick={() => setEditingUnit(u)}>Edit</button>
                  <button className="low" onClick={() => handleDeleteUnit(u.id, u.name)}>
                    Delete
                  </button>
                  <button className="outline" onClick={() => goToGenerator("unit", u)}>
                    Generate quiz
                  </button>
                </div>
              </div>
              <details>
                <summary>Read material</summary>
                <p className="reading">{u.content}</p>
              </details>
            </>
          )}
        </section>
      ))}
      <div>
        <button
          className="low"
          onClick={() => handleDeleteSubject(selectedSubject.id, selectedSubject.name)}
        >
          Delete subject
        </button>
      </div>
    </>
  );
}
