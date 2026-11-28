import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { BookOpen, CheckCircle2, ChevronRight, CirclePlay, Clock3, Cloud, Folder, GraduationCap, HardDrive, LayoutDashboard, Moon, Play, Plus, Search, Sun, Video, Trash2 } from 'lucide-react'
import AppLayout from "./components/AppLayout";
import type { CourseSummary } from "./types/course";
import { API_URL } from "./config/api";
import { flattenLessons, calculateCourseProgress } from "./utils/courseProgress";
import { getCourseContent } from "./services/courseService";
import type { CourseLesson, CourseProgress } from "./types/progress";
import { useNavigate } from "react-router-dom";
import { getDriveFolders, getDriveFolderTree, importDriveFolders } from "./services/driveService";
import type { DriveFolder, DriveFolderSearchResult, DriveFolderTree } from "./types/drive";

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
  const [driveCourseTitle, setDriveCourseTitle] = useState('')
  const [driveCourseDescription, setDriveCourseDescription] = useState('')
  const [driveImportError, setDriveImportError] = useState('')
  const [apiOnline, setApiOnline] = useState(false)
  const [driveConnected, setDriveConnected] = useState(false)
  const [driveFolders, setDriveFolders] = useState<DriveFolder[]>([])
  const [driveLoading, setDriveLoading] = useState(false)
  const [selectedDriveFolders, setSelectedDriveFolders] = useState<DriveFolder[]>([])
  const [showDriveImport, setShowDriveImport] = useState(false)
  const [importingDrive, setImportingDrive] = useState(false)
  const [driveSearchResults, setDriveSearchResults] = useState<DriveFolderSearchResult[]>([])
  const [driveSearchLoading, setDriveSearchLoading] = useState(false)
  const [driveCreatedCourseId, setDriveCreatedCourseId] = useState<number | null>(null)
  const [driveError, setDriveError] = useState('')
  const [showDriveExplorer, setShowDriveExplorer] = useState(false)
  const [folderPath, setFolderPath] = useState<DriveFolder[]>([])
  const [driveQuery, setDriveQuery] = useState('')
  const [courseProgress, setCourseProgress] = useState<
    Record<number, CourseProgress>
  >({});
  const [courseFilter, setCourseFilter] = useState<
    'all' | 'in-progress' | 'completed'
  >('all')

  const [courseSort, setCourseSort] = useState<
    'name-asc' | 'name-desc' | 'progress-desc' | 'progress-asc' | 'recent'
  >('recent');


  async function loadDriveFolders(folderId?: string) {
    setDriveLoading(true)
    setDriveError('')

    try {
      const folders = await getDriveFolders(folderId)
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

  function toggleDriveFolder(folder: DriveFolder) {
    setSelectedDriveFolders(current => {
      const alreadySelected = current.some(
        selected => selected.id === folder.id
      )

      if (alreadySelected) {
        return current.filter(selected => selected.id !== folder.id)
      }

      return [...current, folder]
    })
  }

  async function searchDriveFolders() {
    const searchTerm = driveQuery.trim().toLowerCase()

    if (!searchTerm) {
      setDriveSearchResults([])
      return
    }

    setDriveSearchLoading(true)
    setDriveError('')

    try {
      // Busca todas as pastas compartilhadas na raiz.
      const roots = await getDriveFolders()

      // Carrega a árvore completa de cada pasta compartilhada.
      const trees = await Promise.all(
        roots.map(folder => getDriveFolderTree(folder.id))
      )

      const results: DriveFolderSearchResult[] = []

      function traverseTree(
        folder: DriveFolderTree,
        parentPath: string
      ) {
        const currentPath = parentPath
          ? `${parentPath} / ${folder.name}`
          : folder.name

        if (folder.name.toLowerCase().includes(searchTerm)) {
          results.push({
            id: folder.id,
            name: folder.name,
            path: currentPath,
          })
        }

        folder.children.forEach(child => {
          traverseTree(child, currentPath)
        })
      }

      trees.forEach(tree => traverseTree(tree, ''))

      setDriveSearchResults(results)
    } catch (error) {
      setDriveError(
        error instanceof Error
          ? error.message
          : 'Erro ao pesquisar pastas no Google Drive.'
      )
    } finally {
      setDriveSearchLoading(false)
    }
  }

  function startDriveImport() {
    if (selectedDriveFolders.length === 0) {
      return
    }

    setDriveCourseTitle(selectedDriveFolders[0].name)
    setDriveCourseDescription('')
    setDriveImportError('')
    setShowDriveImport(true)
  }

  async function confirmDriveImport(e: FormEvent) {
    e.preventDefault()

    if (!driveCourseTitle.trim() || selectedDriveFolders.length === 0) {
      return
    }

    setImportingDrive(true)
    setDriveImportError('')

    try {
      let courseId = driveCreatedCourseId

      // 1. Cria o curso somente se ainda não existir um ID salvo
      if (courseId === null) {
        const response = await apiFetch('/courses', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            title: driveCourseTitle,
            description: driveCourseDescription,
          }),
        })

        if (!response.ok) {
          throw new Error('Não foi possível criar o curso.')
        }

        const created: CourseSummary = await response.json()

        courseId = created.id
        setDriveCreatedCourseId(created.id)
      }

      // 2. Importa as pastas no curso
      await importDriveFolders(
        courseId,
        selectedDriveFolders.map(folder => folder.id)
      )

      // 3. Atualiza a lista de cursos
      const coursesResponse = await apiFetch('/courses')

      if (!coursesResponse.ok) {
        throw new Error('Curso importado, mas não foi possível atualizar a lista.')
      }

      const updatedCourses: CourseSummary[] = await coursesResponse.json()
      setCourses(updatedCourses)

      // 4. Limpa o formulário e fecha a janela
      setSelectedDriveFolders([])
      setDriveCourseTitle('')
      setDriveCourseDescription('')
      setDriveCreatedCourseId(null)
      setShowDriveImport(false)
    } catch (error) {
      setDriveImportError(
        error instanceof Error
          ? error.message
          : 'Erro ao importar o curso.'
      )
    } finally {
      setImportingDrive(false)
    }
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

  const filtered = useMemo(() => {
    const result = courses.filter(course => {
      const matchesQuery = course.title
        .toLowerCase()
        .includes(query.toLowerCase());

      const progress = courseProgress[course.id];
      const percentage = progress?.percentage ?? 0;

      const matchesFilter =
        courseFilter === 'all' ||
        (courseFilter === 'in-progress' &&
          percentage > 0 &&
          percentage < 100) ||
        (courseFilter === 'completed' && percentage === 100);

      return matchesQuery && matchesFilter;
    });

    return [...result].sort((a, b) => {
      const progressA = courseProgress[a.id]?.percentage ?? 0;
      const progressB = courseProgress[b.id]?.percentage ?? 0;

      switch (courseSort) {
        case 'name-asc':
          return a.title.localeCompare(b.title, 'pt-BR');

        case 'name-desc':
          return b.title.localeCompare(a.title, 'pt-BR');

        case 'progress-desc':
          return progressB - progressA;

        case 'progress-asc':
          return progressA - progressB;

        case 'recent': {
          const dateA = Number(
            localStorage.getItem(`personal-lms-last-access-${a.id}`) ?? 0
          );
          const dateB = Number(
            localStorage.getItem(`personal-lms-last-access-${b.id}`) ?? 0
          );

          return dateB - dateA;
        }

        default:
          return 0;
      }
    });
  }, [courses, query, courseFilter, courseSort, courseProgress]);

  async function createCourse(e: FormEvent) {
    e.preventDefault()
    const response = await fetch(`${API_URL}/courses`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title, description }) })
    if (response.ok) { const created = await response.json(); setCourses(old => [...old, created]); setTitle(''); setDescription(''); setShowCreate(false); setApiOnline(true) }
    else alert('Não foi possível salvar. Verifique se o backend está em execução.')
  }

  async function handleDeleteCourse(courseId: number, courseTitle: string) {
    const confirmed = window.confirm(
      `Tem certeza que deseja excluir o curso "${courseTitle}"?\n\nEssa ação removerá o curso e seus dados de progresso desta plataforma. Os arquivos originais do Google Drive não serão apagados.`
    );

    if (!confirmed) return;

    try {
      const response = await fetch(`${API_URL}/courses/${courseId}`, {
        method: "DELETE",
      });

      if (!response.ok) {
        throw new Error("Não foi possível excluir o curso.");
      }

      setCourses(previous =>
        previous.filter(course => course.id !== courseId)
      );

      setCourseProgress(previous => {
        const updated = { ...previous };
        delete updated[courseId];
        return updated;
      });

      if (lastCourseId === courseId) {
        localStorage.removeItem("personal-lms-last-course");
        setLastCourseId(null);
      }

      localStorage.removeItem(`personal-lms-last-access-${courseId}`);
      localStorage.removeItem(`personal-lms-last-lesson-${courseId}`);

    } catch (error) {
      alert(
        error instanceof Error
          ? error.message
          : "Erro ao excluir o curso."
      );
    }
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
        <div className="toolbar">
          <div className="search">
            <Search size={17} />
            <input
              placeholder="Buscar um curso..."
              value={query}
              onChange={e => setQuery(e.target.value)}
            />
          </div>

          <div className="course-filters">
            <button
              className={courseFilter === 'all' ? 'active' : ''}
              onClick={() => setCourseFilter('all')}
            >
              Todos
            </button>

            <button
              className={courseFilter === 'in-progress' ? 'active' : ''}
              onClick={() => setCourseFilter('in-progress')}
            >
              Em andamento
            </button>

            <button
              className={courseFilter === 'completed' ? 'active' : ''}
              onClick={() => setCourseFilter('completed')}
            >
              Concluídos
            </button>
          </div>

          <div className="course-sort">
            <label htmlFor="course-sort">Ordenar:</label>

            <select
              id="course-sort"
              className="course-sort-select"
              style={{
                colorScheme: dark ? "dark" : "light",
                backgroundColor: dark ? "#1e1e2e" : "#ffffff",
                color: dark ? "#ffffff" : "#222222"
              }}
              value={courseSort}
              onChange={event =>
                setCourseSort(event.target.value as typeof courseSort)
              }
            >
              <option value="recent">Acesso recente</option>
              <option value="name-asc">Nome: A-Z</option>
              <option value="name-desc">Nome: Z-A</option>
              <option value="progress-desc">Maior progresso</option>
              <option value="progress-asc">Menor progresso</option>
            </select>
          </div>

          <span className="course-count">{filtered.length} cursos</span>
        </div>

        <div className="course-grid">{filtered.map((course, i) => <article className="course-card" key={course.id || course.title}>
          <div className={`course-cover cover-${i % 3}`}><div className="cover-top"><span className="cover-tag">CURSO</span><span className="cover-symbol">{i === 0 ? '01' : i === 1 ? '02' : '03'}</span></div><div className="cover-graphic">{i === 0 ? <CodeGraphic /> : i === 1 ? <LayersGraphic /> : <Cloud size={62} />}</div><div className="cover-bottom"><span>MINHA ESCOLA</span><span>• • •</span></div></div>
          <div className="course-info">
            <div className="course-card-actions">
              <button
                className="delete-course-btn"
                title="Excluir curso"
                aria-label={`Excluir curso ${course.title}`}
                onClick={() => handleDeleteCourse(course.id, course.title)}
              >
                <Trash2 size={16} />
              </button>
            </div>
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
                <div className="drive-search-row">
                  <input
                    type="text"
                    className="drive-search"
                    placeholder="Buscar pasta em todo o Google Drive..."
                    value={driveQuery}
                    onChange={e => {
                      setDriveQuery(e.target.value)
                      setDriveSearchResults([])
                    }}
                    onKeyDown={e => {
                      if (e.key === 'Enter') {
                        e.preventDefault()
                        searchDriveFolders()
                      }
                    }}
                  />

                  <button
                    type="button"
                    className="outline-btn"
                    onClick={searchDriveFolders}
                    disabled={driveSearchLoading || !driveQuery.trim()}
                  >
                    {driveSearchLoading ? 'Buscando...' : 'Buscar'}
                  </button>

                  {driveQuery && (
                    <button
                      type="button"
                      className="outline-btn"
                      onClick={() => {
                        setDriveQuery('')
                        setDriveSearchResults([])
                      }}
                    >
                      Limpar
                    </button>
                  )}
                </div>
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

                {selectedDriveFolders.length > 0 && (
                  <button
                    className="primary-btn"
                    onClick={startDriveImport}
                  >
                    Importar ({selectedDriveFolders.length})
                  </button>
                )}
              </div>
            </div>

            {driveLoading && <p>Carregando pastas...</p>}

            {driveError && (
              <p className="drive-error">{driveError}</p>
            )}

            {!driveLoading && !driveError && (
              <>
                {driveQuery.trim() ? (
                  <div className="drive-folder-grid">
                    {driveSearchResults.map(result => {
                      const selected = selectedDriveFolders.some(
                        folder => folder.id === result.id
                      )

                      return (
                        <div className="drive-folder" key={result.id}>
                          <div className="drive-folder-result">
                            <Folder size={25} />
                            <div>
                              <strong>{result.name}</strong>
                              <small>{result.path}</small>
                            </div>
                          </div>

                          <button
                            type="button"
                            className="drive-folder-select"
                            onClick={() => toggleDriveFolder({
                              id: result.id,
                              name: result.name,
                              parents: [],
                              modifiedTime: null,
                            })}
                          >
                            {selected ? 'Selecionada ✓' : 'Selecionar'}
                          </button>
                        </div>
                      )
                    })}

                    {driveSearchResults.length === 0 && (
                      <p>
                        {driveSearchLoading
                          ? 'Pesquisando...'
                          : 'Nenhum resultado. Clique em Buscar para pesquisar.'}
                      </p>
                    )}
                  </div>
                ) : (
                  <div className="drive-folder-grid">
                    {driveFolders.map(folder => {
                      const selected = selectedDriveFolders.some(
                        item => item.id === folder.id
                      )

                      return (
                        <div className="drive-folder" key={folder.id}>
                          <button
                            type="button"
                            className="drive-folder-open"
                            onClick={() => openFolder(folder)}
                          >
                            <Folder size={25} />
                            <div>
                              <strong>{folder.name}</strong>
                              <small>Pasta do Google Drive</small>
                            </div>
                          </button>

                          <button
                            type="button"
                            className="drive-folder-select"
                            onClick={() => toggleDriveFolder(folder)}
                          >
                            {selected ? 'Selecionada ✓' : 'Selecionar'}
                          </button>
                        </div>
                      )
                    })}

                    {driveFolders.length === 0 && (
                      <p>Nenhuma pasta encontrada.</p>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </section>

      {showCreate &&
        <div className="modal-backdrop"
          onClick={() => setShowCreate(false)}>
          <form className="modal" onSubmit={createCourse}
            onClick={e => e.stopPropagation()}>
            <button type="button" className="modal-close" onClick={() => setShowCreate(false)}>
              ×
            </button>
            <h2>Novo curso</h2>
            <p>Cadastre um curso manualmente ou importe do Drive na próxima etapa.</p>
            <label>Nome do curso<input required value={title} onChange={e => setTitle(e.target.value)} placeholder="Ex.: Java completo" /></label>
            <label>Descrição<textarea value={description} onChange={e => setDescription(e.target.value)} placeholder="Sobre este curso..." /></label>
            <button className="primary-btn full" type="submit">Salvar curso</button>
          </form>
        </div>}
      {showDriveImport && (
        <div
          className="modal-backdrop"
          onClick={() => {
            if (!importingDrive) setShowDriveImport(false)
          }}
        >
          <form
            className="modal"
            onSubmit={confirmDriveImport}
            onClick={e => e.stopPropagation()}
          >
            <h2>Importar curso do Google Drive</h2>

            <p>
              As pastas selecionadas serão importadas como módulos e aulas.
            </p>

            <div className="selected-folders-list">
              <strong>Pastas selecionadas ({selectedDriveFolders.length})</strong>

              {selectedDriveFolders.map(folder => (
                <div key={folder.id} className="selected-folder-item">
                  <Folder size={17} />
                  <span>{folder.name}</span>
                </div>
              ))}
            </div>

            <label>
              Nome do curso
              <input
                required
                value={driveCourseTitle}
                onChange={e => setDriveCourseTitle(e.target.value)}
                placeholder="Ex.: Java e Spring Boot"
              />
            </label>

            <label>
              Descrição
              <textarea
                value={driveCourseDescription}
                onChange={e => setDriveCourseDescription(e.target.value)}
                placeholder="Descrição do curso (opcional)"
              />
            </label>

            {driveImportError && (
              <p className="drive-error">{driveImportError}</p>
            )}

            <button
              className="primary-btn full"
              type="submit"
              disabled={importingDrive}
            >
              {importingDrive ? 'Importando...' : 'Criar curso e importar'}
            </button>

            <button
              className="outline-btn full"
              type="button"
              disabled={importingDrive}
              onClick={() => setShowDriveImport(false)}
            >
              Cancelar
            </button>
          </form>
        </div>
      )}
    </AppLayout>
  )
}
function CodeGraphic() {
  return <div className="code-graphic"><span /><span /><span /><b>{'{ }'}</b></div>
}
function LayersGraphic() {
  return <div className="layers-graphic"><i /><i /><i /></div>
}
