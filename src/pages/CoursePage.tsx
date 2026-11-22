
import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";

import AppLayout from "../components/AppLayout";
import ModuleTree from "../components/ModuleTree";
import { getCourseContent } from "../services/courseService";
import type { Course, Lesson } from "../types/course";
import { PlayCircle } from "lucide-react";

export default function CoursePage() {
    const { id } = useParams<{ id: string }>();

    const [course, setCourse] = useState<Course | null>(null);
    const [selectedLesson, setSelectedLesson] = useState<Lesson | null>(null);

    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const [dark, setDark] = useState(true);
    const [apiOnline, setApiOnline] = useState(false);
    const [driveConnected, setDriveConnected] = useState(false);

    useEffect(() => {
        async function loadCourse() {
            try {
                if (!id) {
                    throw new Error("ID do curso não informado.");
                }

                const data = await getCourseContent(Number(id));

                setCourse(data);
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
                    "http://localhost:8080/api/google/status",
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
                                {selectedLesson ? (
                                    <div className="course-player">

                                        <video
                                            key={selectedLesson.id}
                                            className="video-player"
                                            controls
                                            preload="metadata"
                                            playsInline
                                            crossOrigin="use-credentials"
                                            >
                                            <source
                                                src={`http://localhost:8080/api/google/files/${selectedLesson.driveFileId}/stream`}
                                                type={selectedLesson.mimeType ?? "video/mp4"}
                                            />

                                            {selectedLesson.subtitleDriveFileId && (
                                                <track
                                                kind="subtitles"
                                                src={`http://localhost:8080/api/google/files/${selectedLesson.subtitleDriveFileId}/subtitle`}
                                                srcLang="pt-BR"
                                                label="Português"
                                                default
                                                />
                                            )}

                                            Seu navegador não suporta reprodução de vídeo.
                                        </video>


                                        <div className="course-player-info">
                                            <span className="eyebrow">AULA SELECIONADA</span>
                                            <h2>{selectedLesson.title}</h2>
                                        </div>
                                    </div>
                                ) : (
                                    <div className="course-player-empty">
                                        <PlayCircle size={48} />
                                        <h2>Selecione uma aula</h2>
                                        <p>Escolha uma aula no conteúdo do curso para começar a assistir.</p>
                                    </div>
                                )}
                            </div>

                            <aside className="course-sidebar">
                                <div className="course-sidebar-header">
                                    <h2>Conteúdo do curso</h2>
                                    <span>{course.modules.length} módulos principais</span>
                                </div>

                                <section className="course-content">
                                    {course.modules.map((module) => (
                                        <ModuleTree
                                            key={module.id}
                                            module={module}
                                            selectedLessonId={selectedLesson?.id}
                                            onSelectLesson={setSelectedLesson}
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
