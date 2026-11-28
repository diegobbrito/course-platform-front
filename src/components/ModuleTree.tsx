import { useEffect, useRef, useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  Folder,
  PlayCircle,
  FileText,
  CheckCircle2,
  Clock3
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
}

function containsLesson(
  module: CourseModule,
  lessonId?: number | null
): boolean {
  if (!lessonId) {
    return false;
  }

  return (
    module.lessons.some(lesson => lesson.id === lessonId) ||
    module.childModules.some(child =>
      containsLesson(child, lessonId)
    )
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
  onSelectMaterial
}: ModuleTreeProps) {
  const [expanded, setExpanded] = useState(level === 0);
  const selectedLessonRef = useRef<HTMLButtonElement>(null);
  const hasSelectedLesson = containsLesson(module, selectedLessonId);

  useEffect(() => {
    if (hasSelectedLesson) {
      setExpanded(true);
    }
  }, [hasSelectedLesson, selectedLessonId]);

  useEffect(() => {
    if (selectedLessonId === undefined || selectedLessonId === null) {
      return;
    }

    const timeout = setTimeout(() => {
      selectedLessonRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "nearest"
      });
    }, 100);

    return () => clearTimeout(timeout);
  }, [selectedLessonId, expanded]);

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
        {expanded
          ? <ChevronDown size={17} />
          : <ChevronRight size={17} />}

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

            const inProgress =
              !completed && position > 0;

            const percentage =
              duration && duration > 0
                ? Math.min(100, Math.round((position / duration) * 100))
                : 0;

            return (
              <button
                key={lesson.id}
                className={`module-tree-item lesson ${selectedLessonId === lesson.id ? "selected" : ""
                  }`}
                style={{ paddingLeft: `${40 + level * 20}px` }}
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

                {inProgress && (
                  <small>{percentage}%</small>
                )}
              </button>
            );
          })}

          {module.materials.map(material => (
            <button
              key={material.id}
              type="button"
              className={`module-tree-item material ${selectedMaterialId === material.id ? "selected" : ""
                }`}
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
