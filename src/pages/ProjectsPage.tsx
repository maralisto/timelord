import { Archive, ArchiveRestore, Pencil, Plus, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { entryMinutes } from '../lib/calc';
import { endOfMonth, startOfMonth } from '../lib/dates';
import { PROJECT_COLORS, uid } from '../lib/defaults';
import { fmtDec, fmtHM } from '../lib/format';
import { useStore } from '../store';
import type { Project } from '../types';
import { Badge, Field, Modal, PageHead, ProjectDot } from '../ui';

function ProjectModal({ project, onClose }: { project?: Project; onClose: () => void }) {
  const { data, update } = useStore();
  const [name, setName] = useState(project?.name ?? '');
  const [client, setClient] = useState(project?.client ?? '');
  const [color, setColor] = useState(project?.color ?? PROJECT_COLORS[data.projects.length % PROJECT_COLORS.length]);
  const [submitted, setSubmitted] = useState(false);

  const trimmed = name.trim();
  const duplicate = data.projects.some((p) => p.id !== project?.id && p.name.toLowerCase() === trimmed.toLowerCase());
  const error = !trimmed ? 'Bitte einen Namen eingeben.' : duplicate ? 'Ein Projekt mit diesem Namen gibt es schon.' : null;

  const save = () => {
    setSubmitted(true);
    if (error) return;
    const saved: Project = {
      id: project?.id ?? uid(),
      name: trimmed,
      client: client.trim(),
      color,
      archived: project?.archived ?? false,
    };
    update((d) => ({
      ...d,
      projects: project ? d.projects.map((p) => (p.id === saved.id ? saved : p)) : [...d.projects, saved],
    }));
    onClose();
  };

  return (
    <Modal
      title={project ? 'Projekt bearbeiten' : 'Neues Projekt'}
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose}>
            Abbrechen
          </button>
          <button className="btn btn-primary" onClick={save}>
            Speichern
          </button>
        </>
      }
    >
      <div className="form-grid">
        <Field label="Name" error={submitted ? error : null}>
          <input type="text" value={name} autoFocus onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && save()} />
        </Field>
        <Field label="Kunde / Auftraggeber">
          <input type="text" value={client} onChange={(e) => setClient(e.target.value)} placeholder="optional" />
        </Field>
      </div>
      <div className="field">
        <span className="field-label">Farbe</span>
        <div className="swatches">
          {PROJECT_COLORS.map((c) => (
            <button
              key={c}
              type="button"
              className={`swatch${c === color ? ' selected' : ''}`}
              style={{ background: c }}
              onClick={() => setColor(c)}
              aria-label={`Farbe ${c}`}
            />
          ))}
        </div>
      </div>
    </Modal>
  );
}

export function ProjectsPage() {
  const { data, today, update } = useStore();
  const [modal, setModal] = useState<{ project?: Project } | null>(null);

  const totals = useMemo(() => {
    const from = startOfMonth(today);
    const to = endOfMonth(today);
    const map = new Map<string, { all: number; month: number; count: number }>();
    for (const e of data.entries) {
      const t = map.get(e.projectId) ?? { all: 0, month: 0, count: 0 };
      const min = entryMinutes(e);
      t.all += min;
      t.count += 1;
      if (e.date >= from && e.date <= to) t.month += min;
      map.set(e.projectId, t);
    }
    return map;
  }, [data.entries, today]);

  const projects = [...data.projects].sort(
    (a, b) => Number(a.archived) - Number(b.archived) || a.name.localeCompare(b.name, 'de'),
  );

  const toggleArchive = (p: Project) =>
    update((d) => ({ ...d, projects: d.projects.map((x) => (x.id === p.id ? { ...x, archived: !x.archived } : x)) }));

  const remove = (p: Project) => {
    const count = totals.get(p.id)?.count ?? 0;
    if (count > 0) {
      window.alert(
        `„${p.name}“ hat ${count} ${count === 1 ? 'Buchung' : 'Buchungen'} und kann nicht gelöscht werden. Archiviere das Projekt stattdessen.`,
      );
      return;
    }
    if (!window.confirm(`Projekt „${p.name}“ löschen?`)) return;
    update((d) => ({ ...d, projects: d.projects.filter((x) => x.id !== p.id) }));
  };

  return (
    <>
      <PageHead title="Projekte" sub="Jede Zeitbuchung wird einem Projekt zugeordnet">
        <button className="btn btn-primary" onClick={() => setModal({})}>
          <Plus size={16} /> Neues Projekt
        </button>
      </PageHead>

      <section className="card">
        {projects.length === 0 ? (
          <p className="muted">Noch kein Projekt angelegt.</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Projekt</th>
                  <th>Kunde</th>
                  <th className="num">Diesen Monat</th>
                  <th className="num">Gesamt</th>
                  <th className="num">Gesamt (dezimal)</th>
                  <th>Status</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {projects.map((p) => {
                  const t = totals.get(p.id);
                  return (
                    <tr key={p.id} className={p.archived ? 'row-muted' : ''}>
                      <td>
                        <ProjectDot color={p.color} />
                        <strong>{p.name}</strong>
                      </td>
                      <td>{p.client}</td>
                      <td className="num">{fmtHM(t?.month ?? 0)} h</td>
                      <td className="num">{fmtHM(t?.all ?? 0)} h</td>
                      <td className="num">{fmtDec(t?.all ?? 0)}</td>
                      <td>{p.archived ? <Badge tone="muted">archiviert</Badge> : <Badge tone="urlaub">aktiv</Badge>}</td>
                      <td className="actions">
                        <button className="icon-btn" onClick={() => setModal({ project: p })} title="Bearbeiten" aria-label="Projekt bearbeiten">
                          <Pencil size={15} />
                        </button>
                        <button
                          className="icon-btn"
                          onClick={() => toggleArchive(p)}
                          title={p.archived ? 'Wieder aktivieren' : 'Archivieren'}
                          aria-label={p.archived ? 'Projekt wieder aktivieren' : 'Projekt archivieren'}
                        >
                          {p.archived ? <ArchiveRestore size={15} /> : <Archive size={15} />}
                        </button>
                        <button className="icon-btn danger" onClick={() => remove(p)} title="Löschen" aria-label="Projekt löschen">
                          <Trash2 size={15} />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <p className="muted small">Archivierte Projekte bleiben in Berichten erhalten, stehen aber bei neuen Buchungen nicht mehr zur Auswahl.</p>
      </section>

      {modal ? <ProjectModal project={modal.project} onClose={() => setModal(null)} /> : null}
    </>
  );
}
