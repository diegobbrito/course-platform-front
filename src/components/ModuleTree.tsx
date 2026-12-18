import { useEffect, useRef, useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  Folder,
  PlayCircle,
  FileText,
  CheckCircle2,
  Clock3,
  Pencil,
  Check,
  X
} from "lucide-react";

import type {
  CourseModule,
  Lesson,
  ModuleMaterial
} from "../types/course";

interface LessonProgressInfo {
  positionSeconds: number;
  durationSeconds: number | null;
  completed: boolean;
}

interface ModuleTreeProps {
  module: CourseModule;
  level?: number;
  selectedLessonId?: number | null;
  selectedMaterialId?: number | null;
  lessonProgress: Record<number, LessonProgressInfo>;
  onSelectLesson: (lesson: Lesson) => void;
  onSelectMaterial: (material: ModuleMaterial) => void;
  onUpdateLessonTitle: (lesson: Lesson, title: string) => Promise<void>;
}

function containsLesson(module: CourseModule, lessonId?: number | null): boolean {
  if (!lessonId) return false;

  return (
    module.lessons.some(lesson => lesson.id === lessonId) ||
    module.childModules.some(child => containsLesson(child, lessonId))
  );
}

function countLessons(module: CourseModule): number {
  return (
    module.lessons.length +
    module.childModules.reduce(
      (total, child) => total + countLessons(child),
      0
    )
  );
}

export default function ModuleTree({
  module,
  level = 0,
  selectedLessonId,
  selectedMaterialId,
  lessonProgress,
  onSelectLesson,
  onSelectMaterial,
  onUpdateLessonTitle
}: ModuleTreeProps) {
  const [expanded, setExpanded] = useState(false);
  const [editingLessonId, setEditingLessonId] = useState<number | null>(null);
  const [editingTitle, setEditingTitle] = useState("");
  const [saving, setSaving] = useState(false);

  const selectedLessonRef = useRef<HTMLButtonElement>(null);
  const editInputRef = useRef<HTMLInputElement>(null);

  const hasSelectedLesson = containsLesson(module, selectedLessonId);

  useEffect(() => {
    if (hasSelectedLesson) setExpanded(true);
  }, [hasSelectedLesson, selectedLessonId]);

  useEffect(() => {
    if (selectedLessonId === undefined || selectedLessonId === null) return;

    const timeout = setTimeout(() => {
      selectedLessonRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "nearest"
      });
    }, 100);

    return () => clearTimeout(timeout);
  }, [selectedLessonId, expanded]);

  useEffect(() => {
    if (editingLessonId !== null) {
      editInputRef.current?.focus();
      editInputRef.current?.select();
    }
  }, [editingLessonId]);

  function startEditing(lesson: Lesson) {
    setEditingLessonId(lesson.id);
    setEditingTitle(lesson.title);
  }

  function cancelEditing() {
    setEditingLessonId(null);
    setEditingTitle("");
  }

  async function saveEditing(lesson: Lesson) {
    if (saving) return;

    const title = editingTitle.trim();

    if (!title) {
      alert("O título da aula não pode ficar vazio.");
      return;
    }

    if (title.length > 240) {
      alert("O título deve ter no máximo 240 caracteres.");
      return;
    }

    setSaving(true);

    try {
      await onUpdateLessonTitle(lesson, title);
      cancelEditing();
    } finally {
      setSaving(false);
    }
  }

  const hasContent =
    module.childModules.length > 0 ||
    module.lessons.length > 0 ||
    module.materials.length > 0;

  return (
    <div className="module-tree">
      <button
        className="module-tree-header"
        style={{ paddingLeft: `${16 + level * 20}px` }}
        onClick={() => setExpanded(!expanded)}
      >
        {expanded ? <ChevronDown size={17} /> : <ChevronRight size={17} />}
        <Folder size={18} />
        <span>{module.title}</span>
        <small>{countLessons(module)} aulas</small>
      </button>

      {expanded && (
        <div className="module-tree-content">
          {module.lessons.map(lesson => {
            const progress = lessonProgress[lesson.id];
            const completed = progress?.completed ?? lesson.completed;
            const position = progress?.positionSeconds ?? lesson.positionSeconds;
            const duration = progress?.durationSeconds ?? lesson.durationSeconds;
            const inProgress = !completed && position > 0;

            const percentage = duration && duration > 0
              ? Math.min(100, Math.round((position / duration) * 100))
              : 0;

            const isEditing = editingLessonId === lesson.id;

            return (
              <div
                key={lesson.id}
                className={`module-tree-lesson-row ${selectedLessonId === lesson.id ? "selected" : ""}`}
                style={{ paddingLeft: `${40 + level * 20}px` }}
              >
                {isEditing ? (
                  <div className="module-tree-edit">
                    <input
                      ref={editInputRef}
                      value={editingTitle}
                      maxLength={240}
                      disabled={saving}
                      onChange={event => setEditingTitle(event.target.value)}
                      onKeyDown={event => {
                        if (event.key === "Enter") {
                          event.preventDefault();
                          void saveEditing(lesson);
                        }

                        if (event.key === "Escape") {
                          cancelEditing();
                        }
                      }}
                    />

                    <button
                      type="button"
                      title="Salvar título"
                      disabled={saving}
                      onClick={() => void saveEditing(lesson)}
                    >
                      <Check size={16} />
                    </button>

                    <button
                      type="button"
                      title="Cancelar edição"
                      disabled={saving}
                      onClick={cancelEditing}
                    >
                      <X size={16} />
                    </button>
                  </div>
                ) : (
                  <>
                    <button
                      type="button"
                      className={`module-tree-item lesson ${selectedLessonId === lesson.id ? "selected" : ""}`}
                      onClick={() => onSelectLesson(lesson)}
                      ref={selectedLessonId === lesson.id ? selectedLessonRef : null}
                    >
                      {completed ? (
                        <CheckCircle2 size={16} color="#22c55e" />
                      ) : inProgress ? (
                        <Clock3 size={16} color="#eab308" />
                      ) : (
                        <PlayCircle size={16} color="#94a3b8" />
                      )}

                      <span>{lesson.title}</span>

                      {inProgress && <small>{percentage}%</small>}
                    </button>

                    <button
                      type="button"
                      className="module-tree-edit-button"
                      title="Editar título da aula"
                      onClick={() => startEditing(lesson)}
                    >
                      <Pencil size={14} />
                    </button>
                  </>
                )}
              </div>
            );
          })}

          {module.materials.map(material => (
            <button
              key={material.id}
              type="button"
              className={`module-tree-item material ${selectedMaterialId === material.id ? "selected" : ""}`}
              style={{ paddingLeft: `${40 + level * 20}px` }}
              onClick={() => onSelectMaterial(material)}
            >
              <FileText
                size={16}
                color={material.read ? "#22c55e" : "#eab308"}
              />
              <span>{material.title}</span>
            </button>
          ))}

          {module.childModules.map(child => (
            <ModuleTree
              key={child.id}
              module={child}
              level={level + 1}
              selectedLessonId={selectedLessonId}
              lessonProgress={lessonProgress}
              onSelectLesson={onSelectLesson}
              onSelectMaterial={onSelectMaterial}
              selectedMaterialId={selectedMaterialId}
              onUpdateLessonTitle={onUpdateLessonTitle}
            />
          ))}

          {!hasContent && (
            <div className="module-tree-empty">
              Nenhum conteúdo neste módulo.
            </div>
          )}
        </div>
      )}
    </div>
  );
}
