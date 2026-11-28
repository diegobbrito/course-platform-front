
import { useEffect, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import { PlayCircle } from "lucide-react";

import { API_URL } from "../config/api";
import AppLayout from "../components/AppLayout";
import ModuleTree from "../components/ModuleTree";
import {
    getCourseContent
} from "../services/courseService";

import {
    getLessonProgress,
    updateLessonProgress
} from "../services/progressService";

import type {
    Course,
    CourseModule,
    Lesson,
    ModuleMaterial
} from "../types/course";

interface LessonProgressInfo {
    positionSeconds: number;
    durationSeconds: number | null;
    completed: boolean;
}

function buildLessonProgress(
    modules: CourseModule[]
): Record<number, LessonProgressInfo> {
    const result: Record<number, LessonProgressInfo> = {};

    function processModules(items: CourseModule[]) {
        for (const module of items) {
            for (const lesson of module.lessons) {
                result[lesson.id] = {
                    positionSeconds: lesson.positionSeconds,
                    durationSeconds: lesson.durationSeconds,
                    completed: lesson.completed
                };
            }

            processModules(module.childModules);
        }
    }

    processModules(modules);
    return result;
}

function flattenLessons(modules: CourseModule[]): Lesson[] {
    const lessons: Lesson[] = [];

    for (const module of modules) {
        lessons.push(...module.lessons);
        lessons.push(...flattenLessons(module.childModules));
    }

    return lessons;
}

export default function CoursePage() {
    const { id } = useParams<{ id: string }>();

    const [course, setCourse] = useState<Course | null>(null);
    const [selectedLesson, setSelectedLesson] = useState<Lesson | null>(null);
    const [selectedMaterial, setSelectedMaterial] = useState<ModuleMaterial | null>(null);
    const [lessonProgress, setLessonProgress] = useState<Record<number, LessonProgressInfo>>({});
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [dark, setDark] = useState(true);
    const [apiOnline, setApiOnline] = useState(false);
    const [driveConnected, setDriveConnected] = useState(false);
    const videoRef = useRef<HTMLVideoElement>(null);
    const pdfViewerRef = useRef<HTMLDivElement>(null);
    const [isPdfFullscreen, setIsPdfFullscreen] = useState(false);
    const lastSavedPosition = useRef(0);
    const [lastCourseId, setLastCourseId] = useState<number | null>(null);
    const [resumePosition, setResumePosition] = useState(0);
    const [metadataLoaded, setMetadataLoaded] = useState(false);
    const [playbackRate, setPlaybackRate] = useState(() => {
        const savedRate = Number(localStorage.getItem("personal-lms-playback-rate"));
        const validRates = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];
        return validRates.includes(savedRate) ? savedRate : 1;
    });

    useEffect(() => {
        if (!id || !selectedLesson) {
            return;
        }

        localStorage.setItem(
            `personal-lms-last-lesson-${id}`,
            String(selectedLesson.id)
        );
    }, [id, selectedLesson]);

    useEffect(() => {
        localStorage.setItem(
            "personal-lms-playback-rate",
            String(playbackRate)
        );
    }, [playbackRate]);

    useEffect(() => {
        if (!id) return;

        localStorage.setItem("personal-lms-last-course", id);

        localStorage.setItem(
            `personal-lms-last-access-${id}`,
            String(Date.now())
        );
    }, [id]);

    useEffect(() => {
        const savedCourseId = localStorage.getItem("personal-lms-last-course");

        if (savedCourseId) {
            setLastCourseId(Number(savedCourseId));
        }
    }, []);

    useEffect(() => {
        function handleFullscreenChange() {
            setIsPdfFullscreen(
                document.fullscreenElement === pdfViewerRef.current
            );
        }

        document.addEventListener("fullscreenchange", handleFullscreenChange);

        return () => {
            document.removeEventListener("fullscreenchange", handleFullscreenChange);
        };
    }, []);

    const allLessons = course
        ? flattenLessons(course.modules)
        : [];

    const currentLessonIndex = selectedLesson
        ? allLessons.findIndex(lesson => lesson.id === selectedLesson.id)
        : -1;

    const previousLesson = currentLessonIndex > 0
        ? allLessons[currentLessonIndex - 1]
        : null;

    const nextLesson = currentLessonIndex >= 0 &&
        currentLessonIndex < allLessons.length - 1
        ? allLessons[currentLessonIndex + 1]
        : null;

    useEffect(() => {
        async function loadCourse() {
            try {
                if (!id) {
                    throw new Error("ID do curso não informado.");
                }

                const data = await getCourseContent(Number(id));

                setCourse(data);
                setLessonProgress(buildLessonProgress(data.modules));

                // Recupera a última aula selecionada neste curso.
                const savedLessonId = localStorage.getItem(
                    `personal-lms-last-lesson-${data.id}`
                );

                if (savedLessonId) {
                    const lessons = flattenLessons(data.modules);

                    const lastLesson = lessons.find(
                        lesson => lesson.id === Number(savedLessonId)
                    );

                    if (lastLesson) {
                        setSelectedLesson(lastLesson);
                    }
                }

                setApiOnline(true);
            } catch (err) {
                setApiOnline(false);
                setError(
                    err instanceof Error
                        ? err.message
                        : "Erro ao carregar o curso."
                );
            } finally {
                setLoading(false);
            }
        }

        async function loadDriveStatus() {
            try {
                const response = await fetch(
                    "${API_URL}/google/status",
                    { credentials: "include" }
                );

                if (response.ok) {
                    const data = await response.json();
                    setDriveConnected(data.connected);
                }
            } catch {
                setDriveConnected(false);
            }
        }

        loadCourse();
        loadDriveStatus();
    }, [id]);

    // Consulta o progresso quando uma aula é selecionada.
    useEffect(() => {
        if (!selectedLesson) {
            return;
        }

        let cancelled = false;

        setResumePosition(0);
        setMetadataLoaded(false);
        lastSavedPosition.current = 0;

        async function loadProgress() {
            try {
                const progress = await getLessonProgress(selectedLesson!.id);

                if (cancelled) {
                    return;
                }

                setResumePosition(progress.positionSeconds);
                lastSavedPosition.current = progress.positionSeconds;

                setLessonProgress(previous => ({
                    ...previous,
                    [progress.lessonId]: {
                        positionSeconds: progress.positionSeconds,
                        durationSeconds: progress.durationSeconds,
                        completed: progress.completed
                    }
                }));
            } catch (err) {
                console.error("Erro ao carregar progresso:", err);
            }
        }

        loadProgress();

        return () => {
            cancelled = true;
        };
    }, [selectedLesson?.id]);

    // Retoma o vídeo depois de carregar os metadados.
    useEffect(() => {
        if (metadataLoaded && videoRef.current) {
            const video = videoRef.current;

            video.playbackRate = playbackRate;
            video.currentTime = resumePosition;

            video.play().catch(error => {
                console.warn("O navegador bloqueou a reprodução automática:", error);
            });
        }
    }, [metadataLoaded, resumePosition, playbackRate]);

    // Salva o progresso e atualiza o indicador da árvore.
    async function saveProgress(
        video: HTMLVideoElement,
        lessonId: number,
        completed?: boolean,
        force = false
    ) {
        const position = Math.floor(video.currentTime);
        const duration = Math.floor(video.duration);

        if (!Number.isFinite(duration) || duration < 1) {
            return;
        }

        if (
            !force &&
            Math.abs(position - lastSavedPosition.current) < 10
        ) {
            return;
        }

        try {
            const saved = await updateLessonProgress(lessonId, {
                positionSeconds: position,
                durationSeconds: duration,
                completed: completed ?? lessonProgress[lessonId]?.completed ?? false
            });

            lastSavedPosition.current = position;

            setLessonProgress(previous => ({
                ...previous,
                [saved.lessonId]: {
                    positionSeconds: saved.positionSeconds,
                    durationSeconds: saved.durationSeconds,
                    completed: saved.completed
                }
            }));
        } catch (err) {
            console.error("Erro ao salvar progresso:", err);
        }
    }

    async function toggleLessonCompletion() {
        if (!selectedLesson) return;

        const currentProgress = lessonProgress[selectedLesson.id];

        const completed = !currentProgress?.completed;

        const video = videoRef.current;

        const position = video
            ? Math.floor(video.currentTime)
            : currentProgress?.positionSeconds ?? 0;

        const duration = video && Number.isFinite(video.duration)
            ? Math.floor(video.duration)
            : currentProgress?.durationSeconds ?? selectedLesson.durationSeconds ?? null;

        if (!duration || duration < 1) {
            setError("Não foi possível identificar a duração da aula.");
            return;
        }

        try {
            const saved = await updateLessonProgress(selectedLesson.id, {
                positionSeconds: position,
                durationSeconds: duration,
                completed
            });

            lastSavedPosition.current = position;

            setLessonProgress(previous => ({
                ...previous,
                [saved.lessonId]: {
                    positionSeconds: saved.positionSeconds,
                    durationSeconds: saved.durationSeconds,
                    completed: saved.completed
                }
            }));

            setError(null);
        } catch (err) {
            console.error("Erro ao atualizar conclusão:", err);
            setError("Não foi possível atualizar a conclusão da aula.");
        }
    }

    async function toggleMaterialRead() {
        if (!selectedMaterial) return;

        const newReadStatus = !selectedMaterial.read;
        const materialId = selectedMaterial.id;

        try {
            const response = await fetch(
                `${API_URL}/materials/${selectedMaterial.id}/read`,
                {
                    method: "PATCH",
                    headers: {
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify({
                        read: newReadStatus
                    })
                }
            );

            if (!response.ok) {
                throw new Error("Erro ao atualizar status de leitura.");
            }

            setSelectedMaterial(previous =>
                previous
                    ? { ...previous, read: newReadStatus }
                    : null
            );

            setCourse(previous => {
                if (!previous) return previous;

                function updateModules(modules: CourseModule[]): CourseModule[] {
                    return modules.map(module => ({
                        ...module,
                        materials: module.materials.map(material =>
                            material.id === materialId
                                ? { ...material, read: newReadStatus }
                                : material
                        ),
                        childModules: updateModules(module.childModules)
                    }));
                }

                return {
                    ...previous,
                    modules: updateModules(previous.modules)
                };
            });

            setError(null);
        } catch (err) {
            console.error("Erro ao atualizar material:", err);
            setError("Não foi possível atualizar o status de leitura.");
        }
    }

    async function togglePdfFullscreen() {
        try {
            if (document.fullscreenElement) {
                await document.exitFullscreen();
            } else {
                await pdfViewerRef.current?.requestFullscreen();
            }
        } catch (err) {
            console.error("Erro ao alternar tela cheia:", err);
        }
    }

    return (
        <AppLayout
            dark={dark}
            onToggleTheme={() => setDark(!dark)}
            apiOnline={apiOnline}
            driveConnected={driveConnected}
            pageTitle={course?.title ?? "Curso"}
        >
            <section className="course-page">
                {loading && <p>Carregando curso...</p>}

                {error && <p>Erro: {error}</p>}

                {!loading && !error && course && (
                    <>
                        <header className="course-header">
                            <h1>{course.title}</h1>
                            <p>{course.description}</p>
                        </header>

                        <section className="course-learning-layout">
                            <div className="course-player-column">
                                {selectedMaterial ? (
                                    <div
                                        ref={pdfViewerRef}
                                        className="course-player pdf-viewer"
                                    >
                                        <div className="course-player-info">
                                            <div className="lesson-header">
                                                <span className="eyebrow">MATERIAL SELECIONADO</span>

                                                <button
                                                    type="button"
                                                    className="lesson-completion-btn"
                                                    onClick={togglePdfFullscreen}
                                                >
                                                    {isPdfFullscreen ? "Sair da tela cheia" : "⛶ Tela cheia"}
                                                </button>
                                            </div>

                                            <div className="lesson-title-row">
                                                <h2>{selectedMaterial.title}</h2>
                                            </div>

                                            <div className="lesson-navigation">
                                                <button
                                                    type="button"
                                                    disabled={!previousLesson}
                                                    onClick={() => {
                                                        if (previousLesson) {
                                                            setSelectedMaterial(null);
                                                            setSelectedLesson(previousLesson);
                                                        }
                                                    }}
                                                >
                                                    ← Aula anterior
                                                </button>

                                                <span>
                                                    {selectedLesson
                                                        ? `Aula ${currentLessonIndex + 1} de ${allLessons.length}`
                                                        : "Nenhuma aula selecionada"}
                                                </span>

                                                <button
                                                    type="button"
                                                    disabled={!nextLesson}
                                                    onClick={() => {
                                                        if (nextLesson) {
                                                            setSelectedMaterial(null);
                                                            setSelectedLesson(nextLesson);
                                                        }
                                                    }}
                                                >
                                                    Próxima aula →
                                                </button>
                                            </div>
                                        </div>

                                        {selectedMaterial.mimeType === "application/pdf" ? (
                                            <iframe
                                                title={selectedMaterial.title}
                                                src={`${API_URL}/google/files/${selectedMaterial.driveFileId}/stream`}
                                                className="pdf-frame"
                                            />
                                        ) : (
                                            <p>Este tipo de arquivo ainda não possui visualização integrada.</p>
                                        )}
                                    </div>
                                ) : selectedLesson ? (
                                    <div className="course-player">
                                        <video
                                            ref={videoRef}
                                            key={selectedLesson.id}
                                            className="video-player"
                                            controls
                                            preload="metadata"
                                            playsInline
                                            crossOrigin="use-credentials"
                                            onLoadedMetadata={() => setMetadataLoaded(true)}
                                            onTimeUpdate={(event) =>
                                                saveProgress(
                                                    event.currentTarget,
                                                    selectedLesson.id
                                                )
                                            }
                                            onPause={(event) =>
                                                saveProgress(
                                                    event.currentTarget,
                                                    selectedLesson.id,
                                                    undefined,
                                                    true
                                                )
                                            }
                                            onEnded={async (event) => {
                                                await saveProgress(
                                                    event.currentTarget,
                                                    selectedLesson.id,
                                                    true,
                                                    true
                                                );

                                                if (nextLesson) {
                                                    setSelectedLesson(nextLesson);
                                                }
                                            }}
                                        >
                                            <source
                                                src={`${API_URL}/google/files/${selectedLesson.driveFileId}/stream`}
                                                type={selectedLesson.mimeType ?? "video/mp4"}
                                            />

                                            {selectedLesson.subtitleDriveFileId && (
                                                <track
                                                    kind="subtitles"
                                                    src={`${API_URL}/google/files/${selectedLesson.subtitleDriveFileId}/subtitle`}
                                                    srcLang="pt-BR"
                                                    label="Português"
                                                    default
                                                />
                                            )}

                                            Seu navegador não suporta reprodução de vídeo.
                                        </video>



                                        <div className="course-player-info">
                                            <div className="lesson-header">
                                                <span className="eyebrow">AULA SELECIONADA</span>

                                                <div className="video-settings">
                                                    <label htmlFor="playback-rate">Velocidade:</label>
                                                    <div className="video-settings">

                                                        <select
                                                            id="playback-rate"
                                                            className="playback-rate-select"
                                                            style={{
                                                                colorScheme: dark ? "dark" : "light"
                                                            }}
                                                            value={playbackRate}
                                                            onChange={(event) =>
                                                                setPlaybackRate(Number(event.target.value))
                                                            }
                                                        >
                                                            <option value={0.5}>0,5x</option>
                                                            <option value={0.75}>0,75x</option>
                                                            <option value={1}>1x</option>
                                                            <option value={1.25}>1,25x</option>
                                                            <option value={1.5}>1,5x</option>
                                                            <option value={1.75}>1,75x</option>
                                                            <option value={2}>2x</option>
                                                        </select>
                                                    </div>
                                                </div>
                                            </div>
                                            <div className="lesson-title-row">
                                                <h2>{selectedLesson.title}</h2>

                                                <button
                                                    type="button"
                                                    className={`lesson-completion-btn ${lessonProgress[selectedLesson.id]?.completed ? "completed" : ""
                                                        }`}
                                                    onClick={toggleLessonCompletion}
                                                >
                                                    {lessonProgress[selectedLesson.id]?.completed
                                                        ? "✓ Concluída"
                                                        : "Marcar como concluída"}
                                                </button>
                                            </div>

                                            <div className="lesson-navigation">
                                                <button
                                                    type="button"
                                                    disabled={!previousLesson}
                                                    onClick={() => {
                                                        if (previousLesson) {
                                                            setSelectedLesson(previousLesson);
                                                        }
                                                    }}
                                                >
                                                    ← Aula anterior
                                                </button>

                                                <span>
                                                    Aula {currentLessonIndex + 1} de {allLessons.length}
                                                </span>

                                                <button
                                                    type="button"
                                                    disabled={!nextLesson}
                                                    onClick={() => {
                                                        if (nextLesson) {
                                                            setSelectedLesson(nextLesson);
                                                        }
                                                    }}
                                                >
                                                    Próxima aula →
                                                </button>
                                            </div>
                                        </div>
                                    </div>
                                ) : (
                                    <div className="course-player-empty">
                                        <PlayCircle size={48} />
                                        <h2>Selecione uma aula</h2>
                                        <p>
                                            Escolha uma aula no conteúdo do curso para começar a assistir.
                                        </p>
                                    </div>
                                )}
                            </div>

                            <aside className="course-sidebar">
                                <div className="course-sidebar-header">
                                    <h2>Conteúdo do curso</h2>
                                    <span>{course.modules.length} módulos principais</span>
                                </div>

                                <section className="course-content">
                                    {course.modules.map(module => (
                                        <ModuleTree
                                            key={module.id}
                                            module={module}
                                            selectedLessonId={selectedMaterial ? null : selectedLesson?.id}
                                            selectedMaterialId={selectedMaterial?.id}
                                            lessonProgress={lessonProgress}
                                            onSelectLesson={(lesson) => {
                                                setSelectedMaterial(null);
                                                setSelectedLesson(lesson);
                                            }}
                                            onSelectMaterial={(material) => {
                                                setSelectedMaterial(material);
                                            }}
                                        />
                                    ))}
                                </section>
                            </aside>
                        </section>
                    </>
                )}
            </section>
        </AppLayout>
    );
}
