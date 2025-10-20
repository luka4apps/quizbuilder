import { useParams } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "../api/client";
import { useEffect, useMemo, useState } from "react";
import { DndContext, closestCenter, KeyboardSensor, PointerSensor, useSensor, useSensors } from "@dnd-kit/core";
import { arrayMove, SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";

function SortableItem({ id, children }: { id: string; children: React.ReactNode }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id });
  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.6 : 1,
  };
  return (
    <div ref={setNodeRef} style={style} {...attributes} {...listeners}>
      {children}
    </div>
  );
}

export default function EditorPage() {
  const { id = "" } = useParams();
  const qc = useQueryClient();
  const { data: quiz } = useQuery({ queryKey: ["quiz", id], queryFn: () => api.getQuiz(id), enabled: !!id });
  const { data: questions = [] } = useQuery({ queryKey: ["questions", id], queryFn: () => api.listQuestions(id), enabled: !!id });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = useMemo(() => questions.find((q: any) => q.id === selectedId) || questions[0], [questions, selectedId]);
  useEffect(() => {
    if (!selectedId && questions[0]) setSelectedId(questions[0].id);
  }, [questions, selectedId]);

  // DnD sensors
  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  // Reorder mutation
  const reorder = useMutation({
    mutationFn: async ({ activeId, overId }: { activeId: string; overId: string }) => {
      const ids = questions.map((q: any) => q.id);
      const oldIndex = ids.indexOf(activeId);
      const newIndex = ids.indexOf(overId);
      const nextOrder = arrayMove(questions, oldIndex, newIndex).map((q: any, i: number) => ({ id: q.id, orderIndex: i }));
      // Optimistic client update
      qc.setQueryData(["questions", id], nextOrder.map((o) => ({ ...(questions.find((q: any) => q.id === o.id) as any), orderIndex: o.orderIndex })) as any);
      // Persist: call reorder endpoint for the moved item
      await api.reorderQuestion(activeId, newIndex);
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ["questions", id] }),
  });

  // Save mutation
  const save = useMutation({
    mutationFn: async (payload: any) => api.patchQuestion(payload.id, payload.body),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["questions", id] }),
  });

  return (
    <div className="min-h-screen">
      <div className="max-w-6xl mx-auto px-6 py-8 grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="md:col-span-1">
          <div className="text-sm uppercase tracking-wide text-zinc-500">Questions</div>
          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={(e: any) => {
            const { active, over } = e;
            if (over && active.id !== over.id) reorder.mutate({ activeId: String(active.id), overId: String(over.id) });
          }}>
            <SortableContext items={questions.map((q: any) => q.id)} strategy={verticalListSortingStrategy}>
              <div className="mt-3 grid gap-2">
                {questions
                  .slice()
                  .sort((a: any, b: any) => a.orderIndex - b.orderIndex)
                  .map((q: any, i: number) => (
                    <SortableItem id={q.id} key={q.id}>
                      <button onClick={() => setSelectedId(q.id)} className={`w-full text-left px-3 py-2 rounded border ${selected?.id === q.id ? "bg-zinc-100 border-zinc-300" : "hover:bg-zinc-50"}`}>
                        <div className="text-xs text-zinc-500">Question {i + 1}</div>
                        <div className="text-sm line-clamp-2">{q.content?.prompt || "Untitled"}</div>
                      </button>
                    </SortableItem>
                  ))}
              </div>
            </SortableContext>
          </DndContext>
        </div>
        <div className="md:col-span-2">
          <div className="flex items-baseline justify-between">
            <div>
              <div className="text-sm uppercase tracking-wide text-zinc-500">Editing</div>
              <div className="text-xl font-semibold">{quiz?.title}</div>
            </div>
            <div className="flex gap-2">
              <a href={`/@demo/${quiz?.slug}`} className="px-3 py-2 rounded border hover:bg-zinc-50" rel="noreferrer">Preview</a>
            </div>
          </div>
          {selected ? <EditorForm key={selected.id} q={selected} onSave={(body) => save.mutate({ id: selected.id, body })} /> : <div className="mt-6 text-sm text-zinc-500">Select a question to edit.</div>}
        </div>
      </div>
    </div>
  );
}

function EditorForm({ q, onSave }: { q: any; onSave: (body: any) => void }) {
  const [type, setType] = useState<string>(q.type);
  const [prompt, setPrompt] = useState<string>(q.content?.prompt || "");
  const [difficulty, setDifficulty] = useState<string>(q.content?.difficulty || "easy");
  const [weight, setWeight] = useState<number>(q.content?.weight || 1);
  const [rationale, setRationale] = useState<string>(q.content?.rationale || "");
  const [options, setOptions] = useState<string[]>(q.content?.options || ["", "", "", ""]);
  const [correct, setCorrect] = useState<any>(q.content?.correct ?? 0);
  const [synonyms, setSynonyms] = useState<string[]>((q.content?.synonyms as string[]) || []);

  useEffect(() => {
    setType(q.type);
    setPrompt(q.content?.prompt || "");
    setDifficulty(q.content?.difficulty || "easy");
    setWeight(q.content?.weight || 1);
    setRationale(q.content?.rationale || "");
    setOptions(q.content?.options || ["", "", "", ""]);
    setCorrect(q.content?.correct ?? 0);
    setSynonyms((q.content?.synonyms as string[]) || []);
  }, [q.id]);

  function save() {
    const body: any = { type, content: { prompt, difficulty, rationale, weight } };
    if (type === "mcq") {
      body.content.options = options;
      body.content.correct = typeof correct === "number" ? correct : 0;
    } else if (type === "true_false") {
      body.content.correct = !!correct;
    } else if (type === "short") {
      body.content.correct = String(correct || "").trim();
      body.content.synonyms = synonyms;
    }
    onSave(body);
  }

  return (
    <div className="mt-6 grid gap-4">
      <div>
        <label className="text-sm text-zinc-600">Type</label>
        <div className="mt-1 flex gap-2">
          {(["mcq", "true_false", "short"] as const).map((t) => (
            <button key={t} onClick={() => setType(t)} className={`px-3 py-1.5 rounded border text-sm ${type === t ? "bg-zinc-100 border-zinc-300" : "hover:bg-zinc-50"}`}>{t.replace("_", "/")}</button>
          ))}
        </div>
      </div>

      <div>
        <label className="text-sm text-zinc-600">Prompt</label>
        <textarea value={prompt} onChange={(e) => setPrompt(e.target.value)} className="mt-1 w-full h-28 px-3 py-2 border rounded" />
      </div>

      {type === "mcq" && (
        <div>
          <label className="text-sm text-zinc-600">Options</label>
          <div className="mt-2 grid gap-2">
            {options.map((opt, i) => (
              <div key={i} className="flex items-center gap-2">
                <input type="radio" name="mcq-correct" checked={correct === i} onChange={() => setCorrect(i)} />
                <input value={opt} onChange={(e) => setOptions(options.map((o, j) => (j === i ? e.target.value : o)))} className="flex-1 px-3 py-2 border rounded" />
              </div>
            ))}
            <div>
              <button onClick={() => setOptions([...options, ""])} className="text-sm text-brand-700 hover:underline">+ Add option</button>
            </div>
          </div>
        </div>
      )}

      {type === "true_false" && (
        <div>
          <label className="text-sm text-zinc-600">Answer</label>
          <div className="mt-1 flex gap-3 items-center">
            <label className="flex items-center gap-2 text-sm"><input type="radio" checked={!!correct === true} onChange={() => setCorrect(true)} /> True</label>
            <label className="flex items-center gap-2 text-sm"><input type="radio" checked={!!correct === false} onChange={() => setCorrect(false)} /> False</label>
          </div>
        </div>
      )}

      {type === "short" && (
        <div className="grid gap-3">
          <div>
            <label className="text-sm text-zinc-600">Correct Answer</label>
            <input value={String(correct || "")} onChange={(e) => setCorrect(e.target.value)} className="mt-1 w-full px-3 py-2 border rounded" />
          </div>
          <div>
            <label className="text-sm text-zinc-600">Accepted Synonyms</label>
            <div className="mt-2 flex flex-wrap gap-2">
              {synonyms.map((s, i) => (
                <span key={i} className="inline-flex items-center gap-2 px-2 py-1 rounded-full border text-xs">
                  {s}
                  <button className="text-zinc-500" onClick={() => setSynonyms(synonyms.filter((_, j) => j !== i))}>×</button>
                </span>
              ))}
            </div>
            <div className="mt-2 flex gap-2">
              <input placeholder="Add synonym" className="px-3 py-2 border rounded flex-1" onKeyDown={(e) => {
                if (e.key === "Enter") {
                  const v = (e.target as HTMLInputElement).value.trim();
                  if (v) setSynonyms([...synonyms, v]);
                  (e.target as HTMLInputElement).value = "";
                }
              }} />
            </div>
          </div>
        </div>
      )}

      <div className="grid md:grid-cols-3 gap-4">
        <div>
          <label className="text-sm text-zinc-600">Difficulty</label>
          <select value={difficulty} onChange={(e) => setDifficulty(e.target.value)} className="mt-1 w-full px-3 py-2 border rounded">
            <option value="easy">easy</option>
            <option value="medium">medium</option>
            <option value="hard">hard</option>
          </select>
        </div>
        <div>
          <label className="text-sm text-zinc-600">Weight</label>
          <input type="number" min={1} max={5} value={weight} onChange={(e) => setWeight(Number(e.target.value))} className="mt-1 w-full px-3 py-2 border rounded" />
        </div>
        <div>
          <label className="text-sm text-zinc-600">&nbsp;</label>
          <button onClick={save} className="mt-1 w-full px-3 py-2 rounded bg-brand-500 text-white hover:bg-brand-600">Save</button>
        </div>
      </div>

      <div>
        <label className="text-sm text-zinc-600">Rationale (optional)</label>
        <textarea value={rationale} onChange={(e) => setRationale(e.target.value)} className="mt-1 w-full h-24 px-3 py-2 border rounded" />
      </div>
    </div>
  );
}
