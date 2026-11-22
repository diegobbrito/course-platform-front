
import { useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  Folder,
  PlayCircle,
  FileText
} from "lucide-react";

import type { CourseModule, Lesson } from "../types/course";

interface ModuleTreeProps {
  module: CourseModule;
  level?: number;
  selectedLessonId?: number | null;
  onSelectLesson: (lesson: Lesson) => void;
}

export default function ModuleTree({
  module,
  level = 0,
  selectedLessonId,
  onSelectLesson
}: ModuleTreeProps) {
  const [expanded, setExpanded] = useState(level === 0);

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

        <small>{module.lessons.length} aulas</small>
      </button>

      {expanded && (
        <div className="module-tree-content">
          {module.lessons.map(lesson => (
            <button
              key={lesson.id}
              className={`module-tree-item lesson ${
                selectedLessonId === lesson.id ? "selected" : ""
              }`}
              style={{ paddingLeft: `${40 + level * 20}px` }}
              onClick={() => onSelectLesson(lesson)}
            >
              <PlayCircle size={16} />
              <span>{lesson.title}</span>
            </button>
          ))}

          {module.materials.map(material => (
            <div
              key={material.id}
              className="module-tree-item material"
              style={{ paddingLeft: `${40 + level * 20}px` }}
            >
              <FileText size={16} />
              <span>{material.title}</span>
            </div>
          ))}

          {module.childModules.map(child => (
            <ModuleTree
              key={child.id}
              module={child}
              level={level + 1}
              selectedLessonId={selectedLessonId}
              onSelectLesson={onSelectLesson}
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
