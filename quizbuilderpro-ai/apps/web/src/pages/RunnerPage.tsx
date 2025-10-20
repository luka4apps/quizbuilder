import { useParams, useNavigate } from "react-router-dom";
import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "../api/client";
import { motion, AnimatePresence } from "framer-motion";

type Question = { id: string; type: "mcq" | "true_false" | "short"; orderIndex: number; content: any };

export default function RunnerPage() {
  const { username = "demo", slug = "demo-quiz" } = useParams();
  const navigate = useNavigate();
  const metaQuery = useQuery({ queryKey: ["pub-meta", username, slug], queryFn: () => api.getPublicQuiz(username!, slug!) });
  const qsQuery = useQuery({ queryKey: ["pub-qs", username, slug], queryFn: () => api.getPublicQuestions(username!, slug!) });
  const meta = metaQuery.data;
  const page = qsQuery.data;
  const items: Question[] = page?.items || [];

  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, any>>({});

  const current = items[index];
  const progress = items.length ? Math.round(((index + 1) / items.length) * 100) : 0;

  function next() {
    if (index < items.length - 1) setIndex(index + 1);
  }
  function prev() {
    if (index > 0) setIndex(index - 1);
  }
  function submit() {
    // compute weighted score S = sum(w_i*c_i)/sum(w_i)
    let num = 0;
    let den = 0;
    for (const q of items) {
      const w = Number(q.content?.weight || 1);
      den += w;
      const a = answers[q.id];
      let c = 0;
      if (q.type === "mcq") c = Number(a === q.content?.correct);
      else if (q.type === "true_false") c = Number(Boolean(a) === Boolean(q.content?.correct));
      else if (q.type === "short") {
        const norm = (s: string) => String(s || "").trim().toLowerCase();
        const expected = norm(q.content?.correct);
        const syns: string[] = (q.content?.synonyms || []).map(norm);
        const got = norm(a);
        c = Number(got === expected || syns.includes(got));
      }
      num += w * c;
    }
    const S = den > 0 ? num / den : 0;
    navigate(`/@:username/:slug/summary`.replace(":username", username!).replace(":slug", slug!), { state: { score: S, answers } });
  }

  // Loading and error states for robustness during development
  if (metaQuery.isLoading || qsQuery.isLoading) {
    return (
      <div className="min-h-screen grid place-items-center">
        <div className="text-sm text-zinc-500">Loading quiz…</div>
      </div>
    );
  }

  if (metaQuery.isError || qsQuery.isError) {
    const err = (metaQuery.error || qsQuery.error) as Error;
    return (
      <div className="min-h-screen grid place-items-center">
        <div className="text-center">
          <div className="text-lg font-semibold">Unable to load quiz</div>
          <div className="mt-2 text-sm text-red-600 break-all">{err?.message || "Unknown error"}</div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-white">
      <div className="max-w-2xl mx-auto px-6 py-10">
        <div className="text-sm text-zinc-500">{meta?.title || "Quiz"}</div>
        <div className="mt-2 h-1 w-full bg-zinc-200 rounded">
          <div className="h-1 bg-brand-500 rounded" style={{ width: `${progress}%` }} />
        </div>

        <div className="mt-8">
          <AnimatePresence mode="wait">
            <motion.div
              key={current?.id || "done"}
              initial={{ opacity: 0, x: 16 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -16 }}
              transition={{ duration: 0.2 }}
              className="rounded-xl border p-6 shadow-sm bg-white"
            >
              {current ? (
                <QuestionCard q={current} value={answers[current.id]} onChange={(v) => setAnswers({ ...answers, [current.id]: v })} />
              ) : (
                <div className="text-center py-20">
                  <div className="text-xl font-semibold">You're all set!</div>
                </div>
              )}
            </motion.div>
          </AnimatePresence>
        </div>

        <div className="mt-6 flex items-center justify-between">
          <button onClick={prev} disabled={index === 0} className="px-4 py-2 rounded border disabled:opacity-50">Back</button>
          {index < items.length - 1 ? (
            <button onClick={next} className="px-4 py-2 rounded bg-brand-500 text-white hover:bg-brand-600">Next</button>
          ) : (
            <button onClick={submit} className="px-4 py-2 rounded bg-brand-600 text-white hover:bg-brand-700">Submit</button>
          )}
        </div>
      </div>
    </div>
  );
}

function QuestionCard({ q, value, onChange }: { q: Question; value: any; onChange: (v: any) => void }) {
  return (
    <div>
      <div className="text-xs text-zinc-500 mb-2">Question {q.orderIndex + 1}</div>
      <div className="text-lg font-semibold">{q.content?.prompt}</div>
      {q.type === "mcq" && (
        <div className="mt-4 grid gap-2">
          {q.content?.options?.map((opt: string, i: number) => (
            <label key={i} className={`px-3 py-2 rounded border flex items-center gap-2 ${value === i ? "bg-zinc-100" : "hover:bg-zinc-50"}`}>
              <input type="radio" checked={value === i} onChange={() => onChange(i)} />
              <span>{opt}</span>
            </label>
          ))}
        </div>
      )}
      {q.type === "true_false" && (
        <div className="mt-4 flex gap-4">
          <label className={`px-3 py-2 rounded border flex items-center gap-2 ${value === true ? "bg-zinc-100" : "hover:bg-zinc-50"}`}>
            <input type="radio" checked={value === true} onChange={() => onChange(true)} /> True
          </label>
          <label className={`px-3 py-2 rounded border flex items-center gap-2 ${value === false ? "bg-zinc-100" : "hover:bg-zinc-50"}`}>
            <input type="radio" checked={value === false} onChange={() => onChange(false)} /> False
          </label>
        </div>
      )}
      {q.type === "short" && (
        <div className="mt-4">
          <input value={value || ""} onChange={(e) => onChange(e.target.value)} placeholder="Your answer" className="w-full px-3 py-2 border rounded" />
        </div>
      )}
    </div>
  );
}
