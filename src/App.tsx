import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { BookOpen, CheckCircle2, ChevronRight, CirclePlay, Clock3, Cloud, Folder, GraduationCap, HardDrive, LayoutDashboard, Moon, Play, Plus, Search, Sun, Video } from 'lucide-react'
import AppLayout from "./components/AppLayout";

import type { CourseSummary } from "./types/course";
import type { DriveFolder } from "./types/drive";
import { API_URL } from "./config/api";
import { flattenLessons, calculateCourseProgress } from "./utils/courseProgress";
import { getCourseContent } from "./services/courseService";
import type {
  CourseLesson,
  CourseProgress,
} from "./types/progress";
import { useNavigate } from "react-router-dom";

async function apiFetch(path: string, options: RequestInit = {}) {
  return fetch(`${API_URL}${path}`, {
    ...options,
    credentials: 'include',
    headers: {
      ...options.headers,
    },
  })
}

const samples: CourseSummary[] = [
  { id: 0, title: 'Java e Spring Boot', description: 'Do fundamento à construção de APIs modernas.', driveFolderId: null, moduleCount: 8, lessonCount: 42 },
  { id: 0, title: 'Arquitetura de Software', description: 'Design, padrões e sistemas distribuídos.', driveFolderId: null, moduleCount: 6, lessonCount: 28 },
  { id: 0, title: 'AWS para Desenvolvedores', description: 'Infraestrutura, serviços e aplicações cloud.', driveFolderId: null, moduleCount: 5, lessonCount: 31 },
]
export default function App() {
  const navigate = useNavigate();
  const [lastCourseId, setLastCourseId] = useState<number | null>(null);
  const [courses, setCourses] = useState<CourseSummary[]>(samples)
  const [dark, setDark] = useState(true)
  const [query, setQuery] = useState('')
  const [showCreate, setShowCreate] = useState(false)
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [apiOnline, setApiOnline] = useState(false)
  const [driveConnected, setDriveConnected] = useState(false)
  const [driveFolders, setDriveFolders] = useState<DriveFolder[]>([])
  const [driveLoading, setDriveLoading] = useState(false)
  const [driveError, setDriveError] = useState('')
  const [showDriveExplorer, setShowDriveExplorer] = useState(false)
  const [folderPath, setFolderPath] = useState<DriveFolder[]>([])
  const [courseProgress, setCourseProgress] = useState<
    Record<number, CourseProgress>
  >({});


  async function loadDriveFolders(folderId?: string) {
    setDriveLoading(true)
    setDriveError('')

    try {
      const endpoint = folderId
        ? `/google/folders/${folderId}/children`
        : '/google/folders'

      const response = await apiFetch(endpoint)

      if (!response.ok) {
        throw new Error('Não foi possível carregar as pastas do Google Drive.')
      }

      const folders: DriveFolder[] = await response.json()
      setDriveFolders(folders)
    } catch (error) {
      setDriveError(
        error instanceof Error
          ? error.message
          : 'Erro ao carregar pastas.'
      )
    } finally {
      setDriveLoading(false)
    }
  }

  function openFolder(folder: DriveFolder) {
    setFolderPath(current => [...current, folder])
    loadDriveFolders(folder.id)
  }

  function goBackFolder() {
    const newPath = folderPath.slice(0, -1)
    setFolderPath(newPath)

    const parentFolder = newPath[newPath.length - 1]
    loadDriveFolders(parentFolder?.id)
  }

  useEffect(() => {
    fetch(`${API_URL}/courses`, { credentials: 'include' })
      .then(r => {
        if (!r.ok) throw new Error()
        return r.json()
      })
      .then((data: CourseSummary[]) => {
        setCourses(data)
        setApiOnline(true)
      })
      .catch(() => setApiOnline(false))

    apiFetch('/google/status')
      .then(r => r.json())
      .then(data => {
        setDriveConnected(data.connected)

        if (data.connected) {
          loadDriveFolders()
        }
      })
      .catch(() => setDriveConnected(false))
  }, [])

  useEffect(() => {
    let cancelled = false;

    async function loadCoursesProgress() {
      const validCourses = courses.filter(course => course.id > 0);

      const results = await Promise.all(
        validCourses.map(async course => {
          try {
            const content = await getCourseContent(course.id);

            const lastLessonId = localStorage.getItem(
              `personal-lms-last-lesson-${course.id}`
            );

            const progress = calculateCourseProgress(
              content.modules,
              lastLessonId
            );

            return [course.id, progress] as const;
          } catch (error) {
            console.error(
              `Erro ao carregar progresso do curso ${course.title}:`,
              error
            );

            return null;
          }
        })
      );

      if (cancelled) return;

      const progressMap: Record<number, CourseProgress> = {};

      for (const result of results) {
        if (result) {
          progressMap[result[0]] = result[1];
        }
      }

      setCourseProgress(progressMap);
    }

    loadCoursesProgress();

    return () => {
      cancelled = true;
    };
  }, [courses]);

  useEffect(() => {
    const savedCourseId = localStorage.getItem("personal-lms-last-course");
    if (savedCourseId) {
      setLastCourseId(Number(savedCourseId));
    }
  }, []);

  const totalCompletedLessons = Object.values(courseProgress).reduce(
    (total, progress) => total + progress.completedLessons,
    0
  );

  const lastCourse = courses.find(
    course => course.id === lastCourseId
  ) ?? null;

  const lastCourseProgress = lastCourseId !== null
    ? courseProgress[lastCourseId]
    : undefined;

  const filtered = useMemo(() => courses.filter(c => c.title.toLowerCase().includes(query.toLowerCase())), [courses, query])
  async function createCourse(e: FormEvent) {
    e.preventDefault()
    const response = await fetch(`${API_URL}/courses`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title, description }) })
    if (response.ok) { const created = await response.json(); setCourses(old => [...old, created]); setTitle(''); setDescription(''); setShowCreate(false); setApiOnline(true) }
    else alert('Não foi possível salvar. Verifique se o backend está em execução.')
  }

  return (
    <AppLayout
      dark={dark}
      onToggleTheme={() => setDark(!dark)}
      apiOnline={apiOnline}
      driveConnected={driveConnected}
      pageTitle="Visão geral"
    >
      <section className="content">
        {lastCourse && (
          <div className="continue-learning-card">
            <div>
              <span className="eyebrow">CONTINUE DE ONDE PAROU</span>
              <h2>{lastCourse.title}</h2>

              <p>
                {lastCourseProgress?.lastLessonTitle ??
                  "Retome seu aprendizado de onde parou."}
              </p>

              <div className="course-progress">
                <div className="progress-label">
                  <span>Seu progresso</span>
                  <strong>
                    {lastCourseProgress?.percentage ?? 0}%
                  </strong>
                </div>

                <div className="progress-track">
                  <i
                    style={{
                      width: `${lastCourseProgress?.percentage ?? 0}%`,
                    }}
                  />
                </div>
              </div>
            </div>

            <button
              className="primary-btn"
              onClick={() => navigate(`/courses/${lastCourse.id}`)}
            >
              Continuar estudando <ChevronRight size={16} />
            </button>
          </div>
        )}
        <div className="welcome"><div><div className="eyebrow">SUA JORNADA DE APRENDIZADO</div><h1>Continue aprendendo<span>.</span></h1><p>Todo conhecimento em um só lugar. No seu ritmo.</p></div><div className="welcome-art"><div className="art-orbit orbit-one" /><div className="art-orbit orbit-two" /><div className="art-icon"><GraduationCap size={42} /></div></div></div>

        <div className="stats">
          <div className="stat-card"><div className="stat-icon purple"><BookOpen size={19} /></div><div><strong>{courses.length.toString().padStart(2, '0')}</strong><small>Cursos na biblioteca</small></div></div>
          <div className="stat-card"><div className="stat-icon green"><CheckCircle2 size={19} /></div><div><strong>--</strong><strong>{totalCompletedLessons}</strong>
            <small>Aulas concluídas</small></div></div>
          <div className="stat-card"><div className="stat-icon orange"><Clock3 size={19} /></div><div><strong>--</strong><small>Horas estudadas</small></div></div>
        </div>

        <div className="section-heading"><div><h2>Meus cursos</h2><p>Seus cursos organizados em um só lugar</p></div><button className="primary-btn" onClick={() => setShowCreate(true)}><Plus size={17} /> Novo curso</button></div>
        <div className="toolbar"><div className="search"><Search size={17} /><input placeholder="Buscar um curso..." value={query} onChange={e => setQuery(e.target.value)} /></div><span className="course-count">{filtered.length} cursos</span></div>

        <div className="course-grid">{filtered.map((course, i) => <article className="course-card" key={course.id || course.title}>
          <div className={`course-cover cover-${i % 3}`}><div className="cover-top"><span className="cover-tag">CURSO</span><span className="cover-symbol">{i === 0 ? '01' : i === 1 ? '02' : '03'}</span></div><div className="cover-graphic">{i === 0 ? <CodeGraphic /> : i === 1 ? <LayersGraphic /> : <Cloud size={62} />}</div><div className="cover-bottom"><span>MINHA ESCOLA</span><span>• • •</span></div></div>
          <div className="course-info">
            <div className="course-meta">
              <span><BookOpen size={13} /> {course.moduleCount} módulos</span><span>
                <Video size={13} /> {course.lessonCount} aulas</span>
            </div>
            <h3>{course.title}</h3><p>{course.description || 'Seu próximo passo na jornada de aprendizado.'}</p>
            <div className="course-progress">
              <div className="progress-label">
                <span>Seu progresso</span>
                <strong>
                  {courseProgress[course.id]?.percentage ?? 0}%
                </strong>
              </div>

              <div className="progress-track">
                <i
                  style={{
                    width: `${courseProgress[course.id]?.percentage ?? 0}%`,
                  }}
                />
              </div>
            </div>
            <button
              className="continue-btn"
              onClick={() => navigate(`/courses/${course.id}`)}
            >
              Acessar curso <ChevronRight size={16} />
            </button>

          </div>
        </article>)}
          {filtered.length === 0 && <div className="empty">Nenhum curso encontrado.</div>}</div>

        <div className="drive-banner">
          <div className="drive-banner-icon">
            <HardDrive size={23} />
          </div>
          <div>
            <strong>Seus cursos estão no Google Drive?</strong>
            <p>Conecte sua conta e importe automaticamente as pastas, módulos e aulas.</p>
          </div>
          <button
            className="outline-btn"
            onClick={() => {
              if (driveConnected) {
                setShowDriveExplorer(!showDriveExplorer)
              } else {
                window.location.href =
                  'http://localhost:8080/oauth2/authorization/google'
              }
            }}
          >
            {driveConnected ? 'Explorar pastas' : 'Conectar Drive'}
            <ChevronRight size={16} />
          </button>
        </div>
        {showDriveExplorer && (
          <div className="drive-explorer">
            <div className="section-heading">
              <div>
                <h2>Google Drive</h2>
                <p>
                  {folderPath.length === 0
                    ? 'Pastas compartilhadas com você'
                    : folderPath.map(folder => folder.name).join(' / ')}
                </p>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                {folderPath.length > 0 && (
                  <button className="outline-btn" onClick={goBackFolder}>
                    Voltar
                  </button>
                )}

                <span className="course-count">
                  {driveFolders.length} pastas
                </span>
              </div>
            </div>

            {driveLoading && <p>Carregando pastas...</p>}

            {driveError && (
              <p className="drive-error">{driveError}</p>
            )}

            {!driveLoading && !driveError && (
              <div className="drive-folder-grid">
                {driveFolders.map(folder => (
                  <div
                    className="drive-folder"
                    key={folder.id}
                    onClick={() => openFolder(folder)}
                    style={{ cursor: 'pointer' }}
                  >
                    <Folder size={25} />
                    <div>
                      <strong>{folder.name}</strong>
                      <small>Pasta do Google Drive</small>
                    </div>
                  </div>
                ))}

                {driveFolders.length === 0 && (
                  <p>Nenhuma pasta encontrada.</p>
                )}
              </div>
            )}
          </div>
        )}
      </section>

      {showCreate && <div className="modal-backdrop" onClick={() => setShowCreate(false)}><form className="modal" onSubmit={createCourse} onClick={e => e.stopPropagation()}><button type="button" className="modal-close" onClick={() => setShowCreate(false)}>×</button><h2>Novo curso</h2><p>Cadastre um curso manualmente ou importe do Drive na próxima etapa.</p><label>Nome do curso<input required value={title} onChange={e => setTitle(e.target.value)} placeholder="Ex.: Java completo" /></label><label>Descrição<textarea value={description} onChange={e => setDescription(e.target.value)} placeholder="Sobre este curso..." /></label><button className="primary-btn full" type="submit">Salvar curso</button></form></div>}
    </AppLayout>
  )
}
function CodeGraphic() { return <div className="code-graphic"><span /><span /><span /><b>{'{ }'}</b></div> }
function LayersGraphic() { return <div className="layers-graphic"><i /><i /><i /></div> }
