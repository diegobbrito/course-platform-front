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

import {
    startTelegram,
    previewTelegramCourseStructure,
    applyTelegramCourseStructure,
    getTelegramAuthStatus,
    previewTelegramLessonTitles,
    applyTelegramLessonTitles
} from "../services/telegramService";

import type {
    TelegramStructurePreview,
    TelegramLessonTitleCleanupResponse
} from '../services/telegramService';

import type {
    Course,
    CourseModule,
    Lesson,
    ModuleMaterial
} from "../types/course";
import { updateLessonDisplayTitle } from "../services/lessonService";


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

function updateLessonTitleInModules(
    modules: CourseModule[],
    lessonId: number,
    title: string
): CourseModule[] {
    return modules.map(module => ({
        ...module,
        lessons: module.lessons.map(lesson =>
            lesson.id === lessonId
                ? { ...lesson, title }
                : lesson
        ),
        childModules: updateLessonTitleInModules(
            module.childModules,
            lessonId,
            title
        )
    }));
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
    const [telegramConnected, setTelegramConnected] = useState(false);
    const [telegramLessonReady, setTelegramLessonReady] = useState(false);
    const [telegramLessonMessage, setTelegramLessonMessage] = useState<string | null>(null);
    const videoRef = useRef<HTMLVideoElement>(null);
    const pdfViewerRef = useRef<HTMLDivElement>(null);
    const [isPdfFullscreen, setIsPdfFullscreen] = useState(false);
    const lastSavedPosition = useRef(0);
    const [lastCourseId, setLastCourseId] = useState<number | null>(null);
    const [resumePosition, setResumePosition] = useState(0);
    const [metadataLoadedLessonId, setMetadataLoadedLessonId] = useState<number | null>(null);
    const [progressLoadedLessonId, setProgressLoadedLessonId] = useState<number | null>(null);
    const resumedLessonId = useRef<number | null>(null);
    const changingLesson = useRef(false);
    const progressSaveQueues = useRef<Map<number, Promise<void>>>(new Map());

    const [structureEditorOpen, setStructureEditorOpen] = useState(false);
    const [structureText, setStructureText] = useState('');
    const [structurePreview, setStructurePreview] = useState<TelegramStructurePreview | null>(null);
    const [structureLoading, setStructureLoading] = useState(false);
    const [structureApplying, setStructureApplying] = useState(false);
    const [structureError, setStructureError] = useState<string | null>(null);

    const [titleCleanupOpen, setTitleCleanupOpen] = useState(false);
    const [textsToRemove, setTextsToRemove] = useState('');
    const [titleCleanupPreview, setTitleCleanupPreview] = useState<TelegramLessonTitleCleanupResponse | null>(null);
    const [titleCleanupLoading, setTitleCleanupLoading] = useState(false);
    const [titleCleanupApplying, setTitleCleanupApplying] = useState(false);
    const [titleCleanupError, setTitleCleanupError] = useState<string | null>(null);
    const [convertLessonCodes, setConvertLessonCodes] = useState(true);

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
                    `${API_URL}/google/status`,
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

        async function loadTelegramStatus() {
            try {
                const response = await fetch(
                    `${API_URL}/telegram/auth/status`,
                    { credentials: "include" }
                );

                if (response.ok) {
                    const data = await response.json();
                    setTelegramConnected(data.status === "CONNECTED");
                }
            } catch {
                setTelegramConnected(false);
            }
        }

        loadCourse();
        loadDriveStatus();
        loadTelegramStatus();
    }, [id]);

    // Consulta o progresso quando uma aula é selecionada.
    useEffect(() => {
        if (!selectedLesson) {
            return;
        }

        let cancelled = false;

        setResumePosition(0);
        setMetadataLoadedLessonId(null);
        setProgressLoadedLessonId(null);
        resumedLessonId.current = null;
        lastSavedPosition.current = 0;

        async function loadProgress() {
            try {
                const progress = await getLessonProgress(selectedLesson!.id);

                if (cancelled) {
                    return;
                }

                const position = progress.completed ? 0 : progress.positionSeconds;

                setResumePosition(position);
                lastSavedPosition.current = position;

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
            } finally {
                if (!cancelled) {
                    setProgressLoadedLessonId(selectedLesson!.id);
                }
            }
        }

        loadProgress();

        return () => {
            cancelled = true;
        };
    }, [selectedLesson?.id]);

    // Garante que o Telegram esteja conectado antes de montar o player da aula.
    useEffect(() => {
        let cancelled = false;

        async function prepareSelectedLesson() {
            if (!selectedLesson) {
                setTelegramLessonReady(false);
                setTelegramLessonMessage(null);
                return;
            }

            const isTelegramLesson =
                selectedLesson.telegramChatId != null &&
                selectedLesson.telegramMessageId != null;

            if (!isTelegramLesson) {
                setTelegramLessonReady(true);
                setTelegramLessonMessage(null);
                return;
            }

            setTelegramLessonReady(false);
            setTelegramLessonMessage("Verificando conexão com o Telegram...");

            try {
                let status = await getTelegramAuthStatus();

                if (cancelled) return;

                if (status.status === "NOT_STARTED") {
                    setTelegramLessonMessage("Iniciando o Telegram...");
                    await startTelegram();
                }

                // Aguarda até cinco minutos, inclusive durante a autenticação manual.
                for (let attempt = 0; attempt < 300; attempt++) {
                    if (cancelled) return;

                    status = await getTelegramAuthStatus();

                    if (cancelled) return;

                    if (status.status === "CONNECTED") {
                        setTelegramConnected(true);
                        setTelegramLessonMessage(null);
                        setTelegramLessonReady(true);
                        return;
                    }

                    setTelegramConnected(false);

                    if (
                        status.status === "WAITING_PHONE" ||
                        status.status === "WAITING_CODE" ||
                        status.status === "WAITING_PASSWORD"
                    ) {
                        setTelegramLessonMessage(
                            `${status.message} Clique em "Importar do Telegram" para concluir a autenticação.`
                        );
                    } else if (
                        status.status === "LOGGING_OUT" ||
                        status.status === "CLOSING" ||
                        status.status === "CLOSED"
                    ) {
                        setTelegramLessonMessage(
                            "A conexão com o Telegram foi encerrada. Reinicie o backend e tente novamente."
                        );
                        return;
                    } else if (
                        status.status === "INITIALIZING" ||
                        status.status === "CONFIGURING"
                    ) {
                        setTelegramLessonMessage(status.message);
                    } else if (status.status === "NOT_STARTED") {
                        setTelegramLessonMessage("Iniciando o Telegram...");
                    } else {
                        setTelegramLessonMessage(
                            `Não foi possível preparar o Telegram: ${status.message}`
                        );
                        return;
                    }

                    await new Promise(resolve => window.setTimeout(resolve, 1000));
                }

                if (!cancelled) {
                    setTelegramLessonMessage(
                        "O Telegram demorou mais que o esperado para conectar. Tente novamente."
                    );
                }
            } catch (err) {
                console.error("Erro ao preparar o Telegram para a aula:", err);

                if (!cancelled) {
                    setTelegramConnected(false);
                    setTelegramLessonMessage(
                        "Não foi possível conectar ao Telegram. Verifique a conexão e tente novamente."
                    );
                }
            }
        }

        prepareSelectedLesson();

        return () => {
            cancelled = true;
        };
    }, [selectedLesson?.id]);

    // Aplica a posição salva apenas uma vez, após carregar metadados e progresso.
    useEffect(() => {
        if (
            !selectedLesson ||
            metadataLoadedLessonId !== selectedLesson.id ||
            progressLoadedLessonId !== selectedLesson.id ||
            !videoRef.current ||
            resumedLessonId.current === selectedLesson.id
        ) {
            return;
        }

        const video = videoRef.current;
        resumedLessonId.current = selectedLesson.id;

        if (resumePosition > 0) {
            video.currentTime = resumePosition;
        }

        video.play().catch(error => {
            console.warn("O navegador bloqueou a reprodução automática:", error);
        });
    }, [selectedLesson?.id, metadataLoadedLessonId, progressLoadedLessonId, resumePosition]);

    // Salva o progresso e atualiza o indicador da árvore.
    async function saveProgress(
        video: HTMLVideoElement,
        lessonId: number,
        completed?: boolean,
        force = false,
        allowDuringLessonChange = false
    ) {
        if (
            resumedLessonId.current !== lessonId ||
            (changingLesson.current && !allowDuringLessonChange)
        ) {
            return;
        }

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

        const previousSave = progressSaveQueues.current.get(lessonId) ?? Promise.resolve();

        const currentSave = previousSave
            .catch(() => undefined)
            .then(async () => {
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
            });

        progressSaveQueues.current.set(lessonId, currentSave);

        try {
            await currentSave;
        } catch (err) {
            console.error("Erro ao salvar progresso:", err);
        } finally {
            if (progressSaveQueues.current.get(lessonId) === currentSave) {
                progressSaveQueues.current.delete(lessonId);
            }
        }
    }


    async function changeLesson(lesson: Lesson, completed?: boolean) {
        if (changingLesson.current || selectedLesson?.id === lesson.id) {
            return;
        }

        changingLesson.current = true;

        const currentLesson = selectedLesson;
        const currentVideo = videoRef.current;

        try {
            if (
                currentLesson &&
                currentVideo &&
                resumedLessonId.current === currentLesson.id
            ) {
                currentVideo.pause();

                await saveProgress(
                    currentVideo,
                    currentLesson.id,
                    completed,
                    true,
                    true
                );
            }

            setSelectedLesson(lesson);
        } finally {
            changingLesson.current = false;
        }
    }

    async function handleUpdateLessonTitle(
        lesson: Lesson,
        newTitle: string
    ) {
        if (!course) return;

        try {
            const result = await updateLessonDisplayTitle(
                lesson.id,
                newTitle.trim() || null
            );

            const effectiveTitle = result.displayTitle?.trim() || lesson.title;

            setCourse(previous => {
                if (!previous) return previous;

                return {
                    ...previous,
                    modules: updateLessonTitleInModules(
                        previous.modules,
                        lesson.id,
                        effectiveTitle
                    )
                };
            });

            setSelectedLesson(previous =>
                previous?.id === lesson.id
                    ? { ...previous, title: effectiveTitle }
                    : previous
            );
        } catch (error) {
            console.error("Erro ao atualizar título da aula:", error);
            alert(
                error instanceof Error
                    ? error.message
                    : "Não foi possível atualizar o título da aula."
            );
        }
    }

    async function handlePreviewStructure() {
        if (!course) return;

        setStructureLoading(true);
        setStructureError(null);
        setStructurePreview(null);

        try {
            const preview = await previewTelegramCourseStructure(
                course.id,
                structureText
            );

            setStructurePreview(preview);
        } catch (error) {
            setStructureError(
                error instanceof Error
                    ? error.message
                    : 'Erro ao gerar prévia da estrutura.'
            );
        } finally {
            setStructureLoading(false);
        }
    }

    async function handleApplyStructure() {
        if (!course || !structurePreview) return;

        const hasErrors =
            structurePreview.totalUnmatchedCodes > 0 ||
            structurePreview.totalLessonsOutsideStructure > 0 ||
            structurePreview.duplicateStructureCodes.length > 0 ||
            structurePreview.duplicateLessonCodes.length > 0;

        if (hasErrors) {
            setStructureError(
                'Corrija os problemas apontados na prévia antes de aplicar.'
            );
            return;
        }

        const confirmed = window.confirm(
            'Tem certeza de que deseja reorganizar a estrutura deste curso?'
        );

        if (!confirmed) return;

        setStructureApplying(true);
        setStructureError(null);

        const previousLessonId = selectedLesson?.id;

        try {
            await applyTelegramCourseStructure(course.id, structureText);

            const updatedCourse = await getCourseContent(course.id);

            setCourse(updatedCourse);
            setLessonProgress(buildLessonProgress(updatedCourse.modules));

            if (previousLessonId) {
                const updatedLessons = flattenLessons(updatedCourse.modules);
                const updatedSelectedLesson = updatedLessons.find(
                    lesson => lesson.id === previousLessonId
                );

                if (updatedSelectedLesson) {
                    setSelectedLesson(updatedSelectedLesson);
                }
            }

            setStructurePreview(null);
            setStructureEditorOpen(false);
            setStructureText('');
        } catch (error) {
            setStructureError(
                error instanceof Error
                    ? error.message
                    : 'Erro ao aplicar a estrutura do curso.'
            );
        } finally {
            setStructureApplying(false);
        }
    }

    async function handlePreviewTitleCleanup() {
        if (!course) return;

        setTitleCleanupLoading(true);
        setTitleCleanupError(null);
        setTitleCleanupPreview(null);

        try {
            const texts = textsToRemove
                .split('\n')
                .map(text => text.trim())
                .filter(Boolean);

            const preview = await previewTelegramLessonTitles(
                course.id,
                texts,
                convertLessonCodes
            );

            setTitleCleanupPreview(preview);
        } catch (error) {
            setTitleCleanupError(
                error instanceof Error
                    ? error.message
                    : 'Erro ao gerar prévia da limpeza dos títulos.'
            );
        } finally {
            setTitleCleanupLoading(false);
        }
    }

    async function handleApplyTitleCleanup() {
        if (!course || !titleCleanupPreview) return;

        if (titleCleanupPreview.totalFound === 0) {
            setTitleCleanupError('Nenhum título precisa ser alterado.');
            return;
        }

        const confirmed = window.confirm(
            `Deseja aplicar a limpeza em ${titleCleanupPreview.totalFound} aulas?`
        );

        if (!confirmed) return;

        setTitleCleanupApplying(true);
        setTitleCleanupError(null);

        const previousLessonId = selectedLesson?.id;

        try {
            await applyTelegramLessonTitles(
                course.id,
                textsToRemove
                    .split('\n')
                    .map(text => text.trim())
                    .filter(Boolean),
                convertLessonCodes
            );
            const updatedCourse = await getCourseContent(course.id);

            setCourse(updatedCourse);
            setLessonProgress(buildLessonProgress(updatedCourse.modules));

            if (previousLessonId) {
                const updatedLessons = flattenLessons(updatedCourse.modules);
                const updatedSelectedLesson = updatedLessons.find(
                    lesson => lesson.id === previousLessonId
                );

                if (updatedSelectedLesson) {
                    setSelectedLesson(updatedSelectedLesson);
                }
            }

            setTitleCleanupPreview(null);
            setTitleCleanupOpen(false);
            setTextsToRemove('');
        } catch (error) {
            setTitleCleanupError(
                error instanceof Error
                    ? error.message
                    : 'Erro ao aplicar a limpeza dos títulos.'
            );
        } finally {
            setTitleCleanupApplying(false);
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

        const duration = video && Number.isFinite(video.duration) && video.duration > 0
            ? Math.floor(video.duration)
            : currentProgress?.durationSeconds ?? selectedLesson.durationSeconds ?? null;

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
            console.error("Não foi possível atualizar o status de leitura.");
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
            telegramConnected={telegramConnected}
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

                                                <div className="video-settings">
                                                    <button
                                                        type="button"
                                                        className={`lesson-completion-btn ${selectedMaterial.read ? "completed" : ""}`}
                                                        onClick={toggleMaterialRead}
                                                    >
                                                        {selectedMaterial.read
                                                            ? "✓ Lido"
                                                            : "Marcar como lido"}
                                                    </button>

                                                    <button
                                                        type="button"
                                                        className="lesson-completion-btn"
                                                        onClick={togglePdfFullscreen}
                                                    >
                                                        {isPdfFullscreen ? "Sair da tela cheia" : "⛶ Tela cheia"}
                                                    </button>
                                                </div>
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
                                                            void changeLesson(previousLesson);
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
                                                            void changeLesson(nextLesson);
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
                                        {(selectedLesson.telegramChatId == null || selectedLesson.telegramMessageId == null || telegramLessonReady) ? (
                                            <video
                                                ref={videoRef}
                                                key={selectedLesson.id}
                                                className="video-player"
                                                controls
                                                preload="metadata"
                                                playsInline
                                                crossOrigin="use-credentials"
                                                onLoadedMetadata={(event) => {
                                                    const video = event.currentTarget;
                                                    const savedRate = Number(
                                                        localStorage.getItem("personal-lms-playback-rate")
                                                    );

                                                    if (Number.isFinite(savedRate) && savedRate >= 0.25 && savedRate <= 5) {
                                                        video.playbackRate = savedRate;
                                                    }

                                                    setMetadataLoadedLessonId(selectedLesson.id);
                                                }}
                                                onRateChange={(event) => {
                                                    localStorage.setItem(
                                                        "personal-lms-playback-rate",
                                                        String(event.currentTarget.playbackRate)
                                                    );
                                                }}
                                                onTimeUpdate={(event) => {
                                                    saveProgress(
                                                        event.currentTarget,
                                                        selectedLesson.id
                                                    );
                                                }}
                                                onPause={(event) => {
                                                    saveProgress(
                                                        event.currentTarget,
                                                        selectedLesson.id,
                                                        undefined,
                                                        true
                                                    );
                                                }}
                                                onEnded={() => {
                                                    if (nextLesson) {
                                                        void changeLesson(nextLesson, true);
                                                    } else {
                                                        void saveProgress(
                                                            videoRef.current!,
                                                            selectedLesson.id,
                                                            true,
                                                            true
                                                        );
                                                    }
                                                }}
                                            >
                                                <source
                                                    src={
                                                        selectedLesson.telegramChatId != null
                                                            && selectedLesson.telegramMessageId != null
                                                            ? `${API_URL}/telegram/lessons/${selectedLesson.id}/stream`
                                                            : `${API_URL}/google/files/${selectedLesson.driveFileId}/stream`
                                                    }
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
                                        ) : (
                                            <div className="course-player-empty" role="status">
                                                <PlayCircle size={48} />
                                                <h2>Preparando aula do Telegram</h2>
                                                <p>
                                                    {telegramLessonMessage ?? "Aguardando conexão com o Telegram..."}
                                                </p>
                                            </div>
                                        )}



                                        <div className="course-player-info">
                                            <div className="lesson-header">
                                                <span className="eyebrow">AULA SELECIONADA</span>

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
                                                            void changeLesson(previousLesson);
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
                                                            void changeLesson(nextLesson);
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

                                    <button
                                        type="button"
                                        onClick={() => {
                                            setStructureEditorOpen(open => !open);
                                            setStructureError(null);
                                            setStructurePreview(null);
                                        }}
                                    >
                                        {structureEditorOpen ? 'Fechar reorganização' : 'Reorganizar estrutura'}
                                    </button>

                                    <button
                                        type="button"
                                        onClick={() => {
                                            setTitleCleanupOpen(open => !open);
                                            setTitleCleanupError(null);
                                            setTitleCleanupPreview(null);
                                        }}
                                    >
                                        {titleCleanupOpen ? 'Fechar limpeza' : 'Limpar títulos das aulas'}
                                    </button>
                                </div>

                                {structureEditorOpen && (
                                    <div className="structure-editor">
                                        <h3>Reorganizar estrutura do curso</h3>

                                        <p>
                                            Informe a nova organização dos módulos, submódulos e aulas.
                                            Utilize os códigos das aulas importadas do Telegram.
                                        </p>

                                        <textarea
                                            value={structureText}
                                            onChange={event => {
                                                setStructureText(event.target.value);
                                                setStructurePreview(null);
                                                setStructureError(null);
                                            }}
                                            placeholder={`# Módulo 1

                                                - #A001
                                                - #A002

                                                ## Submódulo 1.1

                                                - #A003

                                                # Módulo 2

                                                - #A004`}
                                            rows={12}
                                        />

                                        <button
                                            type="button"
                                            onClick={() => void handlePreviewStructure()}
                                            disabled={structureLoading || !structureText.trim()}
                                        >
                                            {structureLoading ? 'Gerando prévia...' : 'Gerar prévia'}
                                        </button>

                                        {structureError && (
                                            <p className="structure-error">{structureError}</p>
                                        )}

                                        {structurePreview && (
                                            <div className="structure-preview">
                                                <div className="structure-preview-content">
                                                    <h3>Prévia da reorganização</h3>

                                                    <p>
                                                        Módulos: {structurePreview.totalModules} |
                                                        Submódulos: {structurePreview.totalSubmodules} |
                                                        Aulas identificadas: {structurePreview.totalMatchedLessons}
                                                    </p>

                                                    <p>
                                                        Códigos informados: {structurePreview.totalCodes} |
                                                        Códigos não encontrados: {structurePreview.totalUnmatchedCodes} |
                                                        Aulas fora da estrutura: {structurePreview.totalLessonsOutsideStructure}
                                                    </p>

                                                    {(structurePreview.duplicateStructureCodes.length > 0 ||
                                                        structurePreview.duplicateLessonCodes.length > 0 ||
                                                        structurePreview.totalUnmatchedCodes > 0 ||
                                                        structurePreview.totalLessonsOutsideStructure > 0) && (
                                                            <div className="structure-error">
                                                                <strong>Existem inconsistências que precisam ser corrigidas.</strong>

                                                                {structurePreview.duplicateStructureCodes.length > 0 && (
                                                                    <p>
                                                                        Códigos repetidos no texto: {' '}
                                                                        {structurePreview.duplicateStructureCodes.join(', ')}
                                                                    </p>
                                                                )}

                                                                {structurePreview.duplicateLessonCodes.length > 0 && (
                                                                    <p>
                                                                        Códigos repetidos nas aulas: {' '}
                                                                        {structurePreview.duplicateLessonCodes.join(', ')}
                                                                    </p>
                                                                )}
                                                            </div>
                                                        )}

                                                    {structurePreview.modules.map((module, moduleIndex) => (
                                                        <div key={`${module.title}-${moduleIndex}`}>
                                                            <h4>{module.title}</h4>

                                                            {module.lessons.map(lesson => (
                                                                <p key={lesson.lessonId}>
                                                                    {lesson.code.replace(/^[A-Za-z]/, '')} — {lesson.currentTitle.replace(
                                                                        new RegExp(`^#?${lesson.code}\\s*[-–—:]?\\s*`, 'i'),
                                                                        ''
                                                                    )}
                                                                </p>
                                                            ))}

                                                            {module.unmatchedCodes.length > 0 && (
                                                                <p className="structure-error">
                                                                    Códigos não encontrados: {module.unmatchedCodes.join(', ')}
                                                                </p>
                                                            )}

                                                            {module.submodules.map((submodule, submoduleIndex) => (
                                                                <div key={`${submodule.title}-${submoduleIndex}`}>
                                                                    <h5>{submodule.title}</h5>

                                                                    {submodule.lessons.map(lesson => (
                                                                        <p key={lesson.lessonId}>
                                                                            {lesson.code.replace(/^[A-Za-z]/, '')} — {lesson.currentTitle.replace(
                                                                                new RegExp(`^#?${lesson.code}\\s*[-–—:]?\\s*`, 'i'),
                                                                                ''
                                                                            )}
                                                                        </p>
                                                                    ))}

                                                                    {submodule.unmatchedCodes.length > 0 && (
                                                                        <p className="structure-error">
                                                                            Códigos não encontrados: {submodule.unmatchedCodes.join(', ')}
                                                                        </p>
                                                                    )}
                                                                </div>
                                                            ))}
                                                        </div>
                                                    ))}

                                                    {structurePreview.lessonsOutsideStructure.length > 0 && (
                                                        <div>
                                                            <h4>Aulas que ficaram fora da estrutura</h4>

                                                            {structurePreview.lessonsOutsideStructure.map(lesson => (
                                                                <p key={lesson.lessonId}>
                                                                    {lesson.code.replace(/^[A-Za-z]/, '')} — {lesson.currentTitle.replace(
                                                                        new RegExp(`^#?${lesson.code}\\s*[-–—:]?\\s*`, 'i'),
                                                                        ''
                                                                    )}
                                                                </p>
                                                            ))}
                                                        </div>
                                                    )}

                                                </div>

                                                <button
                                                    className="structure-confirm-button"
                                                    type="button"
                                                    onClick={() => void handleApplyStructure()}
                                                    disabled={
                                                        structureApplying ||
                                                        structurePreview.totalUnmatchedCodes > 0 ||
                                                        structurePreview.totalLessonsOutsideStructure > 0 ||
                                                        structurePreview.duplicateStructureCodes.length > 0 ||
                                                        structurePreview.duplicateLessonCodes.length > 0
                                                    }
                                                >
                                                    {structureApplying ? 'Aplicando...' : 'Confirmar reorganização'}
                                                </button>
                                            </div>
                                        )}
                                    </div>
                                )}

                                {titleCleanupOpen && (
                                    <div className="structure-editor">
                                        <h3>Limpar títulos das aulas</h3>

                                        <p>
                                            Você pode converter os códigos do Telegram, como #A001,
                                            para números sequenciais, e informar textos adicionais
                                            que deseja remover dos títulos.
                                        </p>

                                        <label className="cleanup-option">
                                            <input
                                                type="checkbox"
                                                checked={convertLessonCodes}
                                                onChange={event => {
                                                    setConvertLessonCodes(event.target.checked);
                                                    setTitleCleanupPreview(null);
                                                    setTitleCleanupError(null);
                                                }}
                                            />
                                            Converter códigos das aulas automaticamente
                                            (ex.: #F004 → 4)
                                        </label>

                                        <label htmlFor="texts-to-remove">
                                            Textos adicionais para remover (um por linha)
                                        </label>

                                        <textarea
                                            id="texts-to-remove"
                                            value={textsToRemove}
                                            onChange={event => {
                                                setTextsToRemove(event.target.value);
                                                setTitleCleanupPreview(null);
                                                setTitleCleanupError(null);
                                            }}
                                            placeholder={`Exemplo:
                                                Canal XYZ
                                                Material exclusivo`}
                                            rows={4}
                                        />

                                        <button
                                            type="button"
                                            onClick={() => void handlePreviewTitleCleanup()}
                                            disabled={titleCleanupLoading}
                                        >
                                            {titleCleanupLoading ? 'Gerando prévia...' : 'Gerar prévia'}
                                        </button>

                                        {titleCleanupError && (
                                            <p className="structure-error">{titleCleanupError}</p>
                                        )}

                                        {titleCleanupPreview && (
                                            <div className="structure-preview">
                                                <div className="structure-preview-content">
                                                    <h3>Prévia da limpeza</h3>

                                                    <p>
                                                        Aulas que serão alteradas: {titleCleanupPreview.totalFound}
                                                    </p>

                                                    {titleCleanupPreview.lessons.map(lesson => (
                                                        <div key={lesson.lessonId}>
                                                            <p>
                                                                <strong>Atual:</strong> {lesson.currentTitle}
                                                            </p>
                                                            <p>
                                                                <strong>Novo:</strong> {lesson.proposedTitle}
                                                            </p>
                                                            <hr />
                                                        </div>
                                                    ))}
                                                </div>

                                                <button
                                                    className="structure-confirm-button"
                                                    type="button"
                                                    onClick={() => void handleApplyTitleCleanup()}
                                                    disabled={
                                                        titleCleanupApplying ||
                                                        titleCleanupPreview.totalFound === 0
                                                    }
                                                >
                                                    {titleCleanupApplying
                                                        ? 'Aplicando...'
                                                        : 'Confirmar limpeza'}
                                                </button>
                                            </div>
                                        )}
                                    </div>
                                )}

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
                                                void changeLesson(lesson);
                                            }}
                                            onSelectMaterial={(material) => {
                                                setSelectedMaterial(material);
                                            }}
                                            onUpdateLessonTitle={handleUpdateLessonTitle}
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
